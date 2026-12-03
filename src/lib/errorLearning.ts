export type FailureLessonCategory = 'game' | 'code' | 'research' | 'video' | 'accuracy';

export interface FailureLesson {
  id: string;
  category: FailureLessonCategory;
  symptom: string;
  avoidanceRule: string;
  createdAt: number;
}

const STORAGE_KEY_PREFIX = 'apexnova_error_lessons_v1_';
const MAX_LESSONS = 14;

function getKey(scopeKey: string): string {
  return `${STORAGE_KEY_PREFIX}${scopeKey || 'guest'}`;
}

export function getActiveFailureLessons(scopeKey = 'guest'): FailureLesson[] {
  try {
    const raw = window.localStorage.getItem(getKey(scopeKey));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is FailureLesson =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.symptom === 'string' &&
          typeof item.avoidanceRule === 'string'
      )
      .slice(0, MAX_LESSONS);
  } catch {
    return [];
  }
}

export function recordFailureLesson(
  scopeKey: string,
  lesson: Omit<FailureLesson, 'id' | 'createdAt'>
): FailureLesson[] {
  const existing = getActiveFailureLessons(scopeKey);
  const cleanRule = lesson.avoidanceRule.trim().slice(0, 220);
  const cleanSymptom = lesson.symptom.trim().slice(0, 180);
  if (!cleanRule) return existing;

  // Deduplicate similar avoidance rules
  const deduped = existing.filter(
    (item) => item.avoidanceRule.toLowerCase() !== cleanRule.toLowerCase()
  );

  const next: FailureLesson[] = [
    {
      id: `lesson-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      category: lesson.category,
      symptom: cleanSymptom,
      avoidanceRule: cleanRule,
      createdAt: Date.now(),
    },
    ...deduped,
  ].slice(0, MAX_LESSONS);

  try {
    window.localStorage.setItem(getKey(scopeKey), JSON.stringify(next));
  } catch {
    // Ignore storage quota errors cleanly
  }
  return next;
}

export function getPromptAvoidanceRules(
  scopeKey: string,
  categories?: FailureLessonCategory[]
): string[] {
  const lessons = getActiveFailureLessons(scopeKey);
  const filtered = categories?.length
    ? lessons.filter((l) => categories.includes(l.category))
    : lessons;
  return filtered.slice(0, 6).map((l) => `[${l.category.toUpperCase()}] ${l.avoidanceRule}`);
}

export function clearFailureLessons(scopeKey = 'guest'): void {
  try {
    window.localStorage.removeItem(getKey(scopeKey));
  } catch {
    // ignore
  }
}
