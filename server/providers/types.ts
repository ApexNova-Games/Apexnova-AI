import type {
  AIModeId,
  AIPersonality,
  AttachmentPayload,
  ModelDefinition,
  PerformanceMode,
  ProviderStatus,
  ResponseLength,
  ResponseStyleId,
  SourceCitation,
} from '../../src/types/apex.ts';

export interface HistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface StreamChatParams {
  model: string;
  mode: AIModeId;
  message: string;
  history: HistoryTurn[];
  attachments: AttachmentPayload[];
  webSearchEnabled: boolean;
  personality: AIPersonality;
  responseLength: ResponseLength;
  performanceMode?: PerformanceMode;
  responseStyle?: ResponseStyleId;
  preferredLanguage?: string;
  toneMirroring?: boolean;
  companionName?: string;
  userPreferredName?: string;
  personaBackstory?: string;
  customInstructions: string;
  projectInstructions?: string;
  memories: string[];
  avoidanceLessons?: string[];
  isFounder?: boolean;
  apiKeyOverride?: string;
  credentialMode?: 'owner' | 'guest' | 'byok';
  signal?: AbortSignal;
}

export interface StreamCallbacks {
  onDelta: (text: string) => void;
  onStatus?: (step: { label: string; detail?: string }) => void;
  onThinking?: (note: string) => void;
  onSources?: (sources: SourceCitation[]) => void;
  onDone: (meta: { model: string; provider: string; sources: SourceCitation[]; durationMs?: number; credentialMode?: 'owner' | 'guest' | 'byok' }) => void;
  onError: (err: Error) => void;
}

export interface AIProviderAdapter {
  id: 'openrouter' | 'apexnova' | 'openai';
  getStatus(): ProviderStatus;
  getModels(): ModelDefinition[];
  streamChat(params: StreamChatParams, callbacks: StreamCallbacks): Promise<void>;
}
