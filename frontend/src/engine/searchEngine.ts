import {
  LabelSearchResult,
  ProductMatchEvidence,
  SearchEngine,
  SearchQuery,
  SearchResponse,
  SectionNote,
  SemanticScorer,
  TaxonomyDataset,
  TaxonomyLabel,
  UserAlias,
} from '../types/taxonomy';
import { NormalizedText, normalizeText } from './normalize';
import { computePairSimilarity } from './similarity';
import { analyzeRuleCues } from './rules';

interface IndexedCandidate {
  text: string;
  source: 'taxonomy_original' | 'user_alias' | 'canonical_name';
  normalized: NormalizedText;
}

interface IndexedLabel {
  label: TaxonomyLabel;
  candidates: IndexedCandidate[];
  sectionNote?: SectionNote;
}

const CLOSE_COMPETITOR_GAP = 6.0;

/**
 * Pure client-side lexical + fuzzy + char-ngram search engine.
 * Designed with a clean SearchEngine contract + SemanticScorer hook so a future
 * local Vietnamese embedding model can be plugged in without refactoring UI code.
 */
export class LexicalSearchEngine implements SearchEngine {
  public readonly id = 'lexical-vi-v1';
  public readonly displayName = 'Lexical + Fuzzy + N-gram (Local Browser)';

  private indexedLabels: IndexedLabel[] = [];
  private semanticScorer: SemanticScorer | null = null;

  public attachSemanticScorer(scorer: SemanticScorer | null): void {
    this.semanticScorer = scorer;
  }

  public getSemanticScorer(): SemanticScorer | null {
    return this.semanticScorer;
  }

  public index(taxonomy: TaxonomyDataset, aliases: UserAlias[] = []): void {
    const aliasByLabel = new Map<string, UserAlias[]>();
    for (const a of aliases) {
      const list = aliasByLabel.get(a.label_id) ?? [];
      list.push(a);
      aliasByLabel.set(a.label_id, list);
    }

    const sectionByRoman = new Map<string, SectionNote>();
    const sectionByMacro = new Map<string, SectionNote>();
    for (const sec of taxonomy.section_notes || []) {
      if (sec.roman) sectionByRoman.set(`${sec.roman}|${sec.macro_category.toLowerCase()}`, sec);
      if (sec.macro_category) sectionByMacro.set(sec.macro_category.toLowerCase(), sec);
    }

    this.indexedLabels = (taxonomy.labels || []).map((label) => {
      const candidates: IndexedCandidate[] = [];
      const seenNorm = new Set<string>();

      const addCandidate = (
        text: string,
        source: 'taxonomy_original' | 'user_alias' | 'canonical_name',
      ) => {
        const trimmed = (text || '').trim();
        if (!trimmed) return;
        const norm = normalizeText(trimmed);
        if (!norm.noDiacritics) return;
        const dedupeKey = `${source}|${norm.cleaned}`;
        if (seenNorm.has(dedupeKey)) return;
        seenNorm.add(dedupeKey);
        candidates.push({ text: trimmed, source, normalized: norm });
      };

      // 1. Original representative products from taxonomy
      for (const prod of label.representative_products || []) {
        addCandidate(prod, 'taxonomy_original');
      }

      // 2. Canonical group name (as secondary reference)
      if (label.canonical_name) {
        addCandidate(label.canonical_name, 'canonical_name');
      }

      // 3. User-added aliases/verbatims (strictly tagged as 'user_alias')
      const userAliases = aliasByLabel.get(label.label_id) ?? [];
      for (const alias of userAliases) {
        addCandidate(alias.phrase, 'user_alias');
      }

      const sectionNote =
        (label.section_roman
          ? sectionByRoman.get(`${label.section_roman}|${label.macro_category.toLowerCase()}`)
          : undefined) ?? sectionByMacro.get(label.macro_category.toLowerCase());

      return { label, candidates, sectionNote };
    });
  }

  public search(params: SearchQuery): SearchResponse {
    const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const rawQuery = params.query ?? '';
    const queryNorm = normalizeText(rawQuery);
    const threshold = Math.max(0, Math.min(100, params.threshold ?? 25));
    const topK = Math.max(1, Math.min(20, params.topK ?? 8));
    const macroFilter = (params.macroCategory || 'ALL').trim();
    const brandCtx = (params.brand || '').trim();
    const storeCtx = (params.store || '').trim();

    const globalWarnings: string[] = [];

    if (!queryNorm.noDiacritics) {
      return {
        rawQuery,
        normalizedQuery: queryNorm.cleaned,
        normalizedNoDiacritics: queryNorm.noDiacritics,
        appliedNormalizations: queryNorm.appliedSteps,
        results: [],
        globalWarnings: ['Nhập tên sản phẩm cần tra cứu để tìm các mặt hàng tiêu biểu gần nhất.'],
        elapsedMs: 0,
        engineId: this.id,
      };
    }

    const isShortInput =
      queryNorm.coreTokensNoDiacritics.length <= 1 && queryNorm.noDiacritics.length <= 5;
    if (isShortInput && !brandCtx && !storeCtx) {
      globalWarnings.push(
        'Tên sản phẩm quá ngắn hoặc thiếu ngữ cảnh — kết quả có thể trùng nhiều ngành hàng, cần xác minh kỹ.',
      );
    }

    interface ScoredCandidateLabel {
      result: LabelSearchResult;
      supportCount: number;
      hasBrandMatch: boolean;
      hasConflict: boolean;
    }

    const scored: ScoredCandidateLabel[] = [];

    for (const entry of this.indexedLabels) {
      if (
        macroFilter !== 'ALL' &&
        entry.label.macro_category.toLowerCase() !== macroFilter.toLowerCase()
      ) {
        continue;
      }

      if (entry.candidates.length === 0) continue;

      const productMatches: ProductMatchEvidence[] = [];

      for (const cand of entry.candidates) {
        const sim = computePairSimilarity(queryNorm, cand.normalized);
        if (sim.score > 0) {
          productMatches.push({
            text: cand.text,
            source: cand.source,
            similarityScore: sim.score,
            breakdown: sim.breakdown,
            matchedTokens: sim.matchedTokens,
            reasons: sim.reasons,
          });
        }
      }

      if (productMatches.length === 0) continue;

      // Sort product-level evidence: highest similarity first; prefer original representative product over canonical on exact tie
      productMatches.sort((a, b) => {
        if (b.similarityScore !== a.similarityScore) {
          return b.similarityScore - a.similarityScore;
        }
        const sourceWeight = (s: ProductMatchEvidence['source']) =>
          s === 'taxonomy_original' ? 2 : s === 'user_alias' ? 1 : 0;
        return sourceWeight(b.source) - sourceWeight(a.source);
      });

      const bestMatch = productMatches[0];
      if (bestMatch.similarityScore < threshold) continue;

      const ruleAnalysis = analyzeRuleCues(
        entry.label,
        queryNorm,
        entry.sectionNote,
        brandCtx,
        storeCtx,
      );

      const reasons: string[] = [];
      const sourceTag =
        bestMatch.source === 'user_alias'
          ? 'alias người dùng bổ sung'
          : bestMatch.source === 'canonical_name'
            ? 'tên nhóm chuẩn'
            : 'sản phẩm tiêu biểu gốc';
      reasons.push(`Gần nhất với "${bestMatch.text}" (${sourceTag}, ${bestMatch.similarityScore}/100)`);
      for (const r of bestMatch.reasons) {
        if (!reasons.includes(r)) reasons.push(r);
      }

      const supportCount = productMatches.filter((m) => m.similarityScore >= 50).length;
      if (supportCount > 1) {
        reasons.push(`Có ${supportCount} mục tham chiếu cùng đạt điểm tương đồng ≥ 50`);
      }

      const verificationReasons: string[] = [];
      if (isShortInput && !brandCtx && !storeCtx) {
        verificationReasons.push('Input ngắn/thiếu ngữ cảnh');
      }
      if (bestMatch.similarityScore < 65) {
        verificationReasons.push('Điểm tương đồng tên ở mức trung bình/thấp (< 65)');
      }
      if (ruleAnalysis.hasConflict) {
        verificationReasons.push('Phát hiện cảnh báo loại trừ/chuyển hướng trong quy tắc');
      }
      if (ruleAnalysis.requiresContext) {
        verificationReasons.push('Quy tắc yêu cầu kiểm tra ngữ cảnh/công dụng');
      }
      if (!entry.label.extraction_rule.trim()) {
        verificationReasons.push('Nhãn chưa có quy tắc bóc tách trong file nguồn');
      }

      const hasBrandMatch = ruleAnalysis.cues.some((c) => c.type === 'brand_match');

      scored.push({
        result: {
          label: entry.label,
          // Pure name similarity score (0-100), strictly separate from rules
          similarityScore: bestMatch.similarityScore,
          bestProductMatch: bestMatch,
          productMatches: productMatches.slice(0, 6),
          reasons,
          ruleCues: ruleAnalysis.cues,
          priorityRank: ruleAnalysis.priorityRank,
          needsVerification: verificationReasons.length > 0,
          verificationReasons,
        },
        supportCount,
        hasBrandMatch,
        hasConflict: ruleAnalysis.hasConflict,
      });
    }

    // Sort labels strictly by pure name similarityScore descending; deterministic tie-breakers only when equal
    scored.sort((a, b) => {
      if (b.result.similarityScore !== a.result.similarityScore) {
        return b.result.similarityScore - a.result.similarityScore;
      }
      if (a.hasConflict !== b.hasConflict) {
        return a.hasConflict ? 1 : -1;
      }
      if (a.hasBrandMatch !== b.hasBrandMatch) {
        return b.hasBrandMatch ? 1 : -1;
      }
      if (b.supportCount !== a.supportCount) {
        return b.supportCount - a.supportCount;
      }
      return a.result.label.label_id.localeCompare(b.result.label.label_id);
    });

    const topResults = scored.slice(0, topK).map((s) => s.result);

    // Flag ties / close competitors among top results
    for (let i = 0; i < topResults.length; i++) {
      const curr = topResults[i];
      const neighbors: string[] = [];
      for (let j = 0; j < topResults.length; j++) {
        if (i === j) continue;
        if (Math.abs(curr.similarityScore - topResults[j].similarityScore) <= CLOSE_COMPETITOR_GAP) {
          neighbors.push(topResults[j].label.label_id);
        }
      }
      if (neighbors.length > 0 && i < 3) {
        curr.needsVerification = true;
        curr.verificationReasons.push(
          `Điểm rất sát nhãn cạnh tranh (${neighbors.slice(0, 2).join(', ')}) — nên so sánh song song`,
        );
      }
    }

    if (topResults.length === 0) {
      globalWarnings.push(
        `Không có nhãn nào đạt ngưỡng tương đồng ≥ ${threshold}. Hãy thử hạ ngưỡng, bỏ lọc ngành, kiểm tra chính tả, hoặc đánh dấu "Chưa xác định" và ghi chú quy tắc mới.`,
      );
    } else if (
      topResults.length >= 2 &&
      topResults[0].similarityScore - topResults[1].similarityScore <= CLOSE_COMPETITOR_GAP
    ) {
      globalWarnings.push(
        `Hai nhãn đứng đầu (${topResults[0].label.label_id} và ${topResults[1].label.label_id}) có độ tương đồng rất gần nhau (chênh lệch ≤ ${CLOSE_COMPETITOR_GAP} điểm). Nên mở chế độ So sánh và kiểm tra quy tắc bóc tách.`,
      );
    }

    const end = typeof performance !== 'undefined' ? performance.now() : Date.now();

    return {
      rawQuery,
      normalizedQuery: queryNorm.cleaned,
      normalizedNoDiacritics: queryNorm.noDiacritics,
      appliedNormalizations: queryNorm.appliedSteps,
      results: topResults,
      globalWarnings,
      elapsedMs: Math.round((end - start) * 100) / 100,
      engineId: this.id,
    };
  }
}
