export interface SourceMetadata {
  source_file: string;
  source_sha256: string;
  extracted_at: string;
  total_pages: number;
  parser_version: string;
  is_synthetic_sample?: boolean;
  notes?: string;
}

export interface SectionNote {
  roman: string;
  title: string;
  macro_category: string;
  note: string;
  source_page: number;
}

export interface TaxonomyLabel {
  label_id: string;
  stt_raw: string;
  macro_category: string;
  macro_category_raw: string;
  canonical_name: string;
  representative_products: string[];
  representative_products_raw: string;
  extraction_rule: string;
  source_pages: number[];
  section_roman?: string;
  parse_warnings?: string[];
}

export interface TaxonomyDataset {
  schema_version: string;
  source_metadata: SourceMetadata;
  section_notes: SectionNote[];
  labels: TaxonomyLabel[];
}

export interface UserAlias {
  id: string;
  label_id: string;
  phrase: string;
  note?: string;
  created_at: string;
  origin: 'user_alias';
}

export type ReviewStatus = 'unreviewed' | 'reviewed';

export interface LabelingCase {
  id: string;
  original_product_name: string;
  brand_context: string;
  store_context: string;
  selected_label_id: string | null;
  selected_canonical_name: string;
  selected_macro_category: string;
  is_undetermined: boolean;
  top_similarity_score: number | null;
  top_matched_product: string;
  selection_reason: string;
  current_extraction_rule: string;
  proposed_rule_or_brand_note: string;
  date: string;
  review_status: ReviewStatus;
  created_at: string;
  updated_at: string;
}

export interface SearchQuery {
  query: string;
  brand?: string;
  store?: string;
  macroCategory?: string;
  threshold: number;
  topK: number;
}

export interface SimilarityBreakdown {
  exactPhrase: number;
  tokenOverlap: number;
  fuzzyToken: number;
  charNgram: number;
  editSimilarity: number;
}

export interface ProductMatchEvidence {
  text: string;
  source: 'taxonomy_original' | 'user_alias' | 'canonical_name';
  similarityScore: number;
  breakdown: SimilarityBreakdown;
  matchedTokens: string[];
  reasons: string[];
}

export type RuleCueType =
  | 'priority'
  | 'exclusion'
  | 'redirect'
  | 'context_required'
  | 'brand_match'
  | 'single_word_guard'
  | 'missing_rule';

export interface RuleCue {
  type: RuleCueType;
  severity: 'info' | 'warning' | 'conflict';
  message: string;
  relatedLabelId?: string;
  sourceSnippet: string;
}

export interface LabelSearchResult {
  label: TaxonomyLabel;
  /** Pure name similarity score (0-100), strictly separated from rule priority/exclusions. NOT a probability. */
  similarityScore: number;
  bestProductMatch: ProductMatchEvidence;
  productMatches: ProductMatchEvidence[];
  reasons: string[];
  ruleCues: RuleCue[];
  priorityRank?: number;
  needsVerification: boolean;
  verificationReasons: string[];
}

export interface SearchResponse {
  rawQuery: string;
  normalizedQuery: string;
  normalizedNoDiacritics: string;
  appliedNormalizations: string[];
  results: LabelSearchResult[];
  globalWarnings: string[];
  elapsedMs: number;
  engineId: string;
}

/**
 * Extension point for future local Vietnamese embedding / semantic reranking
 * (e.g., ONNX Runtime Web / Transformers.js local model) without changing UI contracts.
 */
export interface SemanticScorer {
  readonly modelId: string;
  isReady(): boolean;
  score(normalizedQuery: string, candidates: string[]): Promise<number[]>;
}

export interface SearchEngine {
  readonly id: string;
  readonly displayName: string;
  index(taxonomy: TaxonomyDataset, aliases: UserAlias[]): void;
  search(query: SearchQuery): SearchResponse;
  attachSemanticScorer?(scorer: SemanticScorer | null): void;
}

export interface BackupPayload {
  backup_version: string;
  exported_at: string;
  taxonomy: TaxonomyDataset | null;
  aliases: UserAlias[];
  cases: LabelingCase[];
}
