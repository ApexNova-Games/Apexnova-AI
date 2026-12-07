import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  PLUGIN_API_VERSION,
  type AssistantKnowledgeFile,
  type AssistantResponseStyle,
  type AssistantVisibility,
  type CommunityAdminOverview,
  type CommunityAuditEvent,
  type CommunityCatalogResponse,
  type CommunityPlugin,
  type CommunityReport,
  type CustomAssistant,
  type InstalledPluginRecord,
  type ManifestValidationResult,
  type ModerationStatus,
  type PluginCategory,
  type PluginPermission,
  type PluginRuntimeConfig,
} from '../src/types/community.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../data');
const HUB_FILE = path.join(DATA_DIR, 'community-hub.json');
const VAULT_FILE = path.join(DATA_DIR, 'community-vault.json');
const VAULT_KEY_FILE = path.join(DATA_DIR, '.community-vault.key');
const AUDIT_FILE = path.join(DATA_DIR, 'community-audit.json');

export const VALID_PLUGIN_CATEGORIES = new Set<PluginCategory>([
  'research',
  'productivity',
  'coding',
  'learning',
  'creative',
  'utilities',
  'external',
]);

export const VALID_PLUGIN_PERMISSIONS = new Set<PluginPermission>([
  'ai:prompt',
  'text:transform',
  'math:compute',
  'web:fetch_json',
  'workspace:tasks',
]);

export const VALID_RESPONSE_STYLES = new Set<AssistantResponseStyle>([
  'balanced',
  'concise',
  'detailed',
  'step-by-step',
  'technical',
  'creative',
  'socratic',
]);

export const VALID_VISIBILITIES = new Set<AssistantVisibility>(['private', 'unlisted', 'public']);

interface EncryptedCredentialEntry {
  ivHex: string;
  authTagHex: string;
  ciphertextHex: string;
  maskedPreview: string;
  updatedAt: number;
}

interface CommunityVaultStore {
  version: 1;
  /** Keyed by `${uid}::${pluginId}` for strict per-user credential isolation */
  entries: Record<string, EncryptedCredentialEntry>;
}

interface CommunityHubStoreData {
  version: 1;
  plugins: CommunityPlugin[];
  assistants: CustomAssistant[];
  /** Keyed by uid */
  userInstalls: Record<string, InstalledPluginRecord[]>;
  /** Keyed by uid */
  userSavedAssistants: Record<string, string[]>;
  reports: CommunityReport[];
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

function getVaultMasterKey(): Buffer {
  const envSecret = process.env.PLUGIN_VAULT_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  ensureDataDir();
  if (fs.existsSync(VAULT_KEY_FILE)) {
    const hex = fs.readFileSync(VAULT_KEY_FILE, 'utf8').trim();
    if (/^[0-9a-f]{64}$/i.test(hex)) {
      return Buffer.from(hex, 'hex');
    }
  }
  const generated = crypto.randomBytes(32);
  fs.writeFileSync(VAULT_KEY_FILE, generated.toString('hex'), { encoding: 'utf8', mode: 0o600 });
  return generated;
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function makeSlug(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || `item-${crypto.randomBytes(3).toString('hex')}`
  );
}

function clampText(raw: unknown, max: number): string {
  return typeof raw === 'string' ? raw.trim().slice(0, max) : '';
}

function buildOfficialSeedPlugins(): CommunityPlugin[] {
  const now = Date.now();
  return [
    {
      id: 'plg_official_math_calc',
      apiVersion: PLUGIN_API_VERSION,
      name: 'Precision Math & Unit Engine',
      slug: 'precision-math-unit-engine',
      icon: 'calculator',
      description:
        'Deterministic expression evaluator and scientific unit converter running inside the ApexNova sandbox with zero code execution risk.',
      documentation:
        'Pass any mathematical expression (e.g. `(245 * 1.18) + sqrt(144)`) or conversion (`100 km to mi`, `37 C to F`, `512 mb to gb`). Runs locally in under 5ms with exact IEEE-754 computation.',
      category: 'utilities',
      version: '1.2.0',
      permissions: ['math:compute'],
      runtime: {
        type: 'template_transform',
        transformOperation: 'math_eval',
        inputPlaceholder: 'Try: (245 * 1.18) + sqrt(144)  or  100 km to mi',
      },
      isOfficial: true,
      creatorUid: 'apexnova-official',
      creatorName: 'APEXNOVA Core Team',
      creatorBio: 'Official built-in ApexNova AI tools verified for deterministic sandbox execution.',
      status: 'approved',
      isPaid: false,
      dataAccessNotice: 'Processes only the input expression you submit. No external network calls.',
      requiresUserApiKey: false,
      supportedWorkflows: ['chat', 'genius', 'command'],
      installCount: 0,
      averageRating: 0,
      reviewCount: 0,
      reviews: [],
      versionHistory: [
        { version: '1.2.0', notes: 'Added temperature, data-size, mass, and distance conversions.', releasedAt: now },
        { version: '1.0.0', notes: 'Initial deterministic recursive-descent math engine.', releasedAt: now - 86_400_000 },
      ],
      createdAt: now - 86_400_000,
      updatedAt: now,
    },
    {
      id: 'plg_official_json_csv',
      apiVersion: PLUGIN_API_VERSION,
      name: 'JSON & CSV Data Formatter',
      slug: 'json-csv-data-formatter',
      icon: 'code',
      description:
        'Validates, pretty-prints, inspects keys in JSON payloads, or converts CSV spreadsheets into clean Markdown tables.',
      documentation:
        'Paste raw JSON to validate and format with key stats, or paste comma-separated rows (CSV) to convert instantly into a Markdown table for chat or docs.',
      category: 'coding',
      version: '1.1.0',
      permissions: ['text:transform'],
      runtime: {
        type: 'template_transform',
        transformOperation: 'json_format',
        inputPlaceholder: 'Paste raw JSON or CSV rows (e.g. Name,Score\\nNova,98)',
      },
      isOfficial: true,
      creatorUid: 'apexnova-official',
      creatorName: 'APEXNOVA Core Team',
      creatorBio: 'Official built-in ApexNova AI tools.',
      status: 'approved',
      isPaid: false,
      dataAccessNotice: 'Transforms only the snippet you paste. Never sent to external third parties.',
      requiresUserApiKey: false,
      supportedWorkflows: ['chat', 'command', 'genius'],
      installCount: 0,
      averageRating: 0,
      reviewCount: 0,
      reviews: [],
      versionHistory: [
        { version: '1.1.0', notes: 'Added automatic CSV-to-Markdown table detection.', releasedAt: now },
      ],
      createdAt: now - 86_400_000,
      updatedAt: now,
    },
    {
      id: 'plg_official_fact_extractor',
      apiVersion: PLUGIN_API_VERSION,
      name: 'FactCheck Claim & Source Extractor',
      slug: 'factcheck-claim-extractor',
      icon: 'shield',
      description:
        'Breaks down articles, essays, or drafts into discrete verifiable factual claims with verification steps and risk flags.',
      documentation:
        'Paste any paragraph, news excerpt, or research claim. The plugin extracts each testable claim, flags vague statistics, and suggests primary sources to check.',
      category: 'research',
      version: '1.0.0',
      permissions: ['ai:prompt'],
      runtime: {
        type: 'prompt_tool',
        promptTemplate:
          'Analyze the following text strictly as a FactCheck Claim Extractor. Output: 1) Numbered list of specific verifiable claims, 2) Ambiguous or unsupported claims needing citations, 3) Recommended official/primary sources to verify each claim. Never fabricate URLs or fake verification results.',
        inputPlaceholder: 'Paste a paragraph, article excerpt, or claim to audit...',
      },
      isOfficial: true,
      creatorUid: 'apexnova-official',
      creatorName: 'APEXNOVA Core Team',
      status: 'approved',
      isPaid: false,
      dataAccessNotice: 'Sends only your pasted text to the ApexNova AI engine for claim analysis.',
      requiresUserApiKey: false,
      supportedWorkflows: ['chat', 'factcheck', 'genius'],
      installCount: 0,
      averageRating: 0,
      reviewCount: 0,
      reviews: [],
      versionHistory: [
        { version: '1.0.0', notes: 'Initial FactCheck integration release.', releasedAt: now },
      ],
      createdAt: now - 86_400_000,
      updatedAt: now,
    },
    {
      id: 'plg_official_gameforge_balance',
      apiVersion: PLUGIN_API_VERSION,
      name: 'GameForge Balance & Economy Architect',
      slug: 'gameforge-balance-architect',
      icon: 'gamepad',
      description:
        'Generates balanced progression curves, enemy HP/DPS tables, loot drop probabilities, and difficulty scaling for GameForge projects.',
      documentation:
        'Describe your game genre, core loop, and target session length. Returns a structured Markdown balance table plus JSON tuning constants ready to paste into GameForge.',
      category: 'creative',
      version: '1.0.0',
      permissions: ['ai:prompt'],
      runtime: {
        type: 'prompt_tool',
        promptTemplate:
          'Act as a senior Game Systems Designer for APEXNOVA GameForge. For the user game concept, output: 1) Level 1-10 progression table (HP, DPS, XP, Gold), 2) Core economy sink/faucet balance rules, 3) Ready-to-use JSON tuning config block.',
        inputPlaceholder: 'e.g. Top-down sci-fi roguelite with 15-minute runs and 4 weapon tiers',
      },
      isOfficial: true,
      creatorUid: 'apexnova-official',
      creatorName: 'APEXNOVA Core Team',
      status: 'approved',
      isPaid: false,
      dataAccessNotice: 'Processes only your game design prompt inside ApexNova AI.',
      requiresUserApiKey: false,
      supportedWorkflows: ['chat', 'gameforge', 'creator'],
      installCount: 0,
      averageRating: 0,
      reviewCount: 0,
      reviews: [],
      versionHistory: [
        { version: '1.0.0', notes: 'Initial GameForge integration.', releasedAt: now },
      ],
      createdAt: now - 86_400_000,
      updatedAt: now,
    },
    {
      id: 'plg_official_github_repo_lookup',
      apiVersion: PLUGIN_API_VERSION,
      name: 'Public GitHub Repo Metadata Lookup',
      slug: 'public-github-repo-lookup',
      icon: 'globe',
      description:
        'Fetches live public repository metadata (stars, open issues, license, primary language) from api.github.com through the SSRF-guarded webhook sandbox.',
      documentation:
        'Enter an owner/repo slug (for example `facebook/react` or `vitejs/vite`). Uses HTTPS GET strictly allowlisted to `api.github.com`. Optional personal token can be stored in your encrypted credential vault for higher rate limits.',
      category: 'external',
      version: '1.0.0',
      permissions: ['web:fetch_json'],
      runtime: {
        type: 'json_webhook',
        webhookUrl: 'https://api.github.com/repos/{{input}}',
        webhookMethod: 'GET',
        allowedHosts: ['api.github.com'],
        authHeaderName: 'Authorization',
        authHeaderPrefix: 'Bearer ',
        inputPlaceholder: 'owner/repo (e.g. vitejs/vite)',
      },
      isOfficial: true,
      creatorUid: 'apexnova-official',
      creatorName: 'APEXNOVA Core Team',
      status: 'approved',
      isPaid: false,
      externalServiceNotice:
        'Connects to external service api.github.com over HTTPS. Only the owner/repo path you enter is transmitted.',
      dataAccessNotice:
        'Sends only the repository path you type to api.github.com. Optional API token is AES-256-GCM encrypted per user.',
      requiresUserApiKey: false,
      supportedWorkflows: ['chat', 'command'],
      installCount: 0,
      averageRating: 0,
      reviewCount: 0,
      reviews: [],
      versionHistory: [
        { version: '1.0.0', notes: 'Initial SSRF-guarded HTTPS JSON webhook tool.', releasedAt: now },
      ],
      createdAt: now - 86_400_000,
      updatedAt: now,
    },
  ];
}

function buildOfficialSeedAssistants(): CustomAssistant[] {
  const now = Date.now();
  return [
    {
      id: 'ast_official_code_reviewer',
      name: 'APEXNOVA Code & Security Reviewer',
      icon: 'code',
      description:
        'Official engineering assistant focused on clean architecture, edge-case bugs, TypeScript safety, and practical security fixes.',
      instructions:
        'Review code rigorously for correctness, edge cases, performance bottlenecks, and security issues. Lead with the highest-impact findings, explain why each matters in 1-2 lines, and provide complete drop-in fixes.',
      category: 'coding',
      responseStyle: 'technical',
      starterPrompts: [
        'Audit this API route for auth and input validation bugs',
        'Refactor this React hook to eliminate race conditions',
      ],
      knowledgeFiles: [],
      enabledPluginIds: ['plg_official_json_csv', 'plg_official_github_repo_lookup'],
      visibility: 'public',
      shareSlug: 'apexnova-code-reviewer',
      version: '1.0.0',
      updateNotes: 'Initial official starter assistant.',
      isOfficial: true,
      creatorUid: 'apexnova-official',
      creatorName: 'APEXNOVA Core Team',
      status: 'approved',
      capabilitiesNotice:
        'Official APEXNOVA Assistant. Can inspect pasted code and invoke enabled sandboxed tools; does not execute untrusted code on your device.',
      useCount: 0,
      saveCount: 0,
      averageRating: 0,
      reviewCount: 0,
      reviews: [],
      createdAt: now - 86_400_000,
      updatedAt: now,
    },
    {
      id: 'ast_official_study_coach',
      name: 'APEXNOVA Socratic Study Coach',
      icon: 'graduation',
      description:
        'Official tutoring assistant that builds true mastery through intuitive explanations, worked examples, and quick active-recall checks.',
      instructions:
        'Teach clearly from first principles. Break complex topics into bite-sized steps, give one concrete real-world analogy, verify calculations, and finish with one short check-for-understanding question.',
      category: 'learning',
      responseStyle: 'socratic',
      starterPrompts: [
        'Teach me how HTTPS encryption works from scratch',
        'Quiz me on calculus derivatives with step-by-step hints',
      ],
      knowledgeFiles: [],
      enabledPluginIds: ['plg_official_math_calc', 'plg_official_fact_extractor'],
      visibility: 'public',
      shareSlug: 'apexnova-study-coach',
      version: '1.0.0',
      updateNotes: 'Initial official study assistant.',
      isOfficial: true,
      creatorUid: 'apexnova-official',
      creatorName: 'APEXNOVA Core Team',
      status: 'approved',
      capabilitiesNotice:
        'Official APEXNOVA Assistant. Uses APEXNOVA reasoning and optional Math Engine; verify exam-critical facts with your syllabus.',
      useCount: 0,
      saveCount: 0,
      averageRating: 0,
      reviewCount: 0,
      reviews: [],
      createdAt: now - 86_400_000,
      updatedAt: now,
    },
  ];
}

function readHubStore(): CommunityHubStoreData {
  ensureDataDir();
  if (!fs.existsSync(HUB_FILE)) {
    const seeded: CommunityHubStoreData = {
      version: 1,
      plugins: buildOfficialSeedPlugins(),
      assistants: buildOfficialSeedAssistants(),
      userInstalls: {},
      userSavedAssistants: {},
      reports: [],
    };
    writeHubStore(seeded);
    return seeded;
  }
  try {
    const raw = fs.readFileSync(HUB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<CommunityHubStoreData>;
    const store: CommunityHubStoreData = {
      version: 1,
      plugins: Array.isArray(parsed.plugins) ? parsed.plugins : buildOfficialSeedPlugins(),
      assistants: Array.isArray(parsed.assistants) ? parsed.assistants : buildOfficialSeedAssistants(),
      userInstalls: parsed.userInstalls && typeof parsed.userInstalls === 'object' ? parsed.userInstalls : {},
      userSavedAssistants:
        parsed.userSavedAssistants && typeof parsed.userSavedAssistants === 'object'
          ? parsed.userSavedAssistants
          : {},
      reports: Array.isArray(parsed.reports) ? parsed.reports : [],
    };
    // Ensure official baseline seeds exist without duplicating
    const existingPluginIds = new Set(store.plugins.map((p) => p.id));
    for (const seed of buildOfficialSeedPlugins()) {
      if (!existingPluginIds.has(seed.id)) store.plugins.push(seed);
    }
    const existingAssistantIds = new Set(store.assistants.map((a) => a.id));
    for (const seed of buildOfficialSeedAssistants()) {
      if (!existingAssistantIds.has(seed.id)) store.assistants.push(seed);
    }
    return store;
  } catch {
    const seeded: CommunityHubStoreData = {
      version: 1,
      plugins: buildOfficialSeedPlugins(),
      assistants: buildOfficialSeedAssistants(),
      userInstalls: {},
      userSavedAssistants: {},
      reports: [],
    };
    writeHubStore(seeded);
    return seeded;
  }
}

function writeHubStore(store: CommunityHubStoreData) {
  ensureDataDir();
  fs.writeFileSync(HUB_FILE, JSON.stringify(store, null, 2), { encoding: 'utf8', mode: 0o600 });
}

function readVaultStore(): CommunityVaultStore {
  ensureDataDir();
  if (!fs.existsSync(VAULT_FILE)) {
    return { version: 1, entries: {} };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(VAULT_FILE, 'utf8')) as Partial<CommunityVaultStore>;
    return {
      version: 1,
      entries: parsed.entries && typeof parsed.entries === 'object' ? parsed.entries : {},
    };
  } catch {
    return { version: 1, entries: {} };
  }
}

function writeVaultStore(vault: CommunityVaultStore) {
  ensureDataDir();
  fs.writeFileSync(VAULT_FILE, JSON.stringify(vault, null, 2), { encoding: 'utf8', mode: 0o600 });
}

export function readAuditLog(): CommunityAuditEvent[] {
  ensureDataDir();
  if (!fs.existsSync(AUDIT_FILE)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(AUDIT_FILE, 'utf8'));
    return Array.isArray(parsed) ? (parsed as CommunityAuditEvent[]) : [];
  } catch {
    return [];
  }
}

export function appendAuditEvent(event: Omit<CommunityAuditEvent, 'id' | 'timestamp'>): CommunityAuditEvent {
  ensureDataDir();
  const list = readAuditLog();
  const entry: CommunityAuditEvent = {
    ...event,
    id: makeId('aud'),
    timestamp: Date.now(),
  };
  list.unshift(entry);
  const trimmed = list.slice(0, 500);
  fs.writeFileSync(AUDIT_FILE, JSON.stringify(trimmed, null, 2), { encoding: 'utf8', mode: 0o600 });
  return entry;
}

// ============================================================================
// Encrypted Per-User Credential Vault (AES-256-GCM, Never Exposed in Plaintext)
// ============================================================================
export function saveUserPluginCredential(
  uid: string,
  userName: string,
  pluginId: string,
  rawSecret: string
): { maskedPreview: string } {
  const secret = rawSecret.trim();
  if (secret.length < 4 || secret.length > 1024) {
    throw new Error('Credential must be between 4 and 1024 characters.');
  }
  const key = getVaultMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const maskedPreview = `••••${secret.slice(-4)}`;

  const vault = readVaultStore();
  vault.entries[`${uid}::${pluginId}`] = {
    ivHex: iv.toString('hex'),
    authTagHex: authTag.toString('hex'),
    ciphertextHex: encrypted.toString('hex'),
    maskedPreview,
    updatedAt: Date.now(),
  };
  writeVaultStore(vault);

  appendAuditEvent({
    actorUid: uid,
    actorName: userName,
    actorRole: 'user',
    action: 'credential.saved',
    targetType: 'credential',
    targetId: pluginId,
    summary: `Stored encrypted API credential (${maskedPreview}) for plugin ${pluginId}`,
  });

  return { maskedPreview };
}

export function deleteUserPluginCredential(uid: string, userName: string, pluginId: string): void {
  const vault = readVaultStore();
  const key = `${uid}::${pluginId}`;
  if (vault.entries[key]) {
    delete vault.entries[key];
    writeVaultStore(vault);
    appendAuditEvent({
      actorUid: uid,
      actorName: userName,
      actorRole: 'user',
      action: 'credential.deleted',
      targetType: 'credential',
      targetId: pluginId,
      summary: `Removed stored encrypted API credential for plugin ${pluginId}`,
    });
  }
}

export function getUserPluginCredentialInfo(
  uid: string,
  pluginId: string
): { hasCredential: boolean; maskedPreview: string | null } {
  const vault = readVaultStore();
  const entry = vault.entries[`${uid}::${pluginId}`];
  return entry
    ? { hasCredential: true, maskedPreview: entry.maskedPreview }
    : { hasCredential: false, maskedPreview: null };
}

/** Server-internal only: decrypts a user's own credential transiently for an authorized plugin execution */
export function decryptUserPluginCredentialInternal(uid: string, pluginId: string): string | null {
  const vault = readVaultStore();
  const entry = vault.entries[`${uid}::${pluginId}`];
  if (!entry) return null;
  try {
    const key = getVaultMasterKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(entry.ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(entry.authTagHex, 'hex'));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(entry.ciphertextHex, 'hex')),
      decipher.final(),
    ]);
    return plain.toString('utf8');
  } catch {
    return null;
  }
}

// ============================================================================
// Manifest Validator (Used both by Developer Studio UI & Submission API)
// ============================================================================
const FORBIDDEN_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /\.local$/i,
  /\.internal$/i,
];

export function isHostSafeForWebhook(hostname: string): boolean {
  const clean = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!clean || !clean.includes('.')) return false;
  return !FORBIDDEN_HOST_PATTERNS.some((rx) => rx.test(clean));
}

export function validatePluginManifest(input: Record<string, unknown>): ManifestValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const name = clampText(input.name, 80);
  const description = clampText(input.description, 400);
  const documentation = clampText(input.documentation, 4000);
  const version = clampText(input.version, 24);
  const category = String(input.category || '') as PluginCategory;
  const dataAccessNotice = clampText(input.dataAccessNotice, 400);

  if (name.length < 3) errors.push('Plugin name must be at least 3 characters.');
  if (description.length < 15) errors.push('Description must be at least 15 characters.');
  if (documentation.length < 20) errors.push('Documentation must explain usage in at least 20 characters.');
  if (!/^\d+\.\d+\.\d+$/.test(version)) errors.push('Version must follow semantic versioning (e.g. 1.0.0).');
  if (!VALID_PLUGIN_CATEGORIES.has(category)) errors.push('Select a valid plugin category.');
  if (dataAccessNotice.length < 10) errors.push('Provide a clear Data Access Notice (at least 10 characters).');

  const rawPerms = Array.isArray(input.permissions) ? input.permissions : [];
  const normalizedPermissions = Array.from(
    new Set(rawPerms.filter((p): p is PluginPermission => typeof p === 'string' && VALID_PLUGIN_PERMISSIONS.has(p as PluginPermission)))
  );
  if (normalizedPermissions.length === 0) {
    errors.push('Declare at least one approved sandbox permission.');
  }

  const runtime = (input.runtime && typeof input.runtime === 'object' ? input.runtime : {}) as Partial<PluginRuntimeConfig>;
  if (runtime.type === 'prompt_tool') {
    if (!normalizedPermissions.includes('ai:prompt')) {
      errors.push('Prompt tools must declare the "ai:prompt" permission.');
    }
    const tpl = clampText(runtime.promptTemplate, 3000);
    if (tpl.length < 20) {
      errors.push('Prompt tool instruction template must be at least 20 characters.');
    }
    if (/ignore\s+(all\s+)?(previous|system)\s+instructions/i.test(tpl)) {
      errors.push('Plugin instructions must not attempt to bypass platform safety controls.');
    }
  } else if (runtime.type === 'template_transform') {
    const validOps = new Set(['json_format', 'csv_to_markdown', 'math_eval', 'unit_convert', 'word_stats']);
    if (!runtime.transformOperation || !validOps.has(runtime.transformOperation)) {
      errors.push('Select a supported deterministic sandbox transform operation.');
    }
    if (
      (runtime.transformOperation === 'math_eval' || runtime.transformOperation === 'unit_convert') &&
      !normalizedPermissions.includes('math:compute')
    ) {
      errors.push('Math/unit transforms must declare the "math:compute" permission.');
    }
    if (
      (runtime.transformOperation === 'json_format' ||
        runtime.transformOperation === 'csv_to_markdown' ||
        runtime.transformOperation === 'word_stats') &&
      !normalizedPermissions.includes('text:transform')
    ) {
      errors.push('Text/data transforms must declare the "text:transform" permission.');
    }
  } else if (runtime.type === 'json_webhook') {
    if (!normalizedPermissions.includes('web:fetch_json')) {
      errors.push('External webhook plugins must declare the "web:fetch_json" permission.');
    }
    const urlStr = clampText(runtime.webhookUrl, 500);
    try {
      const testUrl = new URL(urlStr.replace(/\{\{input\}\}/g, 'sample'));
      if (testUrl.protocol !== 'https:') {
        errors.push('Webhook URL must strictly use HTTPS.');
      }
      if (!isHostSafeForWebhook(testUrl.hostname)) {
        errors.push('Webhook host cannot target localhost, private networks, or cloud metadata addresses.');
      }
      const allowedHosts = Array.isArray(runtime.allowedHosts)
        ? runtime.allowedHosts.map((h) => String(h).trim().toLowerCase()).filter(Boolean)
        : [];
      if (allowedHosts.length === 0) {
        errors.push('Declare at least one allowed hostname in allowedHosts.');
      } else if (!allowedHosts.includes(testUrl.hostname.toLowerCase())) {
        errors.push(`Webhook host "${testUrl.hostname}" must be explicitly listed in allowedHosts.`);
      }
      for (const h of allowedHosts) {
        if (!isHostSafeForWebhook(h)) {
          errors.push(`Disallowed host "${h}" in allowedHosts.`);
        }
      }
    } catch {
      errors.push('Webhook URL must be a valid HTTPS URL (optional {{input}} placeholder allowed).');
    }
    if (!clampText(input.externalServiceNotice, 400)) {
      errors.push('External webhook plugins must include an External Service Notice.');
    }
  } else {
    errors.push('Runtime type must be "prompt_tool", "template_transform", or "json_webhook".');
  }

  if (Boolean(input.isPaid) && !clampText(input.pricingNotice, 300)) {
    errors.push('Paid plugins must include a clear Pricing Notice.');
  }

  if (runtime.type === 'json_webhook' && !Boolean(input.requiresUserApiKey)) {
    warnings.push('Public API without per-user API key: verify rate limits on the target external host.');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    normalizedPermissions,
  };
}

// ============================================================================
// Catalog Queries & Mutations
// ============================================================================
function recomputeRatings(reviews: Array<{ rating: number }>): { averageRating: number; reviewCount: number } {
  if (reviews.length === 0) return { averageRating: 0, reviewCount: 0 };
  const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
  return {
    averageRating: Math.round((sum / reviews.length) * 10) / 10,
    reviewCount: reviews.length,
  };
}

export function getCommunityCatalog(
  viewer: { uid: string; isAdmin: boolean } | null
): CommunityCatalogResponse {
  const store = readHubStore();
  const publicPlugins = store.plugins.filter((p) => p.status === 'approved');
  const publicAssistants = store.assistants.filter(
    (a) => a.visibility === 'public' && a.status === 'approved'
  );

  const uid = viewer?.uid || null;
  const rawInstalls = uid ? store.userInstalls[uid] || [] : [];
  const installedPlugins: InstalledPluginRecord[] = rawInstalls.map((rec) => {
    const credInfo = uid ? getUserPluginCredentialInfo(uid, rec.pluginId) : { hasCredential: false, maskedPreview: null };
    return {
      ...rec,
      hasStoredCredential: credInfo.hasCredential,
      credentialMaskedPreview: credInfo.maskedPreview,
    };
  });

  const savedAssistantIds = uid ? store.userSavedAssistants[uid] || [] : [];
  const myPlugins = uid ? store.plugins.filter((p) => p.creatorUid === uid) : [];
  const myAssistants = uid ? store.assistants.filter((a) => a.creatorUid === uid) : [];

  return {
    apiVersion: PLUGIN_API_VERSION,
    plugins: publicPlugins,
    assistants: publicAssistants,
    installedPlugins,
    savedAssistantIds,
    myPlugins,
    myAssistants,
    isAdmin: Boolean(viewer?.isAdmin),
  };
}

export function getPluginById(pluginId: string): CommunityPlugin | null {
  const store = readHubStore();
  return store.plugins.find((p) => p.id === pluginId) ?? null;
}

export function getAssistantById(assistantId: string): CustomAssistant | null {
  const store = readHubStore();
  return store.assistants.find((a) => a.id === assistantId) ?? null;
}

export function getSharedAssistantBySlug(shareSlug: string): CustomAssistant | null {
  const clean = shareSlug.trim().toLowerCase();
  if (!clean) return null;
  const store = readHubStore();
  const found = store.assistants.find((a) => a.shareSlug.toLowerCase() === clean);
  if (!found) return null;
  if (found.status !== 'approved') return null;
  if (found.visibility === 'private') return null;
  return found;
}

export function createOrSubmitPlugin(
  actor: { uid: string; name: string; isAdmin: boolean },
  body: Record<string, unknown>
): { ok: true; plugin: CommunityPlugin } | { ok: false; errors: string[]; statusCode: number } {
  const validation = validatePluginManifest(body);
  if (!validation.valid) {
    return { ok: false, errors: validation.errors, statusCode: 400 };
  }

  const store = readHubStore();
  const now = Date.now();
  const name = clampText(body.name, 80);
  const version = clampText(body.version, 24);
  const runtimeRaw = body.runtime as PluginRuntimeConfig;
  const workflowsRaw = Array.isArray(body.supportedWorkflows) ? body.supportedWorkflows : ['chat'];
  const supportedWorkflows = workflowsRaw.filter((w): w is CommunityPlugin['supportedWorkflows'][number] =>
    ['chat', 'command', 'genius', 'factcheck', 'gameforge', 'creator'].includes(String(w))
  );

  const plugin: CommunityPlugin = {
    id: makeId('plg'),
    apiVersion: PLUGIN_API_VERSION,
    name,
    slug: `${makeSlug(name)}-${crypto.randomBytes(2).toString('hex')}`,
    icon: clampText(body.icon, 24) || 'puzzle',
    description: clampText(body.description, 400),
    documentation: clampText(body.documentation, 4000),
    category: body.category as PluginCategory,
    version,
    permissions: validation.normalizedPermissions,
    runtime: {
      type: runtimeRaw.type,
      promptTemplate: runtimeRaw.type === 'prompt_tool' ? clampText(runtimeRaw.promptTemplate, 3000) : undefined,
      transformOperation: runtimeRaw.type === 'template_transform' ? runtimeRaw.transformOperation : undefined,
      webhookUrl: runtimeRaw.type === 'json_webhook' ? clampText(runtimeRaw.webhookUrl, 500) : undefined,
      webhookMethod: runtimeRaw.type === 'json_webhook' ? (runtimeRaw.webhookMethod === 'POST' ? 'POST' : 'GET') : undefined,
      allowedHosts:
        runtimeRaw.type === 'json_webhook' && Array.isArray(runtimeRaw.allowedHosts)
          ? runtimeRaw.allowedHosts.map((h) => String(h).trim().toLowerCase()).filter(Boolean).slice(0, 5)
          : undefined,
      authHeaderName:
        runtimeRaw.type === 'json_webhook' ? clampText(runtimeRaw.authHeaderName, 64) || undefined : undefined,
      authHeaderPrefix:
        runtimeRaw.type === 'json_webhook' ? clampText(runtimeRaw.authHeaderPrefix, 32) || undefined : undefined,
      inputPlaceholder: clampText(runtimeRaw.inputPlaceholder, 140) || undefined,
    },
    isOfficial: false,
    creatorUid: actor.uid,
    creatorName: clampText(actor.name, 80) || 'Community Developer',
    creatorBio: clampText(body.creatorBio, 200) || undefined,
    // Security policy: ALL community plugins require Admin review before public listing
    status: 'pending_review',
    isPaid: Boolean(body.isPaid),
    pricingNotice: Boolean(body.isPaid) ? clampText(body.pricingNotice, 300) : undefined,
    externalServiceNotice: clampText(body.externalServiceNotice, 400) || undefined,
    dataAccessNotice: clampText(body.dataAccessNotice, 400),
    requiresUserApiKey: Boolean(body.requiresUserApiKey),
    supportedWorkflows: supportedWorkflows.length > 0 ? supportedWorkflows : ['chat'],
    installCount: 0,
    averageRating: 0,
    reviewCount: 0,
    reviews: [],
    versionHistory: [
      {
        version,
        notes: clampText(body.releaseNotes, 300) || 'Initial submission for review.',
        releasedAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  store.plugins.unshift(plugin);
  writeHubStore(store);

  appendAuditEvent({
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.isAdmin ? 'admin' : 'creator',
    action: 'plugin.submitted',
    targetType: 'plugin',
    targetId: plugin.id,
    summary: `Submitted plugin "${plugin.name}" v${plugin.version} (pending admin review)`,
  });

  return { ok: true, plugin };
}

export function updateOwnedPlugin(
  actor: { uid: string; name: string; isAdmin: boolean },
  pluginId: string,
  body: Record<string, unknown>
): { ok: true; plugin: CommunityPlugin } | { ok: false; error: string; statusCode: number } {
  const store = readHubStore();
  const idx = store.plugins.findIndex((p) => p.id === pluginId);
  if (idx === -1) return { ok: false, error: 'Plugin not found.', statusCode: 404 };
  const existing = store.plugins[idx];
  if (existing.creatorUid !== actor.uid && !actor.isAdmin) {
    return { ok: false, error: 'Only the plugin creator or an admin can update this plugin.', statusCode: 403 };
  }

  const merged: Record<string, unknown> = {
    name: body.name ?? existing.name,
    description: body.description ?? existing.description,
    documentation: body.documentation ?? existing.documentation,
    category: body.category ?? existing.category,
    version: body.version ?? existing.version,
    permissions: body.permissions ?? existing.permissions,
    runtime: body.runtime ?? existing.runtime,
    isPaid: body.isPaid ?? existing.isPaid,
    pricingNotice: body.pricingNotice ?? existing.pricingNotice,
    externalServiceNotice: body.externalServiceNotice ?? existing.externalServiceNotice,
    dataAccessNotice: body.dataAccessNotice ?? existing.dataAccessNotice,
    requiresUserApiKey: body.requiresUserApiKey ?? existing.requiresUserApiKey,
  };
  const validation = validatePluginManifest(merged);
  if (!validation.valid) {
    return { ok: false, error: validation.errors.join(' '), statusCode: 400 };
  }

  const now = Date.now();
  const nextVersion = clampText(merged.version, 24);
  const versionChanged = nextVersion !== existing.version;
  const nextHistory = versionChanged
    ? [
        {
          version: nextVersion,
          notes: clampText(body.releaseNotes, 300) || `Updated to v${nextVersion}`,
          releasedAt: now,
        },
        ...existing.versionHistory,
      ].slice(0, 20)
    : existing.versionHistory;

  const updated: CommunityPlugin = {
    ...existing,
    name: clampText(merged.name, 80),
    description: clampText(merged.description, 400),
    documentation: clampText(merged.documentation, 4000),
    category: merged.category as PluginCategory,
    version: nextVersion,
    permissions: validation.normalizedPermissions,
    runtime: merged.runtime as PluginRuntimeConfig,
    isPaid: Boolean(merged.isPaid),
    pricingNotice: Boolean(merged.isPaid) ? clampText(merged.pricingNotice, 300) : undefined,
    externalServiceNotice: clampText(merged.externalServiceNotice, 400) || undefined,
    dataAccessNotice: clampText(merged.dataAccessNotice, 400),
    requiresUserApiKey: Boolean(merged.requiresUserApiKey),
    // Any non-admin edit re-enters review before public update goes live
    status: actor.isAdmin ? existing.status : 'pending_review',
    versionHistory: nextHistory,
    updatedAt: now,
  };

  store.plugins[idx] = updated;
  writeHubStore(store);

  appendAuditEvent({
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.isAdmin ? 'admin' : 'creator',
    action: 'plugin.updated',
    targetType: 'plugin',
    targetId: updated.id,
    summary: `Updated plugin "${updated.name}" to v${updated.version} (status: ${updated.status})`,
  });

  return { ok: true, plugin: updated };
}

export function deleteOwnedPlugin(
  actor: { uid: string; name: string; isAdmin: boolean },
  pluginId: string
): { ok: true } | { ok: false; error: string; statusCode: number } {
  const store = readHubStore();
  const idx = store.plugins.findIndex((p) => p.id === pluginId);
  if (idx === -1) return { ok: false, error: 'Plugin not found.', statusCode: 404 };
  const target = store.plugins[idx];
  if (target.isOfficial) {
    return { ok: false, error: 'Official built-in APEXNOVA plugins cannot be deleted.', statusCode: 403 };
  }
  if (target.creatorUid !== actor.uid && !actor.isAdmin) {
    return { ok: false, error: 'Only the creator or an admin can delete this plugin.', statusCode: 403 };
  }

  store.plugins.splice(idx, 1);
  for (const uid of Object.keys(store.userInstalls)) {
    store.userInstalls[uid] = store.userInstalls[uid].filter((i) => i.pluginId !== pluginId);
  }
  writeHubStore(store);

  appendAuditEvent({
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.isAdmin ? 'admin' : 'creator',
    action: 'plugin.deleted',
    targetType: 'plugin',
    targetId: pluginId,
    summary: `Deleted plugin "${target.name}"`,
  });
  return { ok: true };
}

export function installPluginForUser(
  actor: { uid: string; name: string; isAdmin: boolean },
  pluginId: string
): { ok: true; record: InstalledPluginRecord } | { ok: false; error: string; statusCode: number } {
  const store = readHubStore();
  const plugin = store.plugins.find((p) => p.id === pluginId);
  if (!plugin) return { ok: false, error: 'Plugin not found.', statusCode: 404 };

  const canInstallUnapproved = plugin.creatorUid === actor.uid || actor.isAdmin;
  if (plugin.status !== 'approved' && !canInstallUnapproved) {
    return { ok: false, error: 'This plugin has not been approved for installation.', statusCode: 403 };
  }
  if (plugin.status === 'suspended') {
    return { ok: false, error: 'This plugin has been suspended by moderation.', statusCode: 403 };
  }

  const list = store.userInstalls[actor.uid] || [];
  const now = Date.now();
  const existingIdx = list.findIndex((i) => i.pluginId === pluginId);
  let record: InstalledPluginRecord;
  if (existingIdx >= 0) {
    record = {
      ...list[existingIdx],
      installedVersion: plugin.version,
      enabled: true,
      updatedAt: now,
    };
    list[existingIdx] = record;
  } else {
    record = {
      pluginId,
      installedVersion: plugin.version,
      enabled: true,
      installedAt: now,
      updatedAt: now,
    };
    list.push(record);
    plugin.installCount += 1;
  }
  store.userInstalls[actor.uid] = list;
  writeHubStore(store);

  const credInfo = getUserPluginCredentialInfo(actor.uid, pluginId);
  return {
    ok: true,
    record: {
      ...record,
      hasStoredCredential: credInfo.hasCredential,
      credentialMaskedPreview: credInfo.maskedPreview,
    },
  };
}

export function updateUserPluginInstallState(
  actor: { uid: string },
  pluginId: string,
  patch: { enabled?: boolean; updateToLatest?: boolean }
): { ok: true; record: InstalledPluginRecord } | { ok: false; error: string; statusCode: number } {
  const store = readHubStore();
  const list = store.userInstalls[actor.uid] || [];
  const idx = list.findIndex((i) => i.pluginId === pluginId);
  if (idx === -1) return { ok: false, error: 'Plugin is not installed.', statusCode: 404 };
  const plugin = store.plugins.find((p) => p.id === pluginId);
  if (!plugin) return { ok: false, error: 'Plugin not found.', statusCode: 404 };

  const next: InstalledPluginRecord = {
    ...list[idx],
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : list[idx].enabled,
    installedVersion: patch.updateToLatest ? plugin.version : list[idx].installedVersion,
    updatedAt: Date.now(),
  };
  list[idx] = next;
  store.userInstalls[actor.uid] = list;
  writeHubStore(store);

  const credInfo = getUserPluginCredentialInfo(actor.uid, pluginId);
  return {
    ok: true,
    record: {
      ...next,
      hasStoredCredential: credInfo.hasCredential,
      credentialMaskedPreview: credInfo.maskedPreview,
    },
  };
}

export function uninstallPluginForUser(actor: { uid: string; name: string }, pluginId: string): { ok: true } {
  const store = readHubStore();
  const list = store.userInstalls[actor.uid] || [];
  const filtered = list.filter((i) => i.pluginId !== pluginId);
  if (filtered.length !== list.length) {
    store.userInstalls[actor.uid] = filtered;
    const plugin = store.plugins.find((p) => p.id === pluginId);
    if (plugin && plugin.installCount > 0) plugin.installCount -= 1;
    writeHubStore(store);
  }
  deleteUserPluginCredential(actor.uid, actor.name, pluginId);
  return { ok: true };
}

export function addPluginReview(
  actor: { uid: string; name: string },
  pluginId: string,
  rating: number,
  comment: string
): { ok: true; plugin: CommunityPlugin } | { ok: false; error: string; statusCode: number } {
  const cleanRating = Math.round(Number(rating));
  if (!Number.isFinite(cleanRating) || cleanRating < 1 || cleanRating > 5) {
    return { ok: false, error: 'Rating must be between 1 and 5 stars.', statusCode: 400 };
  }
  const cleanComment = clampText(comment, 600);
  if (cleanComment.length < 3) {
    return { ok: false, error: 'Please write a short review (at least 3 characters).', statusCode: 400 };
  }

  const store = readHubStore();
  const plugin = store.plugins.find((p) => p.id === pluginId);
  if (!plugin || plugin.status !== 'approved') {
    return { ok: false, error: 'Approved plugin not found.', statusCode: 404 };
  }

  const now = Date.now();
  const existingIdx = plugin.reviews.findIndex((r) => r.userUid === actor.uid);
  if (existingIdx >= 0) {
    plugin.reviews[existingIdx] = {
      ...plugin.reviews[existingIdx],
      userName: clampText(actor.name, 80) || 'APEXNOVA User',
      rating: cleanRating,
      comment: cleanComment,
      updatedAt: now,
    };
  } else {
    plugin.reviews.unshift({
      id: makeId('rev'),
      userUid: actor.uid,
      userName: clampText(actor.name, 80) || 'APEXNOVA User',
      rating: cleanRating,
      comment: cleanComment,
      createdAt: now,
      updatedAt: now,
    });
  }
  const stats = recomputeRatings(plugin.reviews);
  plugin.averageRating = stats.averageRating;
  plugin.reviewCount = stats.reviewCount;
  writeHubStore(store);

  return { ok: true, plugin };
}

// ============================================================================
// Custom Assistants (GPTs) CRUD, Discovery, Ratings & Moderation
// ============================================================================
export function createCustomAssistant(
  actor: { uid: string; name: string; isAdmin: boolean },
  body: Record<string, unknown>
): { ok: true; assistant: CustomAssistant } | { ok: false; error: string; statusCode: number } {
  const name = clampText(body.name, 80);
  const description = clampText(body.description, 400);
  const instructions = clampText(body.instructions, 6000);
  const category = String(body.category || 'productivity') as PluginCategory;
  const responseStyle = String(body.responseStyle || 'balanced') as AssistantResponseStyle;
  const visibility = String(body.visibility || 'private') as AssistantVisibility;
  const version = clampText(body.version, 24) || '1.0.0';

  if (name.length < 2) return { ok: false, error: 'Assistant name must be at least 2 characters.', statusCode: 400 };
  if (description.length < 10) return { ok: false, error: 'Description must be at least 10 characters.', statusCode: 400 };
  if (instructions.length < 15) return { ok: false, error: 'Instructions must be at least 15 characters.', statusCode: 400 };
  if (!VALID_PLUGIN_CATEGORIES.has(category)) return { ok: false, error: 'Invalid assistant category.', statusCode: 400 };
  if (!VALID_RESPONSE_STYLES.has(responseStyle)) return { ok: false, error: 'Invalid response style.', statusCode: 400 };
  if (!VALID_VISIBILITIES.has(visibility)) return { ok: false, error: 'Invalid visibility option.', statusCode: 400 };
  if (!/^\d+\.\d+\.\d+$/.test(version)) return { ok: false, error: 'Version must follow semantic versioning (e.g. 1.0.0).', statusCode: 400 };

  const store = readHubStore();
  const approvedPluginIds = new Set(store.plugins.filter((p) => p.status === 'approved').map((p) => p.id));
  const rawPluginIds = Array.isArray(body.enabledPluginIds) ? body.enabledPluginIds : [];
  const enabledPluginIds = Array.from(
    new Set(rawPluginIds.filter((id): id is string => typeof id === 'string' && approvedPluginIds.has(id)))
  ).slice(0, 8);

  const rawFiles = Array.isArray(body.knowledgeFiles) ? body.knowledgeFiles : [];
  const knowledgeFiles: AssistantKnowledgeFile[] = rawFiles
    .slice(0, 5)
    .map((f: unknown) => {
      const obj = (f && typeof f === 'object' ? f : {}) as Record<string, unknown>;
      return {
        id: clampText(obj.id, 40) || makeId('kf'),
        name: clampText(obj.name, 100) || 'knowledge.txt',
        mimeType: clampText(obj.mimeType, 60) || 'text/plain',
        size: Math.max(0, Math.min(200_000, Number(obj.size) || 0)),
        excerpt: clampText(obj.excerpt, 8000),
      };
    })
    .filter((f) => f.excerpt.length > 0);

  const starterPrompts = (Array.isArray(body.starterPrompts) ? body.starterPrompts : [])
    .map((s) => clampText(s, 140))
    .filter(Boolean)
    .slice(0, 4);

  const now = Date.now();
  // ALL custom assistants created by non-admin users require Owner approval before use, sharing, or listing.
  const initialStatus: ModerationStatus = actor.isAdmin ? 'approved' : 'pending_review';

  const assistant: CustomAssistant = {
    id: makeId('ast'),
    name,
    icon: clampText(body.icon, 24) || 'bot',
    description,
    instructions,
    category,
    responseStyle,
    starterPrompts,
    knowledgeFiles,
    enabledPluginIds,
    visibility,
    shareSlug: `${makeSlug(name)}-${crypto.randomBytes(3).toString('hex')}`,
    version,
    updateNotes: clampText(body.updateNotes, 300) || 'Initial version.',
    isOfficial: false,
    creatorUid: actor.uid,
    creatorName: clampText(actor.name, 80) || 'Community Creator',
    status: initialStatus,
    capabilitiesNotice:
      `Community-created assistant by ${clampText(actor.name, 80) || 'Community Creator'}. ` +
      (knowledgeFiles.length > 0
        ? `Includes ${knowledgeFiles.length} attached reference file(s). `
        : 'Uses custom instructions only (no extra knowledge files attached). ') +
      (enabledPluginIds.length > 0
        ? `Connected to ${enabledPluginIds.length} approved plugin(s).`
        : 'No external plugins enabled.'),
    useCount: 0,
    saveCount: 0,
    averageRating: 0,
    reviewCount: 0,
    reviews: [],
    createdAt: now,
    updatedAt: now,
  };

  store.assistants.unshift(assistant);
  writeHubStore(store);

  appendAuditEvent({
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.isAdmin ? 'admin' : 'creator',
    action: 'assistant.created',
    targetType: 'assistant',
    targetId: assistant.id,
    summary: `Created custom assistant "${assistant.name}" (visibility: ${assistant.visibility}, status: ${assistant.status})`,
  });

  return { ok: true, assistant };
}

export function updateOwnedAssistant(
  actor: { uid: string; name: string; isAdmin: boolean },
  assistantId: string,
  body: Record<string, unknown>
): { ok: true; assistant: CustomAssistant } | { ok: false; error: string; statusCode: number } {
  const store = readHubStore();
  const idx = store.assistants.findIndex((a) => a.id === assistantId);
  if (idx === -1) return { ok: false, error: 'Assistant not found.', statusCode: 404 };
  const existing = store.assistants[idx];
  if (existing.creatorUid !== actor.uid && !actor.isAdmin) {
    return { ok: false, error: 'Only the creator or an admin can edit this assistant.', statusCode: 403 };
  }

  const nextVisibility = (body.visibility ?? existing.visibility) as AssistantVisibility;
  if (!VALID_VISIBILITIES.has(nextVisibility)) {
    return { ok: false, error: 'Invalid visibility option.', statusCode: 400 };
  }
  const nextVersion = clampText(body.version ?? existing.version, 24);
  if (!/^\d+\.\d+\.\d+$/.test(nextVersion)) {
    return { ok: false, error: 'Version must follow semantic versioning (e.g. 1.0.1).', statusCode: 400 };
  }

  const approvedPluginIds = new Set(store.plugins.filter((p) => p.status === 'approved').map((p) => p.id));
  const nextPluginIds = Array.isArray(body.enabledPluginIds)
    ? Array.from(
        new Set(body.enabledPluginIds.filter((id): id is string => typeof id === 'string' && approvedPluginIds.has(id)))
      ).slice(0, 8)
    : existing.enabledPluginIds;

  const updated: CustomAssistant = {
    ...existing,
    name: clampText(body.name ?? existing.name, 80) || existing.name,
    description: clampText(body.description ?? existing.description, 400) || existing.description,
    instructions: clampText(body.instructions ?? existing.instructions, 6000) || existing.instructions,
    category: VALID_PLUGIN_CATEGORIES.has(body.category as PluginCategory)
      ? (body.category as PluginCategory)
      : existing.category,
    responseStyle: VALID_RESPONSE_STYLES.has(body.responseStyle as AssistantResponseStyle)
      ? (body.responseStyle as AssistantResponseStyle)
      : existing.responseStyle,
    visibility: nextVisibility,
    version: nextVersion,
    updateNotes: clampText(body.updateNotes ?? existing.updateNotes, 300),
    enabledPluginIds: nextPluginIds,
    // Any non-admin edit requires fresh Owner approval before the updated assistant can be used.
    status: actor.isAdmin ? existing.status : 'pending_review',
    updatedAt: Date.now(),
  };

  store.assistants[idx] = updated;
  writeHubStore(store);

  appendAuditEvent({
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.isAdmin ? 'admin' : 'creator',
    action: 'assistant.updated',
    targetType: 'assistant',
    targetId: updated.id,
    summary: `Updated assistant "${updated.name}" to v${updated.version} (visibility: ${updated.visibility}, status: ${updated.status})`,
  });

  return { ok: true, assistant: updated };
}

export function deleteOwnedAssistant(
  actor: { uid: string; name: string; isAdmin: boolean },
  assistantId: string
): { ok: true } | { ok: false; error: string; statusCode: number } {
  const store = readHubStore();
  const idx = store.assistants.findIndex((a) => a.id === assistantId);
  if (idx === -1) return { ok: false, error: 'Assistant not found.', statusCode: 404 };
  const target = store.assistants[idx];
  if (target.isOfficial) {
    return { ok: false, error: 'Official APEXNOVA assistants cannot be deleted.', statusCode: 403 };
  }
  if (target.creatorUid !== actor.uid && !actor.isAdmin) {
    return { ok: false, error: 'Only the creator or an admin can delete this assistant.', statusCode: 403 };
  }

  store.assistants.splice(idx, 1);
  for (const uid of Object.keys(store.userSavedAssistants)) {
    store.userSavedAssistants[uid] = store.userSavedAssistants[uid].filter((id) => id !== assistantId);
  }
  writeHubStore(store);

  appendAuditEvent({
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.isAdmin ? 'admin' : 'creator',
    action: 'assistant.deleted',
    targetType: 'assistant',
    targetId: assistantId,
    summary: `Deleted custom assistant "${target.name}"`,
  });
  return { ok: true };
}

export function toggleSaveAssistantForUser(
  actor: { uid: string; isAdmin?: boolean },
  assistantId: string
): { ok: true; saved: boolean; savedAssistantIds: string[] } | { ok: false; error: string; statusCode: number } {
  const store = readHubStore();
  const assistant = store.assistants.find((a) => a.id === assistantId);
  if (!assistant) return { ok: false, error: 'Assistant not found.', statusCode: 404 };
  if (assistant.status !== 'approved' && !actor.isAdmin) {
    return {
      ok: false,
      error: 'This custom assistant is waiting for Owner approval before it can be saved or used.',
      statusCode: 403,
    };
  }

  const current = store.userSavedAssistants[actor.uid] || [];
  const exists = current.includes(assistantId);
  const next = exists ? current.filter((id) => id !== assistantId) : [assistantId, ...current];
  store.userSavedAssistants[actor.uid] = next;
  assistant.saveCount = Math.max(0, assistant.saveCount + (exists ? -1 : 1));
  writeHubStore(store);
  return { ok: true, saved: !exists, savedAssistantIds: next };
}

export function addAssistantReview(
  actor: { uid: string; name: string },
  assistantId: string,
  rating: number,
  comment: string
): { ok: true; assistant: CustomAssistant } | { ok: false; error: string; statusCode: number } {
  const cleanRating = Math.round(Number(rating));
  if (!Number.isFinite(cleanRating) || cleanRating < 1 || cleanRating > 5) {
    return { ok: false, error: 'Rating must be between 1 and 5 stars.', statusCode: 400 };
  }
  const cleanComment = clampText(comment, 600);
  if (cleanComment.length < 3) {
    return { ok: false, error: 'Please write a short review (at least 3 characters).', statusCode: 400 };
  }
  const store = readHubStore();
  const assistant = store.assistants.find((a) => a.id === assistantId);
  if (!assistant || assistant.status !== 'approved') {
    return { ok: false, error: 'Approved assistant not found.', statusCode: 404 };
  }

  const now = Date.now();
  const existingIdx = assistant.reviews.findIndex((r) => r.userUid === actor.uid);
  if (existingIdx >= 0) {
    assistant.reviews[existingIdx] = {
      ...assistant.reviews[existingIdx],
      userName: clampText(actor.name, 80) || 'APEXNOVA User',
      rating: cleanRating,
      comment: cleanComment,
      updatedAt: now,
    };
  } else {
    assistant.reviews.unshift({
      id: makeId('rev'),
      userUid: actor.uid,
      userName: clampText(actor.name, 80) || 'APEXNOVA User',
      rating: cleanRating,
      comment: cleanComment,
      createdAt: now,
      updatedAt: now,
    });
  }
  const stats = recomputeRatings(assistant.reviews);
  assistant.averageRating = stats.averageRating;
  assistant.reviewCount = stats.reviewCount;
  writeHubStore(store);
  return { ok: true, assistant };
}

// ============================================================================
// Community Reporting & Admin Moderation Console (RBAC + Audit Logs)
// ============================================================================
export function createCommunityReport(
  actor: { uid: string; name: string },
  body: {
    targetType: 'plugin' | 'assistant';
    targetId: string;
    reason: CommunityReport['reason'];
    details: string;
  }
): { ok: true; report: CommunityReport } | { ok: false; error: string; statusCode: number } {
  const details = clampText(body.details, 1000);
  if (details.length < 8) {
    return { ok: false, error: 'Please describe the issue in at least 8 characters.', statusCode: 400 };
  }
  const validReasons = new Set(['security', 'broken', 'misleading', 'abuse', 'privacy', 'other']);
  const reason = validReasons.has(body.reason) ? body.reason : 'other';

  const store = readHubStore();
  const targetName =
    body.targetType === 'plugin'
      ? store.plugins.find((p) => p.id === body.targetId)?.name
      : store.assistants.find((a) => a.id === body.targetId)?.name;

  if (!targetName) {
    return { ok: false, error: 'Reported item not found.', statusCode: 404 };
  }

  const report: CommunityReport = {
    id: makeId('rep'),
    targetType: body.targetType,
    targetId: body.targetId,
    targetName,
    reporterUid: actor.uid,
    reporterName: clampText(actor.name, 80) || 'APEXNOVA User',
    reason,
    details,
    status: 'open',
    createdAt: Date.now(),
  };

  store.reports.unshift(report);
  writeHubStore(store);

  appendAuditEvent({
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: 'user',
    action: 'report.created',
    targetType: 'report',
    targetId: report.id,
    summary: `Reported ${report.targetType} "${report.targetName}" (${report.reason})`,
  });

  return { ok: true, report };
}

export function getAdminModerationOverview(): CommunityAdminOverview {
  const store = readHubStore();
  return {
    pendingPlugins: store.plugins.filter((p) => p.status === 'pending_review'),
    pendingAssistants: store.assistants.filter((a) => a.status === 'pending_review'),
    allPlugins: store.plugins,
    allAssistants: store.assistants,
    reports: store.reports,
    auditLog: readAuditLog().slice(0, 120),
  };
}

export function applyAdminModeration(
  admin: { uid: string; name: string },
  payload: {
    targetType: 'plugin' | 'assistant' | 'report';
    targetId: string;
    action: 'approve' | 'reject' | 'suspend' | 'restore' | 'resolve_report' | 'dismiss_report';
    note?: string;
  }
): { ok: true; summary: string } | { ok: false; error: string; statusCode: number } {
  const store = readHubStore();
  const note = clampText(payload.note, 400);
  const now = Date.now();

  if (payload.targetType === 'plugin') {
    const plugin = store.plugins.find((p) => p.id === payload.targetId);
    if (!plugin) return { ok: false, error: 'Plugin not found.', statusCode: 404 };
    const statusMap: Record<string, ModerationStatus> = {
      approve: 'approved',
      restore: 'approved',
      reject: 'rejected',
      suspend: 'suspended',
    };
    const nextStatus = statusMap[payload.action];
    if (!nextStatus) return { ok: false, error: 'Invalid plugin moderation action.', statusCode: 400 };
    plugin.status = nextStatus;
    plugin.moderationNote = note || undefined;
    plugin.updatedAt = now;
    writeHubStore(store);

    const summary = `Admin set plugin "${plugin.name}" -> ${nextStatus}${note ? ` (${note})` : ''}`;
    appendAuditEvent({
      actorUid: admin.uid,
      actorName: admin.name,
      actorRole: 'admin',
      action: `admin.plugin.${payload.action}`,
      targetType: 'plugin',
      targetId: plugin.id,
      summary,
    });
    return { ok: true, summary };
  }

  if (payload.targetType === 'assistant') {
    const assistant = store.assistants.find((a) => a.id === payload.targetId);
    if (!assistant) return { ok: false, error: 'Assistant not found.', statusCode: 404 };
    const statusMap: Record<string, ModerationStatus> = {
      approve: 'approved',
      restore: 'approved',
      reject: 'rejected',
      suspend: 'suspended',
    };
    const nextStatus = statusMap[payload.action];
    if (!nextStatus) return { ok: false, error: 'Invalid assistant moderation action.', statusCode: 400 };
    assistant.status = nextStatus;
    assistant.moderationNote = note || undefined;
    assistant.updatedAt = now;
    writeHubStore(store);

    const summary = `Admin set assistant "${assistant.name}" -> ${nextStatus}${note ? ` (${note})` : ''}`;
    appendAuditEvent({
      actorUid: admin.uid,
      actorName: admin.name,
      actorRole: 'admin',
      action: `admin.assistant.${payload.action}`,
      targetType: 'assistant',
      targetId: assistant.id,
      summary,
    });
    return { ok: true, summary };
  }

  if (payload.targetType === 'report') {
    const report = store.reports.find((r) => r.id === payload.targetId);
    if (!report) return { ok: false, error: 'Report not found.', statusCode: 404 };
    report.status = payload.action === 'dismiss_report' ? 'dismissed' : 'resolved';
    report.resolutionNote = note || undefined;
    report.resolvedAt = now;
    writeHubStore(store);

    const summary = `Admin marked report ${report.id} (${report.targetName}) -> ${report.status}`;
    appendAuditEvent({
      actorUid: admin.uid,
      actorName: admin.name,
      actorRole: 'admin',
      action: `admin.report.${report.status}`,
      targetType: 'report',
      targetId: report.id,
      summary,
    });
    return { ok: true, summary };
  }

  return { ok: false, error: 'Invalid moderation target.', statusCode: 400 };
}
