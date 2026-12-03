import type { VoiceMood, VoiceName } from '../types/apex';

export interface VoiceArchiveTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface VoiceSessionArchiveItem {
  id: string;
  title: string;
  voiceName: VoiceName;
  mood: VoiceMood;
  turns: VoiceArchiveTurn[];
  turnCount: number;
  preview: string;
  createdAt: number;
  updatedAt: number;
}

const STORAGE_PREFIX = 'apexnova_voice_session_archive_v1_';
const MAX_SESSIONS = 30;

function keyFor(scopeKey: string): string {
  return `${STORAGE_PREFIX}${scopeKey || 'guest'}`;
}

function buildTitleFromTurns(turns: VoiceArchiveTurn[]): string {
  const firstUser = turns.find((t) => t.role === 'user' && t.content.trim());
  const raw = (firstUser?.content || turns[0]?.content || 'Spoken Conversation').replace(/\s+/g, ' ').trim();
  return raw.length > 68 ? `${raw.slice(0, 68).trim()}…` : raw;
}

function buildPreviewFromTurns(turns: VoiceArchiveTurn[]): string {
  const lastTurn = [...turns].reverse().find((t) => t.content.trim());
  const raw = (lastTurn?.content || '').replace(/\s+/g, ' ').trim();
  return raw.length > 150 ? `${raw.slice(0, 150).trim()}…` : raw;
}

export function loadVoiceSessions(scopeKey = 'guest'): VoiceSessionArchiveItem[] {
  try {
    const raw = window.localStorage.getItem(keyFor(scopeKey));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is VoiceSessionArchiveItem =>
          Boolean(
            item &&
              typeof item.id === 'string' &&
              typeof item.title === 'string' &&
              Array.isArray(item.turns) &&
              item.turns.length > 0
          )
      )
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_SESSIONS);
  } catch {
    return [];
  }
}

export function upsertVoiceSessionArchive(
  scopeKey: string,
  params: {
    sessionId: string;
    voiceName: VoiceName;
    mood: VoiceMood;
    turns: VoiceArchiveTurn[];
    title?: string;
  }
): VoiceSessionArchiveItem[] {
  const cleanTurns = params.turns
    .filter((t) => (t.role === 'user' || t.role === 'assistant') && typeof t.content === 'string' && t.content.trim().length > 0)
    .map((t) => ({ role: t.role, content: t.content.trim() }));

  if (cleanTurns.length === 0) return loadVoiceSessions(scopeKey);

  const existing = loadVoiceSessions(scopeKey);
  const prev = existing.find((s) => s.id === params.sessionId);
  const now = Date.now();

  const updatedItem: VoiceSessionArchiveItem = {
    id: params.sessionId,
    title: params.title?.trim() || prev?.title || buildTitleFromTurns(cleanTurns),
    voiceName: params.voiceName,
    mood: params.mood,
    turns: cleanTurns.slice(-80),
    turnCount: cleanTurns.length,
    preview: buildPreviewFromTurns(cleanTurns),
    createdAt: prev?.createdAt ?? now,
    updatedAt: now,
  };

  const next = [updatedItem, ...existing.filter((s) => s.id !== params.sessionId)].slice(0, MAX_SESSIONS);
  try {
    window.localStorage.setItem(keyFor(scopeKey), JSON.stringify(next));
  } catch {
    // ignore storage quota
  }
  return next;
}

export function renameVoiceSessionArchive(
  scopeKey: string,
  sessionId: string,
  nextTitle: string
): VoiceSessionArchiveItem[] {
  const clean = nextTitle.trim().slice(0, 90);
  const existing = loadVoiceSessions(scopeKey);
  if (!clean) return existing;
  const next = existing.map((s) => (s.id === sessionId ? { ...s, title: clean, updatedAt: Date.now() } : s));
  try {
    window.localStorage.setItem(keyFor(scopeKey), JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function deleteVoiceSessionArchive(scopeKey: string, sessionId: string): VoiceSessionArchiveItem[] {
  const next = loadVoiceSessions(scopeKey).filter((s) => s.id !== sessionId);
  try {
    window.localStorage.setItem(keyFor(scopeKey), JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function formatVoiceTranscriptText(session: VoiceSessionArchiveItem): string {
  const header = `APEXNOVA Voice Session: ${session.title}\nRecorded: ${new Date(session.createdAt).toLocaleString()} · Voice: ${session.voiceName} · Mood: ${session.mood}\n`;
  const body = session.turns
    .map((t) => `${t.role === 'user' ? 'You' : 'APEXNOVA AI'}: ${t.content}`)
    .join('\n\n');
  return `${header}\n${body}`;
}
