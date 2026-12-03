import type { SourceCitation, UploadedDocRecord } from '../types/apex';

export interface RagChunkMatch {
  docId: string;
  docName: string;
  chunkIndex: number;
  snippet: string;
  score: number;
}

const STOP_WORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'and', 'a', 'an', 'of', 'to', 'in', 'for', 'with',
  'by', 'from', 'as', 'that', 'this', 'it', 'be', 'are', 'was', 'were', 'or', 'can',
  'how', 'what', 'why', 'when', 'where', 'my', 'me', 'you', 'your', 'about', 'please',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

function buildBigrams(tokens: string[]): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i < tokens.length - 1; i++) {
    out.add(`${tokens[i]}_${tokens[i + 1]}`);
  }
  return out;
}

function chunkText(text: string, chunkSize = 720, overlap = 120): string[] {
  const cleaned = text.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];
  if (cleaned.length <= chunkSize) return [cleaned];

  const chunks: string[] = [];
  let offset = 0;
  while (offset < cleaned.length && chunks.length < 32) {
    let end = Math.min(cleaned.length, offset + chunkSize);
    if (end < cleaned.length) {
      const breakIdx = cleaned.lastIndexOf('\n', end);
      const sentenceIdx = cleaned.lastIndexOf('. ', end);
      const bestBreak = Math.max(breakIdx, sentenceIdx);
      if (bestBreak > offset + chunkSize * 0.5) {
        end = bestBreak + 1;
      }
    }
    const piece = cleaned.slice(offset, end).trim();
    if (piece) chunks.push(piece);
    if (end >= cleaned.length) break;
    offset = Math.max(offset + 1, end - overlap);
  }
  return chunks;
}

/**
 * Hybrid Retrieval-Augmented Generation (BM25 sparse keyword weighting + bigram semantic phrase match)
 * over the user's authorized uploaded documents / active project files.
 */
export function retrieveHybridRagContext(
  query: string,
  docs: UploadedDocRecord[],
  maxChunks = 4
): {
  matches: RagChunkMatch[];
  contextPrompt: string;
  citations: SourceCitation[];
} {
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0 || docs.length === 0) {
    return { matches: [], contextPrompt: '', citations: [] };
  }

  const querySet = new Set(queryTokens);
  const queryBigrams = buildBigrams(queryTokens);

  // Build corpus of chunks
  const corpus: Array<{
    docId: string;
    docName: string;
    chunkIndex: number;
    text: string;
    tokens: string[];
  }> = [];

  for (const doc of docs) {
    const body = `${doc.name}\n${doc.summary || ''}\n${doc.extractedText || ''}`.trim();
    const parts = chunkText(body);
    parts.forEach((part, idx) => {
      corpus.push({
        docId: doc.id,
        docName: doc.name,
        chunkIndex: idx + 1,
        text: part,
        tokens: tokenize(part),
      });
    });
  }

  if (corpus.length === 0) {
    return { matches: [], contextPrompt: '', citations: [] };
  }

  const avgDocLen =
    corpus.reduce((sum, c) => sum + c.tokens.length, 0) / Math.max(1, corpus.length);

  // Document frequency for BM25 IDF
  const df = new Map<string, number>();
  for (const term of querySet) {
    let count = 0;
    for (const c of corpus) {
      if (c.tokens.includes(term)) count += 1;
    }
    df.set(term, count);
  }

  const k1 = 1.4;
  const b = 0.72;
  const N = corpus.length;

  const scored: RagChunkMatch[] = [];
  for (const c of corpus) {
    if (c.tokens.length === 0) continue;
    const tf = new Map<string, number>();
    for (const t of c.tokens) {
      tf.set(t, (tf.get(t) ?? 0) + 1);
    }

    let bm25 = 0;
    for (const term of querySet) {
      const f = tf.get(term) ?? 0;
      if (f === 0) continue;
      const nq = df.get(term) ?? 0;
      const idf = Math.log(1 + (N - nq + 0.5) / (nq + 0.5));
      bm25 += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + b * (c.tokens.length / avgDocLen))));
    }

    // Semantic bigram + filename boost
    const chunkBigrams = buildBigrams(c.tokens);
    let bigramHits = 0;
    for (const bg of queryBigrams) {
      if (chunkBigrams.has(bg)) bigramHits += 1;
    }
    const nameLower = c.docName.toLowerCase();
    const nameBoost = queryTokens.some((t) => nameLower.includes(t)) ? 1.25 : 0;

    const totalScore = bm25 + bigramHits * 1.6 + nameBoost;
    if (totalScore > 0.45) {
      scored.push({
        docId: c.docId,
        docName: c.docName,
        chunkIndex: c.chunkIndex,
        snippet: c.text.slice(0, 640),
        score: Number(totalScore.toFixed(2)),
      });
    }
  }

  const top = scored.sort((a, b) => b.score - a.score).slice(0, maxChunks);
  if (top.length === 0) {
    return { matches: [], contextPrompt: '', citations: [] };
  }

  const contextPrompt =
    `\n\n[HYBRID RAG RETRIEVED KNOWLEDGE — CITE INLINE AS [Doc: filename #chunk]]\n` +
    top
      .map(
        (m, i) =>
          `(${i + 1}) [Doc: ${m.docName} #${m.chunkIndex}] (relevance ${m.score}):\n${m.snippet}`
      )
      .join('\n\n');

  const citations: SourceCitation[] = top.map((m) => ({
    title: `${m.docName} · Section #${m.chunkIndex}`,
    uri: '#apexnova-files',
    domain: `Uploaded Knowledge · Match ${m.score}`,
  }));

  return { matches: top, contextPrompt, citations };
}
