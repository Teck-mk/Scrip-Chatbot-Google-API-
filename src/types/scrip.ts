export type OrbState = 'IDLE' | 'LISTENING' | 'THINKING' | 'SPEAKING' | 'PROCESSING';

export type OperatingMode = 'fast' | 'thinking' | 'pro' | 'research';

export type ThinkingIntensity = 'schnell' | 'normal' | 'tiefgehend' | 'maximal';

export type ScienceDomain =
  | 'allgemein'
  | 'mathematik'
  | 'physik'
  | 'philosophie'
  | 'interdisziplinaer';

export type ActiveView =
  | 'chat'
  | 'research'
  | 'labs'
  | 'memory'
  | 'projects'
  | 'files'
  | 'search'
  | 'about';

export type VoiceName = 'Charon' | 'Fenrir' | 'Puck' | 'Zephyr' | 'Kore';

export type MemoryCategory =
  | 'interesse'
  | 'projekt'
  | 'technik'
  | 'praeferenz'
  | 'entscheidung'
  | 'ziel';

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface ToolLogItem {
  name: string;
  input: string;
  output: string;
}

export interface UsageMetrics {
  model: string;
  requestedModel?: string;
  fallbackUsed?: boolean;
  promptTokens?: number;
  candidatesTokens?: number;
  thoughtsTokens?: number;
  totalTokens?: number;
  durationMs?: number;
  thinkingIntensity?: ThinkingIntensity;
}

export interface AttachmentItem {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'pdf' | 'text' | 'office' | 'code';
  base64Data?: string; // for images and PDFs
  extractedText?: string; // for text, code, csv, docx, xlsx
  previewUrl?: string; // data URL for image thumbnail
  projectId?: string;
  chatId?: string;
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  chatId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  updatedAt?: number;
  attachments?: AttachmentItem[];
  sources?: GroundingSource[];
  toolLogs?: ToolLogItem[];
  usage?: UsageMetrics;
  rating?: 'up' | 'down' | null;
  isError?: boolean;
}

export interface ChatSession {
  id: string;
  title: string;
  projectId?: string | null;
  mode: OperatingMode;
  scienceDomain: ScienceDomain;
  archived: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ProjectItem {
  id: string;
  name: string;
  description: string;
  instructions: string;
  archived: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface MemoryItem {
  id: string;
  content: string;
  category: MemoryCategory;
  projectId?: string | null;
  sourceChatId?: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface ResearchReport {
  id: string;
  question: string;
  scienceDomain: ScienceDomain;
  content: string;
  sources: GroundingSource[];
  toolLogs: ToolLogItem[];
  usage?: UsageMetrics;
  createdAt: number;
}

export interface ScripSettings {
  // A. Allgemein
  language: 'de' | 'en';
  theme: 'dark' | 'light';
  startBehavior: 'home' | 'last_chat';
  defaultMode: OperatingMode;
  animationsEnabled: boolean;
  lightweightGraphics: boolean;
  reducedMotion: boolean;

  // B. Persönlichkeit
  responseStyle: 'praezise' | 'analytisch' | 'sokratisch' | 'kompakt';
  responseLength: 'kurz' | 'ausgewogen' | 'ausfuehrlich';
  humorLevel: 'minimal' | 'trocken' | 'deutlich';
  technicalDepth: 'allgemein' | 'akademisch' | 'forschung';
  customInstructions: string;

  // C. Modell
  fastModel: string;
  thinkingModel: string;
  proModel: string;
  fallbackModel: string;
  thinkingIntensity: ThinkingIntensity;
  enableSearchGrounding: boolean;
  enableMathVerification: boolean;

  // D. Stimme
  voiceName: VoiceName;
  speechRate: number; // 0.8 - 1.25
  voiceExtendedThinking: boolean;
  autoTranscribeVoice: boolean;
  allowVoiceInterrupt: boolean;

  // E. Gedächtnis & F. Datenschutz
  autoMemoryEnabled: boolean;
  localPersistenceEnabled: boolean;
  sendMemoriesToModel: boolean;
}
