import { describe, expect, it } from 'vitest';
import { LexicalSearchEngine, computePairSimilarity, normalizeText } from '../engine';
import { SYNTHETIC_SAMPLE_TAXONOMY } from '../data/sampleTaxonomy';
import { TaxonomyDataset, UserAlias } from '../types/taxonomy';

describe('LexicalSearchEngine core behavior', () => {
  const engine = new LexicalSearchEngine();
  engine.index(SYNTHETIC_SAMPLE_TAXONOMY, []);

  it('matches exact and accent-insensitive queries with high bounded scores', () => {
    const exact = engine.search({ query: 'Cà phê sữa đá', threshold: 20, topK: 5 });
    expect(exact.results.length).toBeGreaterThan(0);
    expect(exact.results[0].label.label_id).toBe('DEMO_BEV_COFFEE');
    expect(exact.results[0].similarityScore).toBe(100);
    expect(exact.results[0].bestProductMatch.text).toBe('Cà phê sữa đá');

    const noDiac = engine.search({ query: 'ca phe sua da', threshold: 20, topK: 5 });
    expect(noDiac.results[0].label.label_id).toBe('DEMO_BEV_COFFEE');
    expect(noDiac.results[0].similarityScore).toBeGreaterThanOrEqual(90);
    expect(noDiac.results[0].similarityScore).toBeLessThanOrEqual(100);
  });

  it('handles fuzzy typos, OCR errors, and missing spaces via edit distance & char n-grams', () => {
    const missingSpace = engine.search({ query: 'trasua tran chau', threshold: 25, topK: 5 });
    expect(missingSpace.results[0].label.label_id).toBe('DEMO_BEV_MILK_TEA');

    const typoOcr = engine.search({ query: 'Nu0c tay trang micelar 400ml', threshold: 25, topK: 5 });
    expect(typoOcr.results[0].label.label_id).toBe('DEMO_PC_MAKEUP_REMOVER');
    expect(typoOcr.results[0].similarityScore).toBeGreaterThanOrEqual(70);
  });

  it('enforces strict [0, 100] score bounds across diverse and edge inputs', () => {
    const weirdInputs = [
      '',
      ' ',
      'a',
      '!!!@@@###',
      'cà phê sữa đá cà phê sữa đá cà phê sữa đá 999999ml',
      '0000000000',
      'Cà Phê Đen Đá',
      'xyzabc1234567890',
    ];
    for (const q of weirdInputs) {
      const resp = engine.search({ query: q, threshold: 0, topK: 10 });
      for (const r of resp.results) {
        expect(r.similarityScore).toBeGreaterThanOrEqual(0);
        expect(r.similarityScore).toBeLessThanOrEqual(100);
        for (const pm of r.productMatches) {
          expect(pm.similarityScore).toBeGreaterThanOrEqual(0);
          expect(pm.similarityScore).toBeLessThanOrEqual(100);
        }
      }
    }
    const sim = computePairSimilarity(normalizeText('a'), normalizeText('a'));
    expect(sim.score).toBe(100);
  });

  it('flags ties / close competitors and short ambiguous inputs for verification', () => {
    const shortRes = engine.search({ query: 'sữa', threshold: 10, topK: 8 });
    expect(shortRes.globalWarnings.some((w) => w.includes('ngắn') || w.includes('thiếu ngữ cảnh'))).toBe(true);
    // Section note guards "sữa" standing alone -> should emit single_word_guard conflict cue
    const hasSingleWordGuard = shortRes.results.some((r) =>
      r.ruleCues.some((c) => c.type === 'single_word_guard'),
    );
    expect(hasSingleWordGuard).toBe(true);
    for (const r of shortRes.results) {
      expect(r.needsVerification).toBe(true);
    }
  });

  it('detects rule exclusion/redirect conflicts without mutating similarity score', () => {
    // Query "Dầu ăn thực vật" matches DEMO_FOOD_CONDIMENTS strongly, while DEMO_PC_HAIR_CARE rule says '"Dầu ăn" -> DEMO_FOOD_CONDIMENTS'
    const res = engine.search({ query: 'Dầu ăn thực vật', threshold: 15, topK: 10 });
    expect(res.results[0].label.label_id).toBe('DEMO_FOOD_CONDIMENTS');

    const hairCare = res.results.find((r) => r.label.label_id === 'DEMO_PC_HAIR_CARE');
    if (hairCare) {
      expect(hairCare.ruleCues.some((c) => c.severity === 'conflict')).toBe(true);
      expect(hairCare.needsVerification).toBe(true);
    }

    // Query "Nước tẩy trang" should flag conflict on DEMO_BEV_BOTTLED_WATER if it appears
    const res2 = engine.search({ query: 'Nước tẩy trang', threshold: 10, topK: 10 });
    expect(res2.results[0].label.label_id).toBe('DEMO_PC_MAKEUP_REMOVER');
    const water = res2.results.find((r) => r.label.label_id === 'DEMO_BEV_BOTTLED_WATER');
    if (water) {
      expect(water.ruleCues.some((c) => c.type === 'redirect' && c.relatedLabelId === 'DEMO_PC_MAKEUP_REMOVER')).toBe(
        true,
      );
    }
  });

  it('supports optional brand/store context without changing name similarity score', () => {
    const withoutCtx = engine.search({ query: 'Latte nóng', threshold: 20, topK: 5 });
    const withCtx = engine.search({
      query: 'Latte nóng',
      store: 'Demo Coffee House',
      threshold: 20,
      topK: 5,
    });
    expect(withCtx.results[0].similarityScore).toBe(withoutCtx.results[0].similarityScore);
    expect(withCtx.results[0].ruleCues.some((c) => c.type === 'brand_match')).toBe(true);
  });

  it('handles missing canonical_name, missing extraction_rule, and empty products safely', () => {
    const customDataset: TaxonomyDataset = {
      schema_version: '1.0.0',
      source_metadata: {
        source_file: 'missing_fields.json',
        source_sha256: 'test',
        extracted_at: '2026-01-01T00:00:00Z',
        total_pages: 1,
        parser_version: '1.0.0',
      },
      section_notes: [],
      labels: [
        {
          label_id: 'TEST_NO_RULE',
          stt_raw: '',
          macro_category: 'Test',
          macro_category_raw: 'Test',
          canonical_name: '',
          representative_products: ['Bánh kem tươi'],
          representative_products_raw: 'Bánh kem tươi',
          extraction_rule: '',
          source_pages: [1],
        },
        {
          label_id: 'TEST_EMPTY_PRODS',
          stt_raw: '2',
          macro_category: 'Test',
          macro_category_raw: 'Test',
          canonical_name: 'Nhóm trống',
          representative_products: [],
          representative_products_raw: '',
          extraction_rule: 'Rule only',
          source_pages: [1],
        },
      ],
    };

    const e = new LexicalSearchEngine();
    e.index(customDataset, []);
    const res = e.search({ query: 'Bánh kem tươi', threshold: 20, topK: 5 });
    expect(res.results[0].label.label_id).toBe('TEST_NO_RULE');
    expect(res.results[0].needsVerification).toBe(true);
    expect(res.results[0].ruleCues.some((c) => c.type === 'missing_rule')).toBe(true);
  });

  it('indexes user aliases separately without mutating original taxonomy', () => {
    const originalCount = SYNTHETIC_SAMPLE_TAXONOMY.labels[0].representative_products.length;
    const aliases: UserAlias[] = [
      {
        id: 'al-1',
        label_id: 'DEMO_BEV_COFFEE',
        phrase: 'Cold brew cam sả đặc biệt',
        created_at: '2026-01-01T00:00:00Z',
        origin: 'user_alias',
      },
    ];
    const e = new LexicalSearchEngine();
    e.index(SYNTHETIC_SAMPLE_TAXONOMY, aliases);
    const res = e.search({ query: 'Cold brew cam sả đặc biệt', threshold: 30, topK: 5 });
    expect(res.results[0].label.label_id).toBe('DEMO_BEV_COFFEE');
    expect(res.results[0].bestProductMatch.source).toBe('user_alias');
    // Original taxonomy untouched!
    expect(SYNTHETIC_SAMPLE_TAXONOMY.labels[0].representative_products.length).toBe(originalCount);
  });
});
