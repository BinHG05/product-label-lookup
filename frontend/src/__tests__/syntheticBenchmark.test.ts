import { describe, expect, it } from 'vitest';
import { LexicalSearchEngine } from '../engine';
import { SYNTHETIC_SAMPLE_TAXONOMY } from '../data/sampleTaxonomy';

interface BenchmarkCase {
  id: string;
  bucket: 'easy' | 'abbreviation' | 'no_diacritics' | 'ocr_typo' | 'keyword_collision' | 'out_of_taxonomy';
  query: string;
  expectedLabelId: string | null; // null = out-of-taxonomy (no matching label)
}

/**
 * INDEPENDENT SYNTHETIC BENCHMARK SET (30 cases).
 * NOTE: Measured purely against SYNTHETIC_SAMPLE_TAXONOMY.
 * Does NOT represent accuracy on real proprietary production invoices.
 */
const SYNTHETIC_BENCHMARK_CASES: BenchmarkCase[] = [
  // Easy cases (6)
  { id: 'S01', bucket: 'easy', query: 'Cà phê đen đá', expectedLabelId: 'DEMO_BEV_COFFEE' },
  { id: 'S02', bucket: 'easy', query: 'Trà sữa trân châu đường đen', expectedLabelId: 'DEMO_BEV_MILK_TEA' },
  { id: 'S03', bucket: 'easy', query: 'Nước khoáng thiên nhiên 500ml', expectedLabelId: 'DEMO_BEV_BOTTLED_WATER' },
  { id: 'S04', bucket: 'easy', query: 'Mì tôm chua cay gói 75g', expectedLabelId: 'DEMO_FOOD_NOODLES' },
  { id: 'S05', bucket: 'easy', query: 'Nước mắm cốt cá cơm 500ml', expectedLabelId: 'DEMO_FOOD_CONDIMENTS' },
  { id: 'S06', bucket: 'easy', query: 'Nước rửa chén hương chanh 750g', expectedLabelId: 'DEMO_HOME_DISHWASH' },

  // Abbreviations (5)
  { id: 'S07', bucket: 'abbreviation', query: 'CF sữa đá ly lớn', expectedLabelId: 'DEMO_BEV_COFFEE' },
  { id: 'S08', bucket: 'abbreviation', query: 'TS ô long size M', expectedLabelId: 'DEMO_BEV_MILK_TEA' },
  { id: 'S09', bucket: 'abbreviation', query: 'SRM tạo bọt 150ml', expectedLabelId: 'DEMO_PC_CLEANSER' },
  { id: 'S10', bucket: 'abbreviation', query: 'KCN SPF50 kiềm dầu', expectedLabelId: 'DEMO_PC_SUNSCREEN' },
  { id: 'S11', bucket: 'abbreviation', query: 'BM pate trứng', expectedLabelId: 'DEMO_FOOD_BAKERY' },

  // No diacritics (5)
  { id: 'S12', bucket: 'no_diacritics', query: 'nuoc tay trang diu nhe 400ml', expectedLabelId: 'DEMO_PC_MAKEUP_REMOVER' },
  { id: 'S13', bucket: 'no_diacritics', query: 'dau goi sach gau 650g', expectedLabelId: 'DEMO_PC_HAIR_CARE' },
  { id: 'S14', bucket: 'no_diacritics', query: 'nuoc giat cua truoc 3.6kg', expectedLabelId: 'DEMO_HOME_LAUNDRY' },
  { id: 'S15', bucket: 'no_diacritics', query: 'nuoc lau san huong sa chanh', expectedLabelId: 'DEMO_HOME_CLEANER' },
  { id: 'S16', bucket: 'no_diacritics', query: 'giay in a4 70gsm', expectedLabelId: 'DEMO_OFFICE_PAPER' },

  // OCR / Typos / Missing spaces (5)
  { id: 'S17', bucket: 'ocr_typo', query: 'Nu0c tay trang m1cellar', expectedLabelId: 'DEMO_PC_MAKEUP_REMOVER' },
  { id: 'S18', bucket: 'ocr_typo', query: 'trasua matcha da', expectedLabelId: 'DEMO_BEV_MILK_TEA' },
  { id: 'S19', bucket: 'ocr_typo', query: 'Banh quy b0 hop 200g', expectedLabelId: 'DEMO_FOOD_SNACKS' },
  { id: 'S20', bucket: 'ocr_typo', query: 'Kem ch0ng nang spf50', expectedLabelId: 'DEMO_PC_SUNSCREEN' },
  { id: 'S21', bucket: 'ocr_typo', query: 'Nu0c ngot vi c0la 330ml', expectedLabelId: 'DEMO_BEV_SODA' },

  // Keyword collisions across categories (5)
  { id: 'S22', bucket: 'keyword_collision', query: 'Dầu ăn thực vật 1L', expectedLabelId: 'DEMO_FOOD_CONDIMENTS' },
  { id: 'S23', bucket: 'keyword_collision', query: 'Dầu xả mượt tóc 400ml', expectedLabelId: 'DEMO_PC_HAIR_CARE' },
  { id: 'S24', bucket: 'keyword_collision', query: 'Nước xả vải hương hoa 2L', expectedLabelId: 'DEMO_HOME_LAUNDRY' },
  { id: 'S25', bucket: 'keyword_collision', query: 'Bánh mì thịt nguội', expectedLabelId: 'DEMO_FOOD_BAKERY' },
  { id: 'S26', bucket: 'keyword_collision', query: 'Bánh tráng trộn cay', expectedLabelId: 'DEMO_FOOD_SNACKS' },

  // Out-of-taxonomy (no suitable label in sample set) (4)
  { id: 'S27', bucket: 'out_of_taxonomy', query: 'Vé máy bay khứ hồi Hà Nội', expectedLabelId: null },
  { id: 'S28', bucket: 'out_of_taxonomy', query: 'Cát vệ sinh cho mèo hương táo', expectedLabelId: null },
  { id: 'S29', bucket: 'out_of_taxonomy', query: 'Nhẫn vàng 18K đính đá', expectedLabelId: null },
  { id: 'S30', bucket: 'out_of_taxonomy', query: 'Chuột không dây bluetooth văn phòng', expectedLabelId: null },
];

describe('Synthetic Benchmark — Recall@3, Recall@5, MRR (SYNTHETIC DATA ONLY)', () => {
  it('evaluates Recall@3, Recall@5, MRR on labeled synthetic queries and checks out-of-taxonomy caution', () => {
    const engine = new LexicalSearchEngine();
    engine.index(SYNTHETIC_SAMPLE_TAXONOMY, []);

    const labeled = SYNTHETIC_BENCHMARK_CASES.filter((c) => c.expectedLabelId !== null);
    const outOfTax = SYNTHETIC_BENCHMARK_CASES.filter((c) => c.expectedLabelId === null);

    let hitAt1 = 0;
    let hitAt3 = 0;
    let hitAt5 = 0;
    let sumRR = 0;

    for (const tc of labeled) {
      const resp = engine.search({ query: tc.query, threshold: 20, topK: 10 });
      const rankIdx = resp.results.findIndex((r) => r.label.label_id === tc.expectedLabelId);
      if (rankIdx !== -1) {
        const rank = rankIdx + 1;
        if (rank <= 1) hitAt1++;
        if (rank <= 3) hitAt3++;
        if (rank <= 5) hitAt5++;
        sumRR += 1 / rank;
      }
    }

    const recallAt1 = hitAt1 / labeled.length;
    const recallAt3 = hitAt3 / labeled.length;
    const recallAt5 = hitAt5 / labeled.length;
    const mrr = sumRR / labeled.length;

    // Report transparently as synthetic-only metrics
    console.info(
      `[SYNTHETIC BENCHMARK ONLY - ${labeled.length} labeled + ${outOfTax.length} OOT cases] ` +
        `Recall@1=${(recallAt1 * 100).toFixed(1)}% | Recall@3=${(recallAt3 * 100).toFixed(1)}% | ` +
        `Recall@5=${(recallAt5 * 100).toFixed(1)}% | MRR=${mrr.toFixed(3)}`,
    );

    expect(recallAt3).toBeGreaterThanOrEqual(0.9);
    expect(recallAt5).toBeGreaterThanOrEqual(0.95);
    expect(mrr).toBeGreaterThanOrEqual(0.85);

    // Out-of-taxonomy cases should NOT yield unverified high-confidence matches (>= 75 without verification)
    for (const oot of outOfTax) {
      const resp = engine.search({ query: oot.query, threshold: 25, topK: 5 });
      if (resp.results.length > 0) {
        expect(resp.results[0].similarityScore).toBeLessThan(70);
        expect(resp.results[0].needsVerification).toBe(true);
      }
    }
  });
});
