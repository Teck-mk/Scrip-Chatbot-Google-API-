import type {
  AttachmentItem,
  ChatMessage,
  GroundingSource,
  MemoryCategory,
  MemoryItem,
  OperatingMode,
  ProjectItem,
  ScienceDomain,
  ScripSettings,
  ThinkingIntensity,
  ToolLogItem,
  UsageMetrics,
} from '../types/scrip';

export interface StreamCallbacks {
  onStatus?: (label: string) => void;
  onChunk?: (text: string) => void;
  onTool?: (tool: ToolLogItem) => void;
  onSources?: (sources: GroundingSource[]) => void;
  onUsage?: (usage: UsageMetrics) => void;
  onError?: (message: string) => void;
  onDone?: () => void;
}

async function consumeSSEStream(
  response: Response,
  callbacks: StreamCallbacks,
  signal?: AbortSignal
) {
  if (!response.ok || !response.body) {
    let errMsg = `Serverfehler (${response.status})`;
    try {
      const json = await response.json();
      if (json?.error) errMsg = json.error;
    } catch {
      // ignore
    }
    callbacks.onError?.(errMsg);
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let sawTerminalEvent = false;

  const processBlock = (block: string) => {
    const lines = block.split('\n');
    let eventType = 'message';
    const dataLines: string[] = [];

    for (const line of lines) {
      if (line.startsWith('event:')) {
        eventType = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length === 0) return;
    const rawData = dataLines.join('\n');
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(rawData);
    } catch {
      return;
    }

    if (eventType === 'status' && typeof parsed.label === 'string') {
      callbacks.onStatus?.(parsed.label);
    } else if (eventType === 'chunk' && typeof parsed.text === 'string') {
      callbacks.onChunk?.(parsed.text);
    } else if (eventType === 'tool') {
      callbacks.onTool?.(parsed as unknown as ToolLogItem);
    } else if (eventType === 'sources' && Array.isArray(parsed.sources)) {
      callbacks.onSources?.(parsed.sources as GroundingSource[]);
    } else if (eventType === 'usage') {
      callbacks.onUsage?.(parsed as unknown as UsageMetrics);
    } else if (eventType === 'error' && typeof parsed.message === 'string') {
      sawTerminalEvent = true;
      callbacks.onError?.(parsed.message);
    } else if (eventType === 'done') {
      sawTerminalEvent = true;
      callbacks.onDone?.();
    }
  };

  while (true) {
    if (signal?.aborted) {
      await reader.cancel();
      break;
    }
    const { done, value } = await reader.read();
    if (done) {
      buffer += decoder.decode();
      if (buffer.trim()) {
        for (const rem of buffer.replace(/\r\n/g, '\n').split('\n\n')) {
          if (rem.trim()) processBlock(rem);
        }
      }
      if (!sawTerminalEvent && !signal?.aborted) {
        callbacks.onError?.('Die Antwortverbindung wurde unerwartet unterbrochen.');
      }
      break;
    }

    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
    const parts = buffer.split('\n\n');
    buffer = parts.pop() || '';

    for (const block of parts) {
      processBlock(block);
    }
  }
}

export async function streamChatCompletion(
  payload: {
    messages: ChatMessage[];
    attachments?: AttachmentItem[];
    mode: OperatingMode;
    scienceDomain: ScienceDomain;
    thinkingIntensity: ThinkingIntensity;
    requestedModel: string;
    fallbackModel: string;
    settings: ScripSettings;
    project?: ProjectItem | null;
    memories?: MemoryItem[];
    useSearch: boolean;
    useMathTool: boolean;
  },
  callbacks: StreamCallbacks,
  signal?: AbortSignal
) {
  const response = await fetch('/api/chat/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });
  await consumeSSEStream(response, callbacks, signal);
}

export async function streamResearchReport(
  payload: {
    question: string;
    scienceDomain: ScienceDomain;
    requestedModel: string;
    fallbackModel: string;
    settings: ScripSettings;
    project?: ProjectItem | null;
    memories?: MemoryItem[];
    attachments?: AttachmentItem[];
  },
  callbacks: StreamCallbacks,
  signal?: AbortSignal
) {
  const response = await fetch('/api/research', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });
  await consumeSSEStream(response, callbacks, signal);
}

export async function parseFileOnServer(file: File): Promise<AttachmentItem> {
  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  const base64 = btoa(binary);

  const res = await fetch('/api/files/parse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filename: file.name,
      mimeType: file.type,
      base64,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Datei "${file.name}" konnte nicht verarbeitet werden.`);
  }

  const item: AttachmentItem = {
    id: crypto.randomUUID(),
    name: data.name,
    mimeType: data.mimeType,
    size: data.size,
    kind: data.kind,
    base64Data: data.base64Data,
    extractedText: data.extractedText,
    previewUrl:
      data.kind === 'image' && data.base64Data
        ? `data:${data.mimeType};base64,${data.base64Data}`
        : undefined,
    createdAt: Date.now(),
  };
  return item;
}

export async function extractMemoriesFromTurn(payload: {
  userMessage: string;
  assistantMessage: string;
  existingMemories: string[];
}): Promise<Array<{ content: string; category: MemoryCategory }>> {
  try {
    const res = await fetch('/api/memories/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.memories) ? data.memories : [];
  } catch {
    return [];
  }
}

export async function checkApiHealth(): Promise<{ ok: boolean; hasApiKey: boolean }> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return { ok: false, hasApiKey: false };
    return await res.json();
  } catch {
    return { ok: false, hasApiKey: false };
  }
}
