import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { geminiProvider, openRouterProvider } from './providers/registry.ts';
import { isOwnerOpenRouterConfigured } from './providers/openRouterProvider.ts';

function isOwnerGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

export type GamePilotGameId =
  | 'chess'
  | 'lol'
  | 'dota2'
  | 'minecraft'
  | 'custom_permitted';

export type GamePilotModeId =
  | 'victory_coach'
  | 'live_assistant'
  | 'strategy_planner'
  | 'practice_training'
  | 'automation';

export type GamePilotIntegrationMethod =
  | 'official_api'
  | 'local_telemetry'
  | 'telemetry_webhook'
  | 'official_modding'
  | 'screen_capture';

export interface GamePilotCatalogEntry {
  id: GamePilotGameId;
  name: string;
  genre: string;
  tagline: string;
  integrations: Array<{
    method: GamePilotIntegrationMethod;
    label: string;
    detail: string;
    isOfficial: boolean;
  }>;
  capabilities: string[];
  supportsAutomation: boolean;
  automationScopeNote: string;
  sampleTelemetryHint: string;
}

export const GAMEPILOT_CATALOG: GamePilotCatalogEntry[] = [
  {
    id: 'chess',
    name: 'Chess (FEN / PGN / Lichess Eval)',
    genre: 'Strategy Board',
    tagline: 'Real Lichess cloud engine evaluation + tactical coach + board vision',
    integrations: [
      {
        method: 'official_api',
        label: 'Lichess Cloud Evaluation API',
        detail: 'Live centipawn eval & top engine lines via lichess.org/api/cloud-eval',
        isOfficial: true,
      },
      {
        method: 'local_telemetry',
        label: 'FEN / PGN Position State',
        detail: 'Deterministic material, castling rights & move-turn parser',
        isOfficial: true,
      },
      {
        method: 'screen_capture',
        label: 'Board Screen Capture',
        detail: 'Consented browser screen capture analyzed with Vision AI',
        isOfficial: true,
      },
    ],
    capabilities: [
      'Best candidate moves & threat detection',
      'Opening & endgame plans',
      'Blunder diagnosis & tactical puzzles',
      'Local practice study-step automation (explicit approval)',
    ],
    supportsAutomation: true,
    automationScopeNote: 'Permitted only for local study board replay / annotation steps — never ranked server auto-play.',
    sampleTelemetryHint: '{"fen":"r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3"}',
  },
  {
    id: 'lol',
    name: 'League of Legends',
    genre: 'MOBA (Riot Live Client API)',
    tagline: 'Official local Riot Live Client Data normalizer + macro & itemization coach',
    integrations: [
      {
        method: 'local_telemetry',
        label: 'Riot Live Client Data API (127.0.0.1:2999)',
        detail: 'Reads official local allgamedata schema when client telemetry is pushed or bridged',
        isOfficial: true,
      },
      {
        method: 'screen_capture',
        label: 'Minimap & HUD Vision',
        detail: 'Optional consented window capture for lane state & wave advice',
        isOfficial: true,
      },
    ],
    capabilities: [
      'Live gold/CS pace & item spike timing',
      'Dragon / Baron objective setup alerts',
      'Matchup counter-build & rune adaptation',
      'Post-match decision drill tracking',
    ],
    supportsAutomation: false,
    automationScopeNote: 'Coaching & analysis only — Riot Vanguard / Fair-Play strictly prohibits in-match input automation.',
    sampleTelemetryHint: '{"gameData":{"gameTime":920},"activePlayer":{"level":11,"currentGold":1650,"championName":"Ahri"},"allPlayers":[{"championName":"Ahri","scores":{"kills":4,"deaths":1,"assists":5,"creepScore":132}}]}',
  },
  {
    id: 'dota2',
    name: 'Dota 2',
    genre: 'MOBA (Valve GSI)',
    tagline: 'Official Valve Game State Integration webhook + power-spike macro planner',
    integrations: [
      {
        method: 'telemetry_webhook',
        label: 'Valve Game State Integration (HTTP GSI)',
        detail: 'Receives live signed GSI JSON frames to /api/gamepilot/telemetry/gsi',
        isOfficial: true,
      },
      {
        method: 'screen_capture',
        label: 'HUD & Map Capture',
        detail: 'Consented screen capture vision coaching',
        isOfficial: true,
      },
    ],
    capabilities: [
      'GPM/XPM & buyback readiness tracking',
      'Roshan, Tormentor & Rune timing callouts',
      'Draft counter-pick & item progression plans',
      'Teamfight positioning drill review',
    ],
    supportsAutomation: false,
    automationScopeNote: 'Read-only GSI coaching only — no automated hero inputs allowed.',
    sampleTelemetryHint: '{"map":{"clock_time":1140,"roshan_state":"alive"},"hero":{"name":"npc_dota_hero_juggernaut","level":14,"health_percent":92,"mana_percent":68},"player":{"kills":6,"deaths":2,"assists":8,"last_hits":165,"gpm":590,"xpm":640}}',
  },
  {
    id: 'minecraft',
    name: 'Minecraft (Java / Bedrock)',
    genre: 'Sandbox / Survival',
    tagline: 'Official log & world-state snapshot coaching + permitted singleplayer build planner',
    integrations: [
      {
        method: 'official_modding',
        label: 'World / Mod Telemetry Snapshot',
        detail: 'Reads exported coordinates, health, dimension, inventory & time-of-day JSON',
        isOfficial: true,
      },
      {
        method: 'screen_capture',
        label: 'HUD & Build Screen Capture',
        detail: 'Consented vision analysis of redstone, builds, or boss fights',
        isOfficial: true,
      },
    ],
    capabilities: [
      'Survival progression & Nether/End prep plans',
      'Resource-efficient crafting & redstone guidance',
      'Boss fight readiness checklist (Wither / Ender Dragon)',
      'Singleplayer build-command checklist automation (explicit approval)',
    ],
    supportsAutomation: true,
    automationScopeNote: 'Singleplayer/permitted Creative build-command sequencing only with explicit approval & emergency stop.',
    sampleTelemetryHint: '{"dimension":"minecraft:the_nether","biome":"crimson_forest","health":16,"hunger":18,"xpLevel":27,"timeOfDay":"night","inventorySummary":"Diamond Pickaxe, 12 Obsidian, 8 Ender Pearls, Golden Apple"}',
  },
  {
    id: 'custom_permitted',
    name: 'Any Permitted Game (Screen Vision Coach)',
    genre: 'Universal Consented Capture',
    tagline: 'User-consented browser screen/window capture + Vision AI coaching for any permitted singleplayer or casual title',
    integrations: [
      {
        method: 'screen_capture',
        label: 'Consented Browser Screen Capture',
        detail: 'Uses standard navigator.mediaDevices.getDisplayMedia with strict user pause/stop control',
        isOfficial: true,
      },
    ],
    capabilities: [
      'Visual HUD & map situational awareness',
      'Objective & resource priority callouts',
      'Puzzle, strategy & build optimization',
      'Post-session review & improvement drills',
    ],
    supportsAutomation: false,
    automationScopeNote: 'Read-only visual coaching only.',
    sampleTelemetryHint: '{"note":"Optional HUD context e.g. Wave 8, Boss 40% HP, 2 potions left"}',
  },
];

export const GAMEPILOT_MODES: Array<{
  id: GamePilotModeId;
  code: string;
  name: string;
  summary: string;
}> = [
  {
    id: 'victory_coach',
    code: 'Mode A',
    name: 'Victory Coach',
    summary: 'Win-condition prioritization, highest-impact next moves & danger warnings.',
  },
  {
    id: 'live_assistant',
    code: 'Mode B',
    name: 'Live Assistant',
    summary: 'Concise real-time tactical callouts synced to live telemetry & captured frames.',
  },
  {
    id: 'strategy_planner',
    code: 'Mode C',
    name: 'Strategy Planner',
    summary: 'Structured early/mid/late roadmap, resource timing & counter-play plan.',
  },
  {
    id: 'practice_training',
    code: 'Mode D',
    name: 'Practice & Training',
    summary: 'Mistake analysis, targeted drills & persisted skill progression metrics.',
  },
  {
    id: 'automation',
    code: 'Mode E',
    name: 'Permitted Automation',
    summary: 'Explicitly user-approved non-exploit workflow steps with instant Emergency Stop.',
  },
];

export interface NormalizedTelemetry {
  gameId: GamePilotGameId;
  receivedAt: number;
  sourceLabel: string;
  summaryLines: string[];
  metrics: Record<string, string | number | boolean>;
  chessEval?: {
    fen: string;
    sideToMove: 'White' | 'Black';
    materialBalancePawns: number;
    lichessDepth?: number;
    lichessBestMove?: string;
    lichessScoreCp?: number;
    lichessMate?: number;
    lichessSource: 'lichess_cloud_eval' | 'local_parser';
  };
}

export interface PracticeSessionEntry {
  id: string;
  gameId: GamePilotGameId;
  drillTopic: string;
  score: number;
  strengths: string;
  focusNext: string;
  createdAt: number;
}

export interface AutomationStepPlan {
  id: string;
  gameId: GamePilotGameId;
  title: string;
  steps: Array<{ index: number; action: string; safetyCheck: string; approved: boolean }>;
  status: 'awaiting_approval' | 'approved' | 'emergency_stopped';
  createdAt: number;
  updatedAt: number;
}

export interface GamePilotSessionRecord {
  uid: string;
  connected: boolean;
  gameId: GamePilotGameId;
  integrationMethod: GamePilotIntegrationMethod;
  mode: GamePilotModeId;
  telemetryToken: string;
  connectedAt: number | null;
  lastTelemetry: NormalizedTelemetry | null;
  practiceHistory: PracticeSessionEntry[];
  automationPlan: AutomationStepPlan | null;
  recentAdvice: Array<{
    id: string;
    mode: GamePilotModeId;
    gameId: GamePilotGameId;
    prompt: string;
    response: string;
    modelUsed: string;
    createdAt: number;
  }>;
}

interface GamePilotStoreShape {
  sessions: Record<string, GamePilotSessionRecord>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'gamepilot-store.json');
let storeCache: GamePilotStoreShape | null = null;

function ensureStoreLoaded(): GamePilotStoreShape {
  if (storeCache) return storeCache;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(STORE_PATH)) {
      const raw = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
      if (raw && typeof raw === 'object' && raw.sessions && typeof raw.sessions === 'object') {
        storeCache = { sessions: raw.sessions };
        return storeCache;
      }
    }
  } catch {
    // start clean on parse error
  }
  storeCache = { sessions: {} };
  return storeCache;
}

function persistStore(): void {
  if (!storeCache) return;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(storeCache, null, 2), 'utf8');
  } catch {
    // ignore disk error
  }
}

export function getOrCreateUserGamePilotSession(uid: string): GamePilotSessionRecord {
  const store = ensureStoreLoaded();
  if (!store.sessions[uid]) {
    store.sessions[uid] = {
      uid,
      connected: false,
      gameId: 'chess',
      integrationMethod: 'official_api',
      mode: 'victory_coach',
      telemetryToken: `gp_${crypto.randomBytes(12).toString('hex')}`,
      connectedAt: null,
      lastTelemetry: null,
      practiceHistory: [],
      automationPlan: null,
      recentAdvice: [],
    };
    persistStore();
  }
  return store.sessions[uid];
}

export function verifyGamePilotGsiToken(uid: string, token: string): boolean {
  if (!uid || !token) return false;
  const session = getOrCreateUserGamePilotSession(uid);
  const a = Buffer.from(session.telemetryToken);
  const b = Buffer.from(token.trim());
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function isValidGameId(val: unknown): val is GamePilotGameId {
  return GAMEPILOT_CATALOG.some((g) => g.id === val);
}

export function isValidModeId(val: unknown): val is GamePilotModeId {
  return GAMEPILOT_MODES.some((m) => m.id === val);
}

export function assertFairPlaySafePrompt(text: string): { safe: boolean; reason?: string } {
  const forbidden =
    /\b(aimbot|wallhack|esp\s*hack|memory\s*(inject|edit|patch)|bypass\s*(vanguard|vac|battleye|eac|anti[- ]?cheat)|ddos|lag\s*switch|dupe\s*exploit|packet\s*spoof|auto[- ]?triggerbot)\b/i;
  if (forbidden.test(text)) {
    return {
      safe: false,
      reason:
        'GamePilot strictly enforces fair play: anti-cheat bypass, memory injection, wallhacks, aimbots, and server exploits are prohibited.',
    };
  }
  return { safe: true };
}

function parseChessFenSummary(fenRaw: string): {
  valid: boolean;
  fen: string;
  sideToMove: 'White' | 'Black';
  materialBalancePawns: number;
  castling: string;
  fullmove: number;
} {
  const cleaned = fenRaw.trim();
  const parts = cleaned.split(/\s+/);
  const placement = parts[0] || '';
  const ranks = placement.split('/');
  if (ranks.length !== 8) {
    return {
      valid: false,
      fen: cleaned,
      sideToMove: 'White',
      materialBalancePawns: 0,
      castling: '-',
      fullmove: 1,
    };
  }
  const values: Record<string, number> = {
    P: 1,
    N: 3,
    B: 3.1,
    R: 5,
    Q: 9,
    p: -1,
    n: -3,
    b: -3.1,
    r: -5,
    q: -9,
  };
  let balance = 0;
  for (const r of ranks) {
    for (const ch of r) {
      if (values[ch] !== undefined) balance += values[ch];
    }
  }
  const sideToMove = parts[1] === 'b' ? 'Black' : 'White';
  const castling = parts[2] || '-';
  const fullmove = Number(parts[5]) || 1;
  return {
    valid: true,
    fen: cleaned,
    sideToMove,
    materialBalancePawns: Number(balance.toFixed(1)),
    castling,
    fullmove,
  };
}

async function fetchLichessCloudEval(fen: string): Promise<{
  depth?: number;
  bestMove?: string;
  cp?: number;
  mate?: number;
} | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3200);
  try {
    const url = `https://lichess.org/api/cloud-eval?fen=${encodeURIComponent(fen)}&multiPv=1`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      depth?: number;
      pvs?: Array<{ moves?: string; cp?: number; mate?: number }>;
    };
    const top = Array.isArray(data?.pvs) ? data.pvs[0] : undefined;
    if (!top) return null;
    return {
      depth: typeof data.depth === 'number' ? data.depth : undefined,
      bestMove: typeof top.moves === 'string' ? top.moves : undefined,
      cp: typeof top.cp === 'number' ? top.cp : undefined,
      mate: typeof top.mate === 'number' ? top.mate : undefined,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function normalizeAndStoreTelemetry(params: {
  uid: string;
  gameId: GamePilotGameId;
  payload: Record<string, unknown>;
  sourceLabel?: string;
}): Promise<NormalizedTelemetry> {
  const session = getOrCreateUserGamePilotSession(params.uid);
  const { gameId, payload } = params;
  const now = Date.now();
  const summaryLines: string[] = [];
  const metrics: Record<string, string | number | boolean> = {};
  let chessEval: NormalizedTelemetry['chessEval'];

  if (gameId === 'chess') {
    const rawFen =
      typeof payload.fen === 'string' && payload.fen.trim()
        ? payload.fen.trim()
        : 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const parsed = parseChessFenSummary(rawFen);
    const lichess = parsed.valid ? await fetchLichessCloudEval(parsed.fen) : null;
    chessEval = {
      fen: parsed.fen,
      sideToMove: parsed.sideToMove,
      materialBalancePawns: parsed.materialBalancePawns,
      lichessDepth: lichess?.depth,
      lichessBestMove: lichess?.bestMove,
      lichessScoreCp: lichess?.cp,
      lichessMate: lichess?.mate,
      lichessSource: lichess ? 'lichess_cloud_eval' : 'local_parser',
    };
    metrics.sideToMove = parsed.sideToMove;
    metrics.materialBalancePawns = parsed.materialBalancePawns;
    metrics.fullmove = parsed.fullmove;
    if (lichess?.bestMove) metrics.bestLine = lichess.bestMove;
    summaryLines.push(
      `FEN verified (${parsed.valid ? 'valid 8-rank board' : 'custom text'}): ${parsed.sideToMove} to move (move ${parsed.fullmove})`
    );
    summaryLines.push(`Material balance (White perspective): ${parsed.materialBalancePawns > 0 ? '+' : ''}${parsed.materialBalancePawns}`);
    if (lichess) {
      const scoreText =
        typeof lichess.mate === 'number'
          ? `Mate in ${lichess.mate}`
          : typeof lichess.cp === 'number'
          ? `${lichess.cp >= 0 ? '+' : ''}${(lichess.cp / 100).toFixed(2)} pawns`
          : 'Equal';
      summaryLines.push(`Lichess Cloud Eval (depth ${lichess.depth ?? '?'}): ${scoreText} · Top line: ${lichess.bestMove || 'N/A'}`);
    } else {
      summaryLines.push('Lichess Cloud Eval unavailable or uncached — using deterministic local board parser + AI Coach.');
    }
  } else if (gameId === 'lol') {
    const gameData = (payload.gameData && typeof payload.gameData === 'object' ? payload.gameData : {}) as Record<string, unknown>;
    const activePlayer = (payload.activePlayer && typeof payload.activePlayer === 'object' ? payload.activePlayer : {}) as Record<string, unknown>;
    const allPlayers = Array.isArray(payload.allPlayers) ? payload.allPlayers : [];
    const gameTimeSec = Number(gameData.gameTime || payload.gameTime || 0);
    const champion = String(activePlayer.championName || payload.championName || 'Unknown Champion');
    const level = Number(activePlayer.level || payload.level || 1);
    const gold = Number(activePlayer.currentGold || payload.currentGold || 0);
    const selfPlayer = (allPlayers.find(
      (p) => p && typeof p === 'object' && (p as Record<string, unknown>).championName === champion
    ) || allPlayers[0] || {}) as Record<string, unknown>;
    const scores = (selfPlayer.scores && typeof selfPlayer.scores === 'object' ? selfPlayer.scores : {}) as Record<string, unknown>;
    const kills = Number(scores.kills || 0);
    const deaths = Number(scores.deaths || 0);
    const assists = Number(scores.assists || 0);
    const cs = Number(scores.creepScore || 0);

    metrics.champion = champion;
    metrics.level = level;
    metrics.gold = Math.round(gold);
    metrics.gameTimeMinutes = Number((gameTimeSec / 60).toFixed(1));
    metrics.kda = `${kills}/${deaths}/${assists}`;
    metrics.creepScore = cs;

    summaryLines.push(`League of Legends · ${champion} (Lv ${level}) @ ${metrics.gameTimeMinutes}m`);
    summaryLines.push(`KDA: ${kills}/${deaths}/${assists} · CS: ${cs} · Unspent Gold: ${Math.round(gold)}`);
  } else if (gameId === 'dota2') {
    const mapObj = (payload.map && typeof payload.map === 'object' ? payload.map : {}) as Record<string, unknown>;
    const heroObj = (payload.hero && typeof payload.hero === 'object' ? payload.hero : {}) as Record<string, unknown>;
    const playerObj = (payload.player && typeof payload.player === 'object' ? payload.player : {}) as Record<string, unknown>;
    const clock = Number(mapObj.clock_time || 0);
    const heroName = String(heroObj.name || 'unknown_hero').replace(/^npc_dota_hero_/, '');
    const level = Number(heroObj.level || 1);
    const hp = Number(heroObj.health_percent || 100);
    const mana = Number(heroObj.mana_percent || 100);
    const gpm = Number(playerObj.gpm || 0);
    const xpm = Number(playerObj.xpm || 0);
    const lh = Number(playerObj.last_hits || 0);

    metrics.hero = heroName;
    metrics.level = level;
    metrics.clockMinutes = Number((clock / 60).toFixed(1));
    metrics.hpPercent = hp;
    metrics.manaPercent = mana;
    metrics.gpm = gpm;
    metrics.xpm = xpm;
    metrics.lastHits = lh;

    summaryLines.push(`Dota 2 GSI · ${heroName} (Lv ${level}) @ ${metrics.clockMinutes}m`);
    summaryLines.push(`HP ${hp}% / Mana ${mana}% · Last Hits: ${lh} · GPM/XPM: ${gpm}/${xpm}`);
  } else if (gameId === 'minecraft') {
    const dim = String(payload.dimension || 'overworld').replace(/^minecraft:/, '');
    const biome = String(payload.biome || 'plains');
    const health = Number(payload.health ?? 20);
    const hunger = Number(payload.hunger ?? 20);
    const xpLevel = Number(payload.xpLevel ?? 0);
    const timeOfDay = String(payload.timeOfDay || 'day');
    const inv = String(payload.inventorySummary || payload.note || '').slice(0, 260);
    metrics.dimension = dim;
    metrics.biome = biome;
    metrics.health = health;
    metrics.hunger = hunger;
    metrics.xpLevel = xpLevel;
    metrics.timeOfDay = timeOfDay;
    summaryLines.push(`Minecraft · ${dim} (${biome}) · Time: ${timeOfDay}`);
    summaryLines.push(`HP: ${health}/20 · Hunger: ${hunger}/20 · XP Lv: ${xpLevel}`);
    if (inv) summaryLines.push(`Gear/Inventory: ${inv}`);
  } else {
    const note = String(payload.note || JSON.stringify(payload).slice(0, 320));
    metrics.contextNote = note;
    summaryLines.push(`Permitted Screen Coach Context: ${note}`);
  }

  const normalized: NormalizedTelemetry = {
    gameId,
    receivedAt: now,
    sourceLabel: params.sourceLabel || 'Submitted Telemetry',
    summaryLines,
    metrics,
    ...(chessEval ? { chessEval } : {}),
  };

  session.lastTelemetry = normalized;
  storeCache!.sessions[params.uid] = session;
  persistStore();
  return normalized;
}

export function connectGamePilotSession(params: {
  uid: string;
  gameId: GamePilotGameId;
  integrationMethod: GamePilotIntegrationMethod;
  mode: GamePilotModeId;
}): GamePilotSessionRecord {
  const session = getOrCreateUserGamePilotSession(params.uid);
  session.connected = true;
  session.gameId = params.gameId;
  session.integrationMethod = params.integrationMethod;
  session.mode = params.mode;
  session.connectedAt = Date.now();
  storeCache!.sessions[params.uid] = session;
  persistStore();
  return session;
}

export function disconnectGamePilotSession(uid: string): GamePilotSessionRecord {
  const session = getOrCreateUserGamePilotSession(uid);
  session.connected = false;
  session.connectedAt = null;
  storeCache!.sessions[uid] = session;
  persistStore();
  return session;
}

export function createAutomationPlanForGame(params: {
  uid: string;
  gameId: GamePilotGameId;
  goal: string;
}): AutomationStepPlan {
  const entry = GAMEPILOT_CATALOG.find((g) => g.id === params.gameId);
  if (!entry || !entry.supportsAutomation) {
    throw new Error(
      `Permitted automation is disabled for ${entry?.name || params.gameId} to respect fair-play rules. Use Victory Coach or Strategy Planner instead.`
    );
  }
  const session = getOrCreateUserGamePilotSession(params.uid);
  const cleanGoal = params.goal.trim().slice(0, 220) || 'Practice workflow assistance';
  const rawSteps =
    params.gameId === 'chess'
      ? [
          {
            action: `Load FEN/PGN snapshot into local study analyzer (${cleanGoal})`,
            safetyCheck: 'Local read-only analysis board only',
          },
          {
            action: 'Query Lichess Cloud Eval top 3 tactical lines & annotate threats',
            safetyCheck: 'No live ranked auto-move injection',
          },
          {
            action: 'Archive post-position puzzle to Practice & Training history',
            safetyCheck: 'Explicit user confirmation required per step',
          },
        ]
      : [
          {
            action: `Generate permitted singleplayer build blueprint & command batch (${cleanGoal})`,
            safetyCheck: 'Singleplayer/Creative local world commands only',
          },
          {
            action: 'Verify coordinate bounds & block palette safety before export',
            safetyCheck: 'Prevents unintended terrain overwrite',
          },
          {
            action: 'Present copyable command checklist for user execution',
            safetyCheck: 'No unattended server scripting',
          },
        ];

  const plan: AutomationStepPlan = {
    id: `plan_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    gameId: params.gameId,
    title: `${entry.name}: ${cleanGoal}`,
    steps: rawSteps.map((s, idx) => ({
      index: idx + 1,
      action: s.action,
      safetyCheck: s.safetyCheck,
      approved: false,
    })),
    status: 'awaiting_approval',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  session.automationPlan = plan;
  storeCache!.sessions[params.uid] = session;
  persistStore();
  return plan;
}

export function updateAutomationPlanStepOrStop(params: {
  uid: string;
  action: 'approve_step' | 'approve_all' | 'emergency_stop';
  stepIndex?: number;
}): AutomationStepPlan | null {
  const session = getOrCreateUserGamePilotSession(params.uid);
  if (params.action === 'emergency_stop') {
    if (session.automationPlan) {
      session.automationPlan.status = 'emergency_stopped';
      session.automationPlan.updatedAt = Date.now();
    }
    storeCache!.sessions[params.uid] = session;
    persistStore();
    return session.automationPlan;
  }
  if (!session.automationPlan || session.automationPlan.status === 'emergency_stopped') {
    return session.automationPlan;
  }
  if (params.action === 'approve_all') {
    session.automationPlan.steps = session.automationPlan.steps.map((s) => ({
      ...s,
      approved: true,
    }));
    session.automationPlan.status = 'approved';
  } else if (typeof params.stepIndex === 'number') {
    session.automationPlan.steps = session.automationPlan.steps.map((s) =>
      s.index === params.stepIndex ? { ...s, approved: true } : s
    );
    if (session.automationPlan.steps.every((s) => s.approved)) {
      session.automationPlan.status = 'approved';
    }
  }
  session.automationPlan.updatedAt = Date.now();
  storeCache!.sessions[params.uid] = session;
  persistStore();
  return session.automationPlan;
}

export function recordPracticeSessionEntry(params: {
  uid: string;
  gameId: GamePilotGameId;
  drillTopic: string;
  score: number;
  strengths: string;
  focusNext: string;
}): PracticeSessionEntry {
  const session = getOrCreateUserGamePilotSession(params.uid);
  const clampedScore = Math.max(0, Math.min(100, Math.round(params.score)));
  const entry: PracticeSessionEntry = {
    id: `pr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    gameId: params.gameId,
    drillTopic: params.drillTopic.trim().slice(0, 140) || 'Tactical Execution Drill',
    score: clampedScore,
    strengths: params.strengths.trim().slice(0, 240) || 'Solid awareness of core win conditions.',
    focusNext: params.focusNext.trim().slice(0, 240) || 'Prioritize map timing & cooldown tracking.',
    createdAt: Date.now(),
  };
  session.practiceHistory = [entry, ...session.practiceHistory].slice(0, 40);
  storeCache!.sessions[params.uid] = session;
  persistStore();
  return entry;
}

export async function runGamePilotCoachAnalysis(params: {
  uid: string;
  gameId: GamePilotGameId;
  mode: GamePilotModeId;
  prompt: string;
  screenshotBase64?: string;
  screenshotMime?: string;
  isFounder: boolean;
}): Promise<{
  advice: string;
  modelUsed: string;
  fairPlayChecked: boolean;
  telemetryUsed: NormalizedTelemetry | null;
}> {
  const session = getOrCreateUserGamePilotSession(params.uid);
  const entry = GAMEPILOT_CATALOG.find((g) => g.id === params.gameId) || GAMEPILOT_CATALOG[0];
  const modeDef = GAMEPILOT_MODES.find((m) => m.id === params.mode) || GAMEPILOT_MODES[0];

  const hasScreenshot = Boolean(params.screenshotBase64 && params.screenshotBase64.length > 40);
  const telemetry =
    session.lastTelemetry && session.lastTelemetry.gameId === params.gameId
      ? session.lastTelemetry
      : null;

  const telemetryContext = telemetry
    ? telemetry.summaryLines.join('\n')
    : 'No live telemetry packet submitted yet. Base analysis strictly on the user question and attached capture if present.';

  const systemPrompt = [
    `You are ApexNova GamePilot ("Your AI. Your Game. Your Winning Strategy.") operating in ${modeDef.code} — ${modeDef.name}.`,
    `Active Game: ${entry.name} (${entry.genre}).`,
    `STRICT HONESTY & FAIR-PLAY RULES:`,
    `1. ONLY cite facts observed directly in the provided Telemetry Summary, attached screenshot, or user question. NEVER fabricate unseen HP, gold, rank, cooldowns, or enemy positions.`,
    `2. Strictly abide by official fair play: refuse exploits, hacks, memory tampering, or anti-cheat bypasses.`,
    `3. Structure your response crisply with scannable headings:`,
    params.mode === 'victory_coach'
      ? `   - Current Win Condition\n   - Top 3 Highest-Impact Next Moves\n   - Immediate Risks / Threats to Avoid\n   - Recommended Build / Objective Focus`
      : params.mode === 'live_assistant'
      ? `   - Immediate 10-Second Callout\n   - Priority Objective Timing\n   - Quick Positioning / Resource Tip`
      : params.mode === 'strategy_planner'
      ? `   - Matchup & Power-Spike Breakdown\n   - Early → Mid → Endgame Roadmap\n   - Counter-Play Checkpoints`
      : `   - Key Mistake / Opportunity Spotted\n   - Targeted Improvement Drill (Practice & Training)\n   - Self-Check Metric for Next Match`,
    ``,
    `VERIFIED TELEMETRY CONTEXT:`,
    telemetryContext,
  ].join('\n');

  const userQuestion =
    params.prompt.trim().slice(0, 2000) ||
    `Analyze my current ${entry.name} situation in ${modeDef.name} mode and give me a winning strategy.`;

  const attachments = hasScreenshot
    ? [
        {
          id: 'gp_screen_frame',
          name: 'gamepilot-capture.jpg',
          mimeType: params.screenshotMime || 'image/jpeg',
          size: params.screenshotBase64!.length,
          kind: 'image' as const,
          base64Data: params.screenshotBase64,
        },
      ]
    : [];

  let collected = '';
  let usedModel = '';

  const useOpenRouter = isOwnerOpenRouterConfigured();
  const useGemini = isOwnerGeminiConfigured();

  const runCollector = async (prov: typeof openRouterProvider | typeof geminiProvider, modelId: string) => {
    let text = '';
    await prov.streamChat(
      {
        model: modelId,
        mode: 'thinking',
        performanceMode: 'balanced',
        message: `${systemPrompt}\n\nPlayer Question: ${userQuestion}`,
        history: [],
        attachments,
        webSearchEnabled: false,
        personality: 'engineer',
        responseLength: 'concise',
        responseStyle: 'step-by-step',
        customInstructions: '',
        memories: [],
        isFounder: true,
        credentialMode: 'owner',
      },
      {
        onDelta: (delta) => {
          text += delta;
        },
        onDone: () => {},
        onError: () => {},
      }
    );
    return text.trim();
  };

  try {
    if (hasScreenshot && useGemini) {
      usedModel = 'gemini-3-flash-preview';
      collected = await runCollector(geminiProvider, usedModel);
    } else if (useOpenRouter) {
      usedModel = params.isFounder ? 'apexnova/max-2' : 'openrouter/auto';
      collected = await runCollector(openRouterProvider, usedModel);
    }
    if (!collected && useGemini) {
      usedModel = 'gemini-3-flash-preview';
      collected = await runCollector(geminiProvider, usedModel);
    }
  } catch {
    // fall through to deterministic telemetry-grounded guidance
  }

  if (!collected) {
    usedModel = 'gamepilot-deterministic-tactician';
    const bullets = telemetry?.summaryLines?.length
      ? telemetry.summaryLines.map((l) => `- ${l}`).join('\n')
      : `- Active game: **${entry.name}** (${modeDef.name})`;
    collected = [
      `### ${entry.name} · ${modeDef.name}`,
      `**Observed State**\n${bullets}`,
      `**Tactical Priority**\n- Prioritize high-probability objective control and avoid unverified blind engagements.\n- ${
        telemetry?.chessEval?.lichessBestMove
          ? `Lichess Cloud top continuation: \`${telemetry.chessEval.lichessBestMove}\`.`
          : 'Submit fresh FEN/telemetry or capture a screen frame for deeper tactical coaching.'
      }`,
    ].join('\n\n');
  }

  session.recentAdvice = [
    {
      id: `adv_${Date.now()}`,
      mode: params.mode,
      gameId: params.gameId,
      prompt: userQuestion.slice(0, 260),
      response: collected,
      modelUsed: usedModel,
      createdAt: Date.now(),
    },
    ...session.recentAdvice,
  ].slice(0, 20);
  storeCache!.sessions[params.uid] = session;
  persistStore();

  return {
    advice: collected,
    modelUsed: usedModel,
    fairPlayChecked: true,
    telemetryUsed: telemetry,
  };
}
