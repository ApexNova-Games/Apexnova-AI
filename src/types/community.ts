/**
 * ApexNova AI — Community Plugins & Custom Assistants Type Definitions
 * Versioned Plugin API: apexnova.plugin/v1
 */

export const PLUGIN_API_VERSION = '1.0' as const;

export type PluginCategory =
  | 'research'
  | 'productivity'
  | 'coding'
  | 'learning'
  | 'creative'
  | 'utilities'
  | 'external';

export type PluginPermission =
  | 'ai:prompt'
  | 'text:transform'
  | 'math:compute'
  | 'web:fetch_json'
  | 'workspace:tasks';

export type PluginRuntimeType = 'prompt_tool' | 'template_transform' | 'json_webhook';

export type ModerationStatus = 'pending_review' | 'approved' | 'rejected' | 'suspended';

export type AssistantVisibility = 'private' | 'unlisted' | 'public';

export type AssistantResponseStyle =
  | 'balanced'
  | 'concise'
  | 'detailed'
  | 'step-by-step'
  | 'technical'
  | 'creative'
  | 'socratic';

export interface PluginVersionEntry {
  version: string;
  notes: string;
  releasedAt: number;
}

export interface PluginReview {
  id: string;
  userUid: string;
  userName: string;
  rating: number; // 1..5
  comment: string;
  createdAt: number;
  updatedAt: number;
}

export interface PluginRuntimeConfig {
  type: PluginRuntimeType;
  /** Used by prompt_tool: bounded instruction template (cannot override platform safety) */
  promptTemplate?: string;
  /** Used by template_transform: deterministic built-in sandboxed transform ID */
  transformOperation?: 'json_format' | 'csv_to_markdown' | 'math_eval' | 'unit_convert' | 'word_stats';
  /** Used by json_webhook: HTTPS-only endpoint URL validated against SSRF + allowedHosts */
  webhookUrl?: string;
  webhookMethod?: 'GET' | 'POST';
  /** Strict host allowlist for json_webhook (e.g., ["api.github.com"]) */
  allowedHosts?: string[];
  /** Optional header name where the user's encrypted credential is injected (e.g., "Authorization") */
  authHeaderName?: string;
  /** Optional prefix such as "Bearer " */
  authHeaderPrefix?: string;
  /** Short input placeholder shown in the Run Tool drawer */
  inputPlaceholder?: string;
}

export interface CommunityPlugin {
  id: string;
  apiVersion: typeof PLUGIN_API_VERSION;
  name: string;
  slug: string;
  icon: string;
  description: string;
  documentation: string;
  category: PluginCategory;
  version: string;
  permissions: PluginPermission[];
  runtime: PluginRuntimeConfig;
  /** Official ApexNova built-in plugins vs community-submitted plugins */
  isOfficial: boolean;
  creatorUid: string;
  creatorName: string;
  creatorBio?: string;
  status: ModerationStatus;
  moderationNote?: string;
  /** Transparent disclosures required before installation */
  isPaid: boolean;
  pricingNotice?: string;
  externalServiceNotice?: string;
  dataAccessNotice: string;
  requiresUserApiKey: boolean;
  supportedWorkflows: Array<'chat' | 'command' | 'genius' | 'factcheck' | 'gameforge' | 'creator'>;
  installCount: number;
  averageRating: number;
  reviewCount: number;
  reviews: PluginReview[];
  versionHistory: PluginVersionEntry[];
  createdAt: number;
  updatedAt: number;
}

export interface InstalledPluginRecord {
  pluginId: string;
  installedVersion: string;
  enabled: boolean;
  installedAt: number;
  updatedAt: number;
  hasStoredCredential?: boolean;
  credentialMaskedPreview?: string | null;
}

export interface AssistantKnowledgeFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  excerpt: string;
}

export interface CustomAssistant {
  id: string;
  name: string;
  icon: string;
  description: string;
  instructions: string;
  category: PluginCategory;
  responseStyle: AssistantResponseStyle;
  starterPrompts: string[];
  knowledgeFiles: AssistantKnowledgeFile[];
  enabledPluginIds: string[];
  visibility: AssistantVisibility;
  shareSlug: string;
  version: string;
  updateNotes: string;
  isOfficial: boolean;
  creatorUid: string;
  creatorName: string;
  status: ModerationStatus;
  moderationNote?: string;
  capabilitiesNotice: string;
  useCount: number;
  saveCount: number;
  averageRating: number;
  reviewCount: number;
  reviews: PluginReview[];
  createdAt: number;
  updatedAt: number;
}

export interface CommunityReport {
  id: string;
  targetType: 'plugin' | 'assistant';
  targetId: string;
  targetName: string;
  reporterUid: string;
  reporterName: string;
  reason: 'security' | 'broken' | 'misleading' | 'abuse' | 'privacy' | 'other';
  details: string;
  status: 'open' | 'resolved' | 'dismissed';
  resolutionNote?: string;
  createdAt: number;
  resolvedAt?: number;
}

export interface CommunityAuditEvent {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: 'user' | 'creator' | 'admin';
  action: string;
  targetType: 'plugin' | 'assistant' | 'report' | 'credential';
  targetId: string;
  summary: string;
  timestamp: number;
}

export interface ManifestValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  normalizedPermissions: PluginPermission[];
}

export interface PluginExecutionResult {
  ok: boolean;
  pluginId: string;
  pluginName: string;
  pluginVersion: string;
  runtimeType: PluginRuntimeType;
  permissionsUsed: PluginPermission[];
  outputText: string;
  structuredData?: unknown;
  durationMs: number;
  error?: string;
}

export interface CommunityCatalogResponse {
  apiVersion: typeof PLUGIN_API_VERSION;
  plugins: CommunityPlugin[];
  assistants: CustomAssistant[];
  installedPlugins: InstalledPluginRecord[];
  savedAssistantIds: string[];
  myPlugins: CommunityPlugin[];
  myAssistants: CustomAssistant[];
  isAdmin: boolean;
}

export interface CommunityAdminOverview {
  pendingPlugins: CommunityPlugin[];
  pendingAssistants: CustomAssistant[];
  allPlugins: CommunityPlugin[];
  allAssistants: CustomAssistant[];
  reports: CommunityReport[];
  auditLog: CommunityAuditEvent[];
}
