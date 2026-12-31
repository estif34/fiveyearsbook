import type { JournalEntry } from './types';

export interface FuzzySearchResult {
  entry: JournalEntry;
  score: number;
  /** Actual words found in the entry that matched (used for highlighting). */
  matchedTerms: string[];
}

/**
 * Bounded Damerau-Levenshtein (optimal string alignment) distance with early exit.
 * Handles insertions, deletions, substitutions AND adjacent transpositions
 * (so "freind" -> "friend" and "teh" -> "the" are both distance 1).
 */
export function editDistanceBounded(a: string, b: string, maxDist: number): number {
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  if (a === b) return 0;

  const lenA = a.length;
  const lenB = b.length;
  if (lenA === 0) return lenB <= maxDist ? lenB : maxDist + 1;
  if (lenB === 0) return lenA <= maxDist ? lenA : maxDist + 1;

  // Full-width 3-row DP (exact Damerau-Levenshtein for short words) with exact rowMin early exit.
  // prevPrev holds row i-2 (initialized to row 0 = [0,1,2,...]).
  let prevPrev = new Array<number>(lenB + 1);
  for (let j = 0; j <= lenB; j++) prevPrev[j] = j;
  let prev = new Array<number>(lenB + 1);
  for (let j = 0; j <= lenB; j++) prev[j] = j;

  for (let i = 1; i <= lenA; i++) {
    const curr = new Array<number>(lenB + 1);
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= lenB; j++) {
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      let val = Math.min(
        prev[j] + 1, // deletion
        curr[j - 1] + 1, // insertion
        prev[j - 1] + cost, // substitution
      );
      if (
        i > 1 &&
        j > 1 &&
        a.charCodeAt(i - 1) === b.charCodeAt(j - 2) &&
        a.charCodeAt(i - 2) === b.charCodeAt(j - 1)
      ) {
        val = Math.min(val, prevPrev[j - 2] + 1); // transposition (uses row i - 2)
      }
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }

    if (rowMin > maxDist) return maxDist + 1;

    prevPrev = prev;
    prev = curr;
  }

  const result = prev[lenB];
  return result <= maxDist ? result : maxDist + 1;
}

export function maxTypoDistance(queryWord: string): number {
  const len = queryWord.length;
  if (len <= 2) return 0;
  if (len <= 5) return 1;
  return 2;
}

const tokenize = (text: string): string[] =>
  text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];

// Cache tokenized words per entry object reference (safe — new arrays created on DB updates).
const tokenCache = new WeakMap<JournalEntry, string[]>();

function getEntryWords(entry: JournalEntry): string[] {
  const cached = tokenCache.get(entry);
  if (cached) return cached;
  const text = `${entry.content} ${entry.promptText || ''} ${entry.tags.join(' ')}`;
  const unique = Array.from(new Set(tokenize(text).filter((w) => w.length >= 2))).slice(0, 600);
  tokenCache.set(entry, unique);
  return unique;
}

/**
 * Typo-tolerant fuzzy search across journal entries.
 * - Multiple query words use AND semantics (all must match somewhere in the entry).
 * - Ranks exact phrase > exact words > prefix matches > 1-edit typos > 2-edit typos.
 * - Returns matchedTerms (real words in the entry) so UI can highlight what matched.
 */
export function fuzzySearchEntries(entries: JournalEntry[], query: string): FuzzySearchResult[] {
  const cleanQuery = query.trim().toLowerCase();
  if (!cleanQuery) {
    return entries
      .filter((e) => e.content.trim())
      .map((entry) => ({ entry, score: 0, matchedTerms: [] }));
  }

  const queryTokens = tokenize(cleanQuery);
  const tokens = queryTokens.length ? queryTokens : [cleanQuery];
  const results: FuzzySearchResult[] = [];

  for (const entry of entries) {
    if (!entry.content.trim()) continue;
    const words = getEntryWords(entry);
    const lowerContent = entry.content.toLowerCase();
    let totalScore = 0;
    const matchedTerms: string[] = [];
    let allMatched = true;

    for (const q of tokens) {
      if (q.length < 2) {
        // Single-character tokens match exact word only
        const hit = words.find((w) => w === q);
        if (hit) {
          totalScore += 50;
          matchedTerms.push(hit);
        } else {
          allMatched = false;
          break;
        }
        continue;
      }

      // 1. Exact word
      let bestWord = '';
      let bestScore = 0;

      const exact = words.includes(q);
      if (exact) {
        bestWord = q;
        bestScore = 100;
      } else {
        // 2. Prefix match ("journ" -> "journal")
        let prefixWord = '';
        for (const w of words) {
          if (w.startsWith(q)) {
            if (!prefixWord || w.length < prefixWord.length) prefixWord = w;
          }
        }
        if (prefixWord) {
          bestWord = prefixWord;
          bestScore = 70 - Math.min(10, prefixWord.length - q.length);
        } else {
          // 3. Fuzzy typo match (bounded edit distance)
          const maxD = maxTypoDistance(q);
          if (maxD > 0) {
            let bestDist = maxD + 1;
            for (const w of words) {
              if (Math.abs(w.length - q.length) > maxD) continue;
              // Bound by bestDist (equal allowed) so ties by word length can still update bestWord.
              const d = editDistanceBounded(q, w, bestDist <= maxD ? bestDist : maxD);
              if (d <= maxD && (d < bestDist || (d === bestDist && w.length < bestWord.length))) {
                bestDist = d;
                bestWord = w;
              }
            }
            if (bestWord && bestDist <= maxD) {
              bestScore = bestDist === 1 ? 50 : 30;
            }
          }
        }
      }

      if (bestScore === 0) {
        allMatched = false;
        break;
      }
      totalScore += bestScore;
      if (!matchedTerms.includes(bestWord)) matchedTerms.push(bestWord);
    }

    if (!allMatched) continue;

    // Exact phrase substring bonus so full-phrase matches always rise to the top.
    if (lowerContent.includes(cleanQuery)) totalScore += 250;
    // Slight preference for concise entries (exact phrase prominence).
    results.push({ entry, score: totalScore, matchedTerms });
  }

  return results.sort((a, b) => b.score - a.score || (a.entry.date < b.entry.date ? 1 : -1));
}
