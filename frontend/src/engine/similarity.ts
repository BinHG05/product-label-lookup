import { NormalizedText, normalizeText } from './normalize';
import { SimilarityBreakdown } from '../types/taxonomy';

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  let prev = new Array<number>(b.length + 1);
  let curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  return prev[b.length];
}

export function editSimilarityScore(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 100;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 0;
  const dist = levenshteinDistance(a, b);
  return Math.max(0, Math.min(100, ((maxLen - dist) / maxLen) * 100));
}

export function charNgrams(str: string, n = 3): Set<string> {
  const compact = str.replace(/\s+/g, ' ').trim();
  const grams = new Set<string>();
  if (!compact) return grams;
  const effectiveN = compact.length < n ? Math.max(1, compact.length) : n;
  const padded = effectiveN >= 3 ? ` ${compact} ` : compact;
  for (let i = 0; i <= padded.length - effectiveN; i++) {
    grams.add(padded.slice(i, i + effectiveN));
  }
  return grams;
}

export function charNgramDiceScore(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 100;
  const n = Math.min(a.length, b.length) < 3 ? 2 : 3;
  const gramsA = charNgrams(a, n);
  const gramsB = charNgrams(b, n);
  if (gramsA.size === 0 || gramsB.size === 0) return 0;

  let intersection = 0;
  for (const g of gramsA) {
    if (gramsB.has(g)) intersection++;
  }
  const dice = (2 * intersection) / (gramsA.size + gramsB.size);
  return Math.max(0, Math.min(100, dice * 100));
}

function hasWholePhrase(haystack: string, needle: string): boolean {
  if (!haystack || !needle) return false;
  if (haystack === needle) return true;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\s)${escaped}(?:\\s|$)`).test(haystack);
}

export interface PairSimilarityResult {
  score: number;
  breakdown: SimilarityBreakdown;
  matchedTokens: string[];
  reasons: string[];
}

export function computePairSimilarity(
  queryNorm: NormalizedText,
  candNorm: NormalizedText,
): PairSimilarityResult {
  const qCoreStr = queryNorm.coreTokens.join(' ');
  const cCoreStr = candNorm.coreTokens.join(' ');
  const qPlainStr = queryNorm.coreTokensNoDiacritics.join(' ');
  const cPlainStr = candNorm.coreTokensNoDiacritics.join(' ');

  if (!qPlainStr || !cPlainStr) {
    return {
      score: 0,
      breakdown: {
        exactPhrase: 0,
        tokenOverlap: 0,
        fuzzyToken: 0,
        charNgram: 0,
        editSimilarity: 0,
      },
      matchedTokens: [],
      reasons: [],
    };
  }

  const reasons: string[] = [];

  // 1. Exact phrase / whole-phrase containment
  let exactPhrase = 0;
  let isFullExact = false;
  let isPlainExact = false;
  let wholePhraseContained = false;
  let containedTokenCount = 0;

  if (queryNorm.cleaned === candNorm.cleaned) {
    exactPhrase = 100;
    isFullExact = true;
    reasons.push('Khớp chính xác hoàn toàn tên sản phẩm');
  } else if (qCoreStr === cCoreStr) {
    exactPhrase = 97;
    isFullExact = true;
    reasons.push('Khớp chính xác tên lõi (sau khi tách đơn vị/định lượng)');
  } else if (queryNorm.noDiacritics === candNorm.noDiacritics || qPlainStr === cPlainStr) {
    exactPhrase = 94;
    isPlainExact = true;
    reasons.push('Khớp chính xác toàn cụm (không phân biệt dấu tiếng Việt)');
  } else {
    const qInC = hasWholePhrase(cPlainStr, qPlainStr);
    const cInQ = hasWholePhrase(qPlainStr, cPlainStr);
    const qInCDiac = hasWholePhrase(cCoreStr, qCoreStr);
    const cInQDiac = hasWholePhrase(qCoreStr, cCoreStr);

    if (qInC || cInQ) {
      wholePhraseContained = true;
      const shorterTokens = Math.min(
        queryNorm.coreTokensNoDiacritics.length,
        candNorm.coreTokensNoDiacritics.length,
      );
      const longerTokens = Math.max(
        queryNorm.coreTokensNoDiacritics.length,
        candNorm.coreTokensNoDiacritics.length,
      );
      containedTokenCount = shorterTokens;
      const ratio = shorterTokens / Math.max(1, longerTokens);
      const diacBonus = qInCDiac || cInQDiac ? 5 : 0;
      // Multi-word whole-phrase match gets higher confidence than a single generic token
      const base = shorterTokens >= 2 ? 72 + ratio * 23 : 50 + ratio * 35;
      exactPhrase = Math.min(95, base + diacBonus);
      if (cInQ) {
        reasons.push(
          shorterTokens >= 2
            ? `Input chứa nguyên cụm tiêu biểu "${candNorm.original}"`
            : `Input chứa nguyên từ "${candNorm.original}"`,
        );
      } else {
        reasons.push(`Sản phẩm tiêu biểu chứa nguyên cụm tìm kiếm`);
      }
    }
  }

  // 2. Token overlap (exact + accent-insensitive, distinguishing diacritic accuracy)
  const qPlainTokens = queryNorm.coreTokensNoDiacritics;
  const cPlainTokens = candNorm.coreTokensNoDiacritics;
  const cDiacSet = new Set(candNorm.coreTokens);
  const cPlainSet = new Set(cPlainTokens);
  const qPlainSet = new Set(qPlainTokens);

  const matchedTokens: string[] = [];
  let diacriticMatches = 0;
  let plainMatches = 0;

  for (let i = 0; i < qPlainTokens.length; i++) {
    const pt = qPlainTokens[i];
    const dt = queryNorm.coreTokens[i];
    if (cDiacSet.has(dt)) {
      diacriticMatches++;
      plainMatches++;
      if (!matchedTokens.includes(dt)) matchedTokens.push(dt);
    } else if (cPlainSet.has(pt)) {
      plainMatches++;
      if (!matchedTokens.includes(dt)) matchedTokens.push(dt);
    }
  }

  let candCoveredByQuery = 0;
  for (const cpt of cPlainSet) {
    if (qPlainSet.has(cpt)) candCoveredByQuery++;
  }

  const uniqueQ = qPlainSet.size;
  const uniqueC = cPlainSet.size;
  const queryCoverage = uniqueQ > 0 ? matchedTokens.length / uniqueQ : 0;
  const candCoverage = uniqueC > 0 ? candCoveredByQuery / uniqueC : 0;
  const diceToken =
    uniqueQ + uniqueC > 0 ? (2 * Math.min(matchedTokens.length, candCoveredByQuery)) / (uniqueQ + uniqueC) : 0;
  const diacRatio = plainMatches > 0 ? diacriticMatches / plainMatches : 0;

  // Blend symmetric Dice with directional coverage (for noisy receipts with extra brand/flavor words)
  let tokenOverlap = (0.55 * diceToken + 0.25 * candCoverage + 0.20 * queryCoverage) * 100;
  // Reward matching exact Vietnamese diacritics (e.g. "son" vs "sơn", "cá" vs "ca")
  if (plainMatches > 0) {
    tokenOverlap = tokenOverlap * (0.90 + 0.10 * diacRatio);
  }
  tokenOverlap = Math.max(0, Math.min(100, tokenOverlap));

  if (matchedTokens.length > 0 && !isFullExact && !isPlainExact) {
    reasons.push(
      `Khớp ${matchedTokens.length}/${uniqueQ} từ khóa (${matchedTokens.slice(0, 4).join(', ')})`,
    );
  }

  // 3. Fuzzy token matching (handles typos, OCR errors like "b1oderma", "redbul")
  const bestTokenSim = (srcTokens: string[], dstTokens: string[]): number => {
    if (srcTokens.length === 0 || dstTokens.length === 0) return 0;
    let total = 0;
    for (const s of srcTokens) {
      let best = 0;
      for (const d of dstTokens) {
        if (s === d) {
          best = 100;
          break;
        }
        // Only count fuzzy token match if strings are reasonably close (avoid noisy matches on tiny words)
        const sim = editSimilarityScore(s, d);
        const minLen = Math.min(s.length, d.length);
        const threshold = minLen <= 2 ? 100 : minLen === 3 ? 66 : 62;
        if (sim >= threshold && sim > best) {
          best = sim;
        }
      }
      total += best;
    }
    return total / srcTokens.length;
  };

  const fuzzyQtoC = bestTokenSim(qPlainTokens, cPlainTokens);
  const fuzzyCtoQ = bestTokenSim(cPlainTokens, qPlainTokens);
  const fuzzyToken = Math.max(0, Math.min(100, 0.55 * fuzzyQtoC + 0.45 * fuzzyCtoQ));

  if (fuzzyToken >= 65 && matchedTokens.length < uniqueQ && !isFullExact && !isPlainExact) {
    reasons.push(`Khớp gần đúng theo từ / lỗi gõ OCR (${Math.round(fuzzyToken)}%)`);
  }

  // 4. Character n-gram similarity (resilient to missing spaces e.g. "trasua" vs "tra sua")
  const compactQ = qPlainStr.replace(/\s+/g, '');
  const compactC = cPlainStr.replace(/\s+/g, '');
  const ngramSpaced = charNgramDiceScore(qPlainStr, cPlainStr);
  const ngramCompact = charNgramDiceScore(compactQ, compactC);
  const charNgram = Math.max(ngramSpaced, ngramCompact * 0.98);

  if (charNgram >= 60 && tokenOverlap < 50 && !isFullExact && !isPlainExact) {
    reasons.push(`Tương đồng chuỗi ký tự n-gram (${Math.round(charNgram)}%)`);
  }

  // 5. Full string edit similarity (also check compact version for missing-space queries)
  const editSpaced = editSimilarityScore(qPlainStr, cPlainStr);
  const editCompact = editSimilarityScore(compactQ, compactC);
  const editSimilarity = Math.max(editSpaced, editCompact * 0.96);

  // Composite bounded score [0, 100]
  let composite: number;
  if (isFullExact) {
    composite = exactPhrase;
  } else if (isPlainExact) {
    // Small diacritic penalty when accents differ explicitly (e.g., "son" vs "sơn")
    const diacEdit = editSimilarityScore(qCoreStr, cCoreStr);
    composite = 90 + (diacEdit / 100) * 6;
  } else {
    composite =
      0.32 * exactPhrase +
      0.28 * tokenOverlap +
      0.17 * fuzzyToken +
      0.15 * charNgram +
      0.08 * editSimilarity;

    // Strong boost when query contains a full multi-word representative product cleanly as whole words
    if (wholePhraseContained && containedTokenCount >= 2) {
      const floor = Math.min(93, 76 + (candCoverage * 14));
      composite = Math.max(composite, floor);
    }

    // Also reward very high compact match (e.g., "trasua" vs "trà sữa", "phomai" vs "phô mai")
    if (compactQ === compactC && compactQ.length >= 4) {
      composite = Math.max(composite, 92);
      if (!reasons.some((r) => r.includes('viết liền'))) {
        reasons.push('Khớp toàn chuỗi khi bỏ khoảng trắng (viết liền)');
      }
    }
  }

  // Strictly bound [0, 100] and round to 1 decimal place
  const boundedScore = Math.round(Math.max(0, Math.min(100, composite)) * 10) / 10;

  // Ensure diacritic-exact single word beats diacritic-mismatched single word cleanly
  let finalScore = boundedScore;
  if (
    uniqueQ === 1 &&
    uniqueC === 1 &&
    qPlainStr === cPlainStr &&
    qCoreStr !== cCoreStr &&
    /[à-ỹđ]/.test(qCoreStr) &&
    /[à-ỹđ]/.test(cCoreStr)
  ) {
    // Both have Vietnamese diacritics and they disagree (e.g., "sơn" vs "son", "bò" vs "bơ")
    finalScore = Math.min(finalScore, 74);
    reasons.push('Lưu ý: Khác dấu tiếng Việt so với từ gốc');
  }

  if (reasons.length === 0 && finalScore > 0) {
    reasons.push(`Tương đồng tổng hợp ký tự & từ (${Math.round(finalScore)}/100)`);
  }

  return {
    score: Math.round(Math.max(0, Math.min(100, finalScore)) * 10) / 10,
    breakdown: {
      exactPhrase: Math.round(exactPhrase * 10) / 10,
      tokenOverlap: Math.round(tokenOverlap * 10) / 10,
      fuzzyToken: Math.round(fuzzyToken * 10) / 10,
      charNgram: Math.round(charNgram * 10) / 10,
      editSimilarity: Math.round(editSimilarity * 10) / 10,
    },
    matchedTokens,
    reasons,
  };
}

export function compareRawStrings(query: string, candidate: string): PairSimilarityResult {
  return computePairSimilarity(normalizeText(query), normalizeText(candidate));
}
