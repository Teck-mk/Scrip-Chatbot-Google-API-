import {
  InteractionStatus,
  LiveServerMessage,
  Modality,
  ThinkingLevel,
} from '@google/genai';
import type { Server as HttpServer } from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import { getGeminiLiveClient, formatGeminiError } from './geminiClient';
import { buildScripSystemInstruction } from './scripPrompt';
import type {
  MemoryItem,
  ProjectItem,
  ScienceDomain,
  ScripSettings,
  VoiceName,
} from '../src/types/scrip';

interface LiveInitPayload {
  type: 'init';
  voiceName?: VoiceName;
  voiceExtendedThinking?: boolean;
  scienceDomain?: ScienceDomain;
  settings?: Partial<ScripSettings>;
  project?: ProjectItem | null;
  memories?: MemoryItem[];
}

interface LiveAudioPayload {
  type: 'audio';
  data: string; // base64 16kHz PCM
}

interface LiveTextPayload {
  type: 'text';
  text: string;
}

type ClientLiveMessage = LiveInitPayload | LiveAudioPayload | LiveTextPayload;

const VALID_VOICES = new Set<VoiceName>(['Charon', 'Fenrir', 'Puck', 'Zephyr', 'Kore']);

export function attachLiveWebSocketServer(httpServer: HttpServer) {
  const wss = new WebSocketServer({
    server: httpServer,
    path: '/api/live',
    maxPayload: 2 * 1024 * 1024,
  });

  wss.on('connection', (clientWs: WebSocket) => {
    let geminiSession: Awaited<
      ReturnType<ReturnType<typeof getGeminiLiveClient>['live']['connect']>
    > | null = null;
    let closed = false;

    const safeSend = (payload: Record<string, unknown>) => {
      if (!closed && clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    clientWs.on('message', async (raw) => {
      if (closed) return;
      try {
        const msg = JSON.parse(raw.toString()) as ClientLiveMessage;

        if (msg.type === 'init') {
          if (geminiSession) {
            try {
              geminiSession.close();
            } catch {
              // ignore
            }
          }

          const ai = getGeminiLiveClient();
          const voiceName: VoiceName =
            msg.voiceName && VALID_VOICES.has(msg.voiceName) ? msg.voiceName : 'Charon';
          const useExtendedThinking = Boolean(msg.voiceExtendedThinking);
          const model = useExtendedThinking
            ? 'gemini-3.8-live-extended-thinking'
            : 'gemini-3.8-live';

          const systemInstruction = buildScripSystemInstruction({
            mode: useExtendedThinking ? 'thinking' : 'fast',
            scienceDomain: msg.scienceDomain || 'allgemein',
            settings: msg.settings || {},
            project: msg.project || null,
            memories: msg.memories || [],
            isVoice: true,
          });

          const liveConfig: Record<string, unknown> = {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName,
                },
              },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            systemInstruction,
          };

          if (useExtendedThinking) {
            liveConfig.thinkingConfig = {
              thinkingLevel: ThinkingLevel.MEDIUM,
            };
          }

          let opened = false;
          let errorSent = false;

          geminiSession = await ai.live.connect({
            model,
            config: liveConfig,
            callbacks: {
              onopen: () => {
                opened = true;
                safeSend({ type: 'ready', model, voiceName });
              },
              onmessage: (message: LiveServerMessage) => {
                const sc = message.serverContent;
                if (!sc) return;

                if (sc.inputTranscription?.text) {
                  safeSend({
                    type: 'input_transcript',
                    text: sc.inputTranscription.text,
                  });
                }

                if (sc.outputTranscription?.text) {
                  safeSend({
                    type: 'output_transcript',
                    text: sc.outputTranscription.text,
                  });
                }

                for (const part of sc.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    safeSend({
                      type: 'audio',
                      data: part.inlineData.data,
                    });
                  }
                }

                if (sc.interrupted) {
                  safeSend({ type: 'interrupted' });
                }

                if (sc.turnComplete) {
                  safeSend({ type: 'turn_complete' });
                }

                if (sc.interactionStatus) {
                  safeSend({
                    type: 'interaction_status',
                    status:
                      sc.interactionStatus === InteractionStatus.IN_PROGRESS
                        ? 'in_progress'
                        : 'idle',
                  });
                }
              },
              onerror: (err: unknown) => {
                errorSent = true;
                safeSend({
                  type: 'error',
                  message: formatGeminiError(err),
                });
              },
              onclose: (ev: unknown) => {
                if (!opened && !errorSent) {
                  const closeReason =
                    (ev as { reason?: string })?.reason || 'Live-Verbindung wurde abgelehnt.';
                  safeSend({ type: 'error', message: closeReason });
                } else {
                  safeSend({ type: 'closed' });
                }
              },
            },
          });

          return;
        }

        if (msg.type === 'audio' && geminiSession && msg.data) {
          geminiSession.sendRealtimeInput({
            audio: {
              data: msg.data,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
          return;
        }

        if (msg.type === 'text' && geminiSession && msg.text) {
          geminiSession.sendRealtimeInput({
            text: msg.text,
          });
        }
      } catch (err) {
        safeSend({
          type: 'error',
          message: formatGeminiError(err),
        });
      }
    });

    clientWs.on('close', () => {
      closed = true;
      if (geminiSession) {
        try {
          geminiSession.close();
        } catch {
          // ignore
        }
        geminiSession = null;
      }
    });
  });

  return wss;
}
