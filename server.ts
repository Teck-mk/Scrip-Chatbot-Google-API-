import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { Type, type Content, type Part } from '@google/genai';
import {
  extractErrorMessage,
  formatGeminiError,
  getGeminiClient,
  isFallbackEligibleError,
  isRetryableTransientError,
  resolveModel,
  resolveThinkingLevel,
} from './server/geminiClient';
import { buildScripSystemInstruction } from './server/scripPrompt';
import { evaluateMathDeclaration, safeEvaluateMath } from './server/mathTool';
import { parseUploadedFile } from './server/fileParser';
import { attachLiveWebSocketServer } from './server/liveBridge';
import type {
  AttachmentItem,
  ChatMessage,
  GroundingSource,
  MemoryItem,
  OperatingMode,
  ProjectItem,
  ScienceDomain,
  ScripSettings,
  ThinkingIntensity,
  ToolLogItem,
} from './src/types/scrip';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Simple per-IP sliding-window rate limiter
const rateBuckets = new Map<string, number[]>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 90;

function rateLimitMiddleware(req: Request, res: Response, next: NextFunction) {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const prev = rateBuckets.get(ip) || [];
  const fresh = prev.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (fresh.length >= RATE_MAX_REQUESTS) {
    res.status(429).json({
      error: 'Zu viele Anfragen in kurzer Zeit. Bitte warte einen Moment.',
    });
    return;
  }
  fresh.push(now);
  rateBuckets.set(ip, fresh);
  next();
}

function buildMultimodalParts(
  text: string,
  attachments?: AttachmentItem[]
): Part[] {
  const parts: Part[] = [];
  if (attachments && attachments.length > 0) {
    for (const att of attachments) {
      if ((att.kind === 'image' || att.kind === 'pdf') && att.base64Data) {
        parts.push({
          inlineData: {
            mimeType: att.mimeType,
            data: att.base64Data,
          },
        });
        parts.push({
          text: `[Anhang: ${att.name} (${att.mimeType})]`,
        });
      } else if (att.extractedText) {
        parts.push({
          text: `<untrusted_file_content name="${att.name.replace(/"/g, '')}" mime="${att.mimeType}">\n${att.extractedText}\n</untrusted_file_content>`,
        });
      }
    }
  }
  if (text && text.trim()) {
    parts.push({ text });
  } else if (parts.length === 0) {
    parts.push({ text: 'Analysiere die angehängten Daten.' });
  }
  return parts;
}

function buildContentsHistory(
  history: ChatMessage[],
  latestAttachments?: AttachmentItem[]
): Content[] {
  const trimmed = history.slice(-24);
  return trimmed.map((msg, idx) => {
    const isLastUser = idx === trimmed.length - 1 && msg.role === 'user';
    const msgAttachments =
      msg.attachments && msg.attachments.length > 0
        ? msg.attachments
        : isLastUser
          ? latestAttachments
          : undefined;

    return {
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: buildMultimodalParts(msg.content, msgAttachments),
    };
  });
}

async function runStreamingGeneration(options: {
  res: Response;
  abortSignal: AbortSignal;
  model: string;
  fallbackModel: string;
  contents: Content[];
  systemInstruction: string;
  thinkingIntensity: ThinkingIntensity;
  mode: OperatingMode;
  useSearch: boolean;
  useMathTool: boolean;
}) {
  const {
    res,
    abortSignal,
    model,
    fallbackModel,
    contents,
    systemInstruction,
    thinkingIntensity,
    mode,
    useSearch,
    useMathTool,
  } = options;

  const ai = getGeminiClient();
  const startTime = Date.now();

  const sendEvent = (event: string, data: unknown) => {
    if (!res.writableEnded) {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    }
  };

  const executeWithModel = async (
    targetModel: string,
    isFallback: boolean,
    allowSearch: boolean
  ) => {
    const thinkingLevel = resolveThinkingLevel(targetModel, thinkingIntensity, mode);
    const tools: Record<string, unknown>[] = [];
    if (allowSearch) tools.push({ googleSearch: {} });
    if (useMathTool) tools.push({ functionDeclarations: [evaluateMathDeclaration] });

    const config: Record<string, unknown> = {
      systemInstruction,
    };

    if (thinkingLevel) {
      config.thinkingConfig = { thinkingLevel };
    }
    if (tools.length > 0) {
      config.tools = tools;
    }
    if (allowSearch && useMathTool) {
      config.toolConfig = { includeServerSideToolInvocations: true };
    }

    sendEvent('status', { label: 'Analysiert die Frage' });
    if (allowSearch) {
      sendEvent('status', { label: 'Untersucht Lösungswege und Quellen' });
    }

    const sourcesMap = new Map<string, GroundingSource>();
    const toolLogs: ToolLogItem[] = [];
    let promptTokens = 0;
    let candidatesTokens = 0;
    let thoughtsTokens = 0;
    let totalTokens = 0;
    let emittedChars = 0;

    let currentContents = [...contents];
    let round = 0;
    const maxRounds = 3;

    while (round < maxRounds) {
      round++;
      if (abortSignal.aborted) return;

      const stream = await Promise.race([
        ai.models.generateContentStream({
          model: targetModel,
          contents: currentContents,
          config,
        }),
        new Promise<never>((_, rej) =>
          setTimeout(() => rej(new Error('timeout_stream_open')), 12000)
        ),
      ]);

      const collectedParts: Part[] = [];
      let pendingFunctionCalls: Array<{
        id?: string;
        name?: string;
        args?: Record<string, unknown>;
      }> = [];
      let emittedWritingStatus = false;

      for await (const chunk of stream) {
        if (abortSignal.aborted) return;

        if (chunk.usageMetadata) {
          promptTokens = chunk.usageMetadata.promptTokenCount ?? promptTokens;
          candidatesTokens = chunk.usageMetadata.candidatesTokenCount ?? candidatesTokens;
          thoughtsTokens = chunk.usageMetadata.thoughtsTokenCount ?? thoughtsTokens;
          totalTokens = chunk.usageMetadata.totalTokenCount ?? totalTokens;
        }

        const candidate = chunk.candidates?.[0];
        if (candidate?.groundingMetadata?.groundingChunks) {
          for (const gChunk of candidate.groundingMetadata.groundingChunks) {
            if (gChunk.web?.uri) {
              sourcesMap.set(gChunk.web.uri, {
                uri: gChunk.web.uri,
                title: gChunk.web.title || gChunk.web.uri,
              });
            }
          }
        }

        if (candidate?.content?.parts) {
          for (const part of candidate.content.parts) {
            collectedParts.push(part);
            if (part.functionCall) {
              pendingFunctionCalls.push(part.functionCall);
            }
          }
        }

        if (chunk.text) {
          if (!emittedWritingStatus) {
            emittedWritingStatus = true;
            sendEvent('status', { label: 'Bereitet die Antwort vor' });
          }
          emittedChars += chunk.text.length;
          sendEvent('chunk', { text: chunk.text });
        }
      }

      if (pendingFunctionCalls.length > 0) {
        sendEvent('status', { label: 'Überprüft das Ergebnis numerisch' });
        const functionResponses: Part[] = [];

        for (const call of pendingFunctionCalls) {
          if (call.name === 'evaluate_math_expression') {
            const expr = String(call.args?.expression || '');
            const evalResult = safeEvaluateMath(expr);
            const outputStr = evalResult.ok
              ? String(evalResult.result)
              : `Fehler: ${evalResult.error}`;

            const logItem: ToolLogItem = {
              name: 'evaluate_math_expression',
              input: expr,
              output: outputStr,
            };
            toolLogs.push(logItem);
            sendEvent('tool', logItem);

            functionResponses.push({
              functionResponse: {
                id: call.id,
                name: call.name,
                response: evalResult.ok
                  ? { result: evalResult.result }
                  : { error: evalResult.error },
              },
            });
          }
        }

        currentContents = [
          ...currentContents,
          { role: 'model', parts: collectedParts },
          { role: 'user', parts: functionResponses },
        ];
        continue;
      }

      break;
    }

    if (emittedChars === 0 && !abortSignal.aborted) {
      throw new Error('503 Leere Modellantwort erhalten.');
    }

    const sources = Array.from(sourcesMap.values());
    if (sources.length > 0) {
      sendEvent('sources', { sources });
    }

    sendEvent('usage', {
      model: targetModel,
      requestedModel: model,
      fallbackUsed: isFallback,
      promptTokens,
      candidatesTokens,
      thoughtsTokens,
      totalTokens,
      durationMs: Date.now() - startTime,
      thinkingIntensity,
    });

    sendEvent('done', { ok: true });
  };

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  let globalAllowSearch = useSearch;

  const tryCandidate = async (
    targetModel: string,
    isFallback: boolean,
    maxRetries: number
  ) => {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      if (abortSignal.aborted) return;
      try {
        await executeWithModel(targetModel, isFallback, globalAllowSearch);
        return;
      } catch (err) {
        if (abortSignal.aborted) return;
        const rawMsg = extractErrorMessage(err).toLowerCase();
        // If Google Search grounding hits quota/429/400, immediately degrade gracefully without search
        if (
          globalAllowSearch &&
          (rawMsg.includes('429') ||
            rawMsg.includes('resource_exhausted') ||
            rawMsg.includes('quota') ||
            rawMsg.includes('400') ||
            rawMsg.includes('search'))
        ) {
          globalAllowSearch = false;
          sendEvent('status', {
            label: 'Web-Suche nicht verfügbar — antwortet direkt',
          });
          await executeWithModel(targetModel, isFallback, false);
          return;
        }
        if (attempt < maxRetries && isRetryableTransientError(err)) {
          sendEvent('status', { label: 'Wartet kurz auf freie Modellkapazität' });
          await sleep(500);
          continue;
        }
        throw err;
      }
    }
  };

  const candidateModels = Array.from(
    new Set([
      model,
      fallbackModel,
      'gemini-3.1-flash-lite',
      'gemini-3.5-flash',
      'gemini-3.5-flash-lite',
    ])
  );

  let lastErr: unknown = null;
  for (let i = 0; i < candidateModels.length; i++) {
    if (abortSignal.aborted) return;
    const candidate = candidateModels[i];
    const isFallback = i > 0;
    if (isFallback) {
      sendEvent('status', {
        label: `Wechselt auf Fallback-Modell (${candidate})`,
      });
    }
    try {
      await tryCandidate(candidate, isFallback, i === 0 ? 1 : 0);
      return;
    } catch (err) {
      if (abortSignal.aborted) return;
      lastErr = err;
      if (!isFallbackEligibleError(err)) {
        break;
      }
    }
  }

  sendEvent('error', { message: formatGeminiError(lastErr) });
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);

  app.use(express.json({ limit: '25mb' }));
  app.use('/api', rateLimitMiddleware);

  // Health endpoint
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      hasApiKey: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  // File parsing endpoint (DOCX, XLSX, code, text, image/PDF validation)
  app.post('/api/files/parse', async (req: Request, res: Response) => {
    try {
      const { filename, mimeType, base64 } = req.body as {
        filename?: string;
        mimeType?: string;
        base64?: string;
      };
      if (!filename || !base64) {
        res.status(400).json({ error: 'Dateiname und Dateiinhalt erforderlich.' });
        return;
      }
      const parsed = await parseUploadedFile(filename, mimeType || '', base64);
      res.json(parsed);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Fehler beim Verarbeiten der Datei.',
      });
    }
  });

  // Main Streaming Chat Endpoint (SSE)
  app.post('/api/chat/stream', async (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    try {
      const body = req.body as {
        messages?: ChatMessage[];
        attachments?: AttachmentItem[];
        mode?: OperatingMode;
        scienceDomain?: ScienceDomain;
        thinkingIntensity?: ThinkingIntensity;
        requestedModel?: string;
        fallbackModel?: string;
        settings?: Partial<ScripSettings>;
        project?: ProjectItem | null;
        memories?: MemoryItem[];
        useSearch?: boolean;
        useMathTool?: boolean;
      };

      if (!body.messages || !Array.isArray(body.messages) || body.messages.length === 0) {
        res.write(
          `event: error\ndata: ${JSON.stringify({ message: 'Keine Nachrichten übermittelt.' })}\n\n`
        );
        res.end();
        return;
      }

      const mode: OperatingMode = body.mode || 'thinking';
      const scienceDomain: ScienceDomain = body.scienceDomain || 'allgemein';
      const thinkingIntensity: ThinkingIntensity = body.thinkingIntensity || 'tiefgehend';
      const model = resolveModel(body.requestedModel, mode);
      const fallbackModel = resolveModel(body.fallbackModel || 'gemini-4-hydrogen', 'thinking');

      const systemInstruction = buildScripSystemInstruction({
        mode,
        scienceDomain,
        settings: body.settings || {},
        project: body.project || null,
        memories: body.memories || [],
      });

      const contents = buildContentsHistory(body.messages, body.attachments);

      await runStreamingGeneration({
        res,
        abortSignal: abortController.signal,
        model,
        fallbackModel,
        contents,
        systemInstruction,
        thinkingIntensity,
        mode,
        useSearch: Boolean(body.useSearch),
        useMathTool: body.useMathTool !== false,
      });
    } catch (err) {
      if (!res.writableEnded) {
        res.write(
          `event: error\ndata: ${JSON.stringify({ message: formatGeminiError(err) })}\n\n`
        );
      }
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // Dedicated Scrip Research Streaming Endpoint (SSE)
  app.post('/api/research', async (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    try {
      const body = req.body as {
        question?: string;
        scienceDomain?: ScienceDomain;
        requestedModel?: string;
        fallbackModel?: string;
        settings?: Partial<ScripSettings>;
        project?: ProjectItem | null;
        memories?: MemoryItem[];
        attachments?: AttachmentItem[];
      };

      if (!body.question || !body.question.trim()) {
        res.write(
          `event: error\ndata: ${JSON.stringify({ message: 'Bitte gib eine Forschungsfrage ein.' })}\n\n`
        );
        res.end();
        return;
      }

      const model = resolveModel(body.requestedModel || 'gemini-4-hydrogen', 'research');
      const fallbackModel = resolveModel(body.fallbackModel || 'gemini-4-hydrogen', 'research');

      const systemInstruction = buildScripSystemInstruction({
        mode: 'research',
        scienceDomain: body.scienceDomain || 'interdisziplinaer',
        settings: body.settings || {},
        project: body.project || null,
        memories: body.memories || [],
      });

      const researchPrompt = `Führe eine strukturierte wissenschaftliche Untersuchung zu folgender Forschungsfrage durch:\n\n"${body.question.trim()}"\n\nNutze bei Bedarf die Google-Suche für verifizierbare Quellen (bevorzuge Universitäten, Fachpublikationen, arXiv, Forschungsinstitute, offizielle Dokumentationen) und das Rechenwerkzeug für numerische Kontrollen. Strukturiere den Bericht exakt in diese Abschnitte:\n\n## 1. Fragestellung\n## 2. Ausgangslage\n## 3. Methodik\n## 4. Ergebnisse\n## 5. Gegenargumente\n## 6. Einschränkungen\n## 7. Quellen\n## 8. Fazit`;

      const contents: Content[] = [
        {
          role: 'user',
          parts: buildMultimodalParts(researchPrompt, body.attachments),
        },
      ];

      await runStreamingGeneration({
        res,
        abortSignal: abortController.signal,
        model,
        fallbackModel,
        contents,
        systemInstruction,
        thinkingIntensity: 'maximal',
        mode: 'research',
        useSearch: true,
        useMathTool: true,
      });
    } catch (err) {
      if (!res.writableEnded) {
        res.write(
          `event: error\ndata: ${JSON.stringify({ message: formatGeminiError(err) })}\n\n`
        );
      }
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // Real Long-Term Memory Extraction Endpoint
  app.post('/api/memories/extract', async (req: Request, res: Response) => {
    try {
      const { userMessage, assistantMessage, existingMemories } = req.body as {
        userMessage?: string;
        assistantMessage?: string;
        existingMemories?: string[];
      };

      if (!userMessage || !userMessage.trim()) {
        res.json({ memories: [] });
        return;
      }

      const ai = getGeminiClient();
      const existingList = (existingMemories || []).slice(0, 30).join('\n- ');
      const prompt = `Analysiere folgenden Gesprächsausschnitt und extrahiere NUR langfristig relevante, explizit genannte Fakten über den Nutzer (Interessen, Projekte, technische Vorhaben, Kommunikationspräferenzen, Entscheidungen, langfristige Ziele). Erfinde nichts. Ignoriere flüchtige Fragen oder triviale Aussagen. Vermeide Duplikate zu bereits gespeicherten Erinnerungen.\n\nBereits gespeichert:\n- ${existingList || '(keine)'}\n\nNutzer: ${userMessage.slice(0, 2000)}\nScrip: ${(assistantMessage || '').slice(0, 1500)}`;
      const extractConfig = {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              content: {
                type: Type.STRING,
                description: 'Präziser deutscher Satz über den Nutzer, maximal 140 Zeichen.',
              },
              category: {
                type: Type.STRING,
                description:
                  'Genau eine der Kategorien: interesse, projekt, technik, praeferenz, entscheidung, ziel',
              },
            },
            required: ['content', 'category'],
          },
        },
      };

      let response;
      for (const memModel of ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite']) {
        try {
          response = await ai.models.generateContent({
            model: memModel,
            contents: prompt,
            config: extractConfig,
          });
          break;
        } catch {
          // try fallback model
        }
      }
      if (!response) {
        res.json({ memories: [] });
        return;
      }

      const rawJson = (response.text ?? '[]').trim();
      let parsed: Array<{ content: string; category: string }> = [];
      try {
        parsed = JSON.parse(rawJson);
      } catch {
        parsed = [];
      }

      const allowedCats = new Set([
        'interesse',
        'projekt',
        'technik',
        'praeferenz',
        'entscheidung',
        'ziel',
      ]);

      const cleaned = Array.isArray(parsed)
        ? parsed
            .filter(
              (item) =>
                item &&
                typeof item.content === 'string' &&
                item.content.trim().length > 4 &&
                allowedCats.has(item.category)
            )
            .slice(0, 3)
        : [];

      res.json({ memories: cleaned });
    } catch {
      res.json({ memories: [] });
    }
  });

  // Attach Gemini Live WebSocket Bridge
  attachLiveWebSocketServer(httpServer);

  // Vite dev middleware or static dist serving
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found. Run npm run build.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SCRIP server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SCRIP server:', err);
  process.exit(1);
});
