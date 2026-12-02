import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { OperatingMode, ThinkingIntensity } from '../src/types/scrip';

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY ist nicht konfiguriert. Bitte hinterlege einen gültigen API-Schlüssel in den Umgebungsvariablen (Settings > Secrets).'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function getGeminiLiveClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY ist nicht konfiguriert. Bitte hinterlege einen gültigen API-Schlüssel in den Umgebungsvariablen (Settings > Secrets).'
    );
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const VALID_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-4-argon',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
]);

export function resolveModel(requested: string | undefined, mode: OperatingMode): string {
  if (requested && VALID_MODELS.has(requested)) {
    return requested;
  }
  if (mode === 'fast') return 'gemini-4-hydrogen';
  if (mode === 'pro' || mode === 'research') return 'gemini-4-neon';
  return 'gemini-4-hydrogen';
}

export function resolveThinkingLevel(
  model: string,
  intensity: ThinkingIntensity,
  mode: OperatingMode
): ThinkingLevel | undefined {
  let target = intensity;
  if (mode === 'fast' && intensity === 'maximal') {
    target = 'normal';
  }
  if ((mode === 'pro' || mode === 'research') && intensity === 'schnell') {
    target = 'tiefgehend';
  }

  const supportsXHigh = model === 'gemini-4-hydrogen' || model === 'gemini-4-neon';
  const supportsMinimal =
    model === 'gemini-3.1-flash-lite' || model === 'gemini-3.5-flash-lite';

  switch (target) {
    case 'schnell':
      return supportsMinimal ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW;
    case 'normal':
      return ThinkingLevel.MEDIUM;
    case 'tiefgehend':
      return ThinkingLevel.HIGH;
    case 'maximal':
      return supportsXHigh ? ('XHIGH' as ThinkingLevel) : ThinkingLevel.HIGH;
    default:
      return ThinkingLevel.HIGH;
  }
}

export function extractErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === 'object') {
    const obj = err as { message?: unknown; reason?: unknown; error?: unknown };
    if (typeof obj.message === 'string' && obj.message) return obj.message;
    if (typeof obj.reason === 'string' && obj.reason) return obj.reason;
    if (obj.error) return extractErrorMessage(obj.error);
    try {
      const json = JSON.stringify(err);
      if (json && json !== '{}') return json;
    } catch {
      // ignore
    }
  }
  return String(err);
}

export function isRetryableTransientError(err: unknown): boolean {
  const msg = extractErrorMessage(err).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('econnreset') ||
    msg.includes('timeout')
  );
}

export function isFallbackEligibleError(err: unknown): boolean {
  const msg = extractErrorMessage(err).toLowerCase();
  return (
    msg.includes('400') ||
    msg.includes('403') ||
    msg.includes('404') ||
    msg.includes('429') ||
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('permission_denied') ||
    msg.includes('resource_exhausted') ||
    msg.includes('not_found') ||
    msg.includes('paid') ||
    msg.includes('billing') ||
    msg.includes('quota') ||
    msg.includes('timeout')
  );
}

export function formatGeminiError(err: unknown): string {
  const msg = extractErrorMessage(err);
  const lower = msg.toLowerCase();
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return 'Zugriff auf das gewählte Gemini-Modell verweigert (403). Bitte prüfe den API-Schlüssel unter Settings > Secrets oder verwende ein Standardmodell wie gemini-4-hydrogen.';
  }
  if (lower.includes('503') || lower.includes('unavailable') || lower.includes('high demand')) {
    return 'Der Gemini-Dienst ist momentan stark ausgelastet (503). Bitte versuche es in wenigen Sekunden erneut.';
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return 'Nutzungslimit oder Kontingent vorübergehend erschöpft (429). Bei kostenpflichtigen Modellen (Neon/Carbon) oder aktivierter Web-Suche kann ein Abrechnungs-Schlüssel in Settings > Secrets erforderlich sein.';
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return 'Das angeforderte Modell wurde nicht gefunden (404). Bitte wechsle in den Einstellungen auf ein verfügbares Modell.';
  }
  return msg;
}
