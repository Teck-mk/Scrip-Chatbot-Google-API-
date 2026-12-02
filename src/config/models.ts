import type { OperatingMode, ScripSettings, ThinkingIntensity, VoiceName } from '../types/scrip';

export interface GeminiModelInfo {
  id: string;
  label: string;
  tier: 'standard' | 'paid';
  description: string;
  supportsXHigh: boolean;
  supportsMinimal: boolean;
}

export const AVAILABLE_GEMINI_MODELS: GeminiModelInfo[] = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    tier: 'standard',
    description: 'Schnelles, vielseitiges Modell mit vollem Thinking-Support (LOW bis XHIGH).',
    supportsXHigh: true,
    supportsMinimal: false,
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash Lite',
    tier: 'standard',
    description: 'Extrem niedrige Latenz für kurze Fragen, Übersetzungen und schnelle Entwürfe.',
    supportsXHigh: false,
    supportsMinimal: true,
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon',
    tier: 'paid',
    description: 'Hochleistungsmodell für komplexe Mathematik, Physik, Code und tiefes Denken.',
    supportsXHigh: true,
    supportsMinimal: false,
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon',
    tier: 'paid',
    description: 'Maximale Schlussfolgerungstiefe für Beweise und mehrstufige Forschung.',
    supportsXHigh: false,
    supportsMinimal: false,
  },
];

export const AVAILABLE_VOICES: { id: VoiceName; label: string; tone: string }[] = [
  { id: 'Charon', label: 'Charon', tone: 'Ruhig, tief, analytisch (Empfohlen)' },
  { id: 'Fenrir', label: 'Fenrir', tone: 'Markant, direkt, fokussiert' },
  { id: 'Puck', label: 'Puck', tone: 'Klar, lebendig, präzise' },
  { id: 'Zephyr', label: 'Zephyr', tone: 'Ausgeglichen, neutral, sanft' },
  { id: 'Kore', label: 'Kore', tone: 'Hell, sachlich, artikuliert' },
];

export const DEFAULT_SETTINGS: ScripSettings = {
  language: 'de',
  theme: 'dark',
  startBehavior: 'home',
  defaultMode: 'thinking',
  animationsEnabled: true,
  lightweightGraphics: false,
  reducedMotion: false,

  responseStyle: 'analytisch',
  responseLength: 'ausgewogen',
  humorLevel: 'trocken',
  technicalDepth: 'akademisch',
  customInstructions: '',

  fastModel: 'gemini-4-hydrogen',
  thinkingModel: 'gemini-4-hydrogen',
  proModel: 'gemini-4-neon',
  fallbackModel: 'gemini-4-hydrogen',
  thinkingIntensity: 'tiefgehend',
  enableSearchGrounding: false,
  enableMathVerification: true,

  voiceName: 'Charon',
  speechRate: 1.0,
  voiceExtendedThinking: false,
  autoTranscribeVoice: true,
  allowVoiceInterrupt: true,

  autoMemoryEnabled: true,
  localPersistenceEnabled: true,
  sendMemoriesToModel: true,
};

export const MODE_LABELS: Record<OperatingMode, { title: string; subtitle: string }> = {
  fast: {
    title: 'Schnell',
    subtitle: 'Direkte Antworten mit geringer Latenz',
  },
  thinking: {
    title: 'Thinking',
    subtitle: 'Strukturierte Analyse für Mathematik, Physik & Philosophie',
  },
  pro: {
    title: 'Pro',
    subtitle: 'Maximale Tiefe für Beweise und komplexe Untersuchungen',
  },
  research: {
    title: 'Research',
    subtitle: 'Mehrstufige Untersuchung mit Quellenprüfung und Bericht',
  },
};

export const THINKING_INTENSITY_LABELS: Record<
  ThinkingIntensity,
  { label: string; description: string }
> = {
  schnell: { label: 'Schnell', description: 'Minimale Denktiefe, sofortige Ausgabe' },
  normal: { label: 'Normal', description: 'Ausgewogene Analyse und Geschwindigkeit' },
  tiefgehend: { label: 'Tiefgehend', description: 'Gründliche Herleitung und Prüfung' },
  maximal: { label: 'Maximal', description: 'Höchste verfügbare Reasoning-Tiefe' },
};

export const SUPPORTED_FILE_EXTENSIONS = [
  'pdf',
  'txt',
  'docx',
  'csv',
  'xlsx',
  'json',
  'xml',
  'py',
  'cpp',
  'c',
  'js',
  'ts',
  'tsx',
  'jsx',
  'html',
  'css',
  'md',
  'png',
  'jpg',
  'jpeg',
  'webp',
];
