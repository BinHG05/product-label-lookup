import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LexicalSearchEngine } from '../engine';
import { TaxonomyDataset } from '../types/taxonomy';

/**
 * Local-only private fixture verification suite.
 * Reads gitignored files from ../../local_data/ when present on the analyst's machine.
 * Automatically skips in public clones / CI where internal data does NOT exist.
 * Contains ZERO proprietary strings in this source file.
 */

const LOCAL_TAXONOMY_PATH = path.resolve(__dirname, '../../../local_data/taxonomy_real.json');
const LOCAL_FIXTURE_PATH = path.resolve(__dirname, '../../../local_data/private_edge_cases.json');

interface PrivateFixtureFile {
  structural_assertions: Array<{
    label_id: string;
    expected_pages?: number[];
    expect_empty_canonical?: boolean;
    expect_empty_rule?: boolean;
    expect_empty_stt?: boolean;
    expect_product_contains?: string;
  }>;
  search_assertions: Array<{
    id: string;
    query: string;
    brand?: string;
    store?: string;
    expected_top_k_label_id?: string;
    top_k?: number;
    expect_conflict_on_label_id?: string;
    expect_needs_verification?: boolean;
  }>;
}

const hasLocalPrivateData =
  fs.existsSync(LOCAL_TAXONOMY_PATH) && fs.existsSync(LOCAL_FIXTURE_PATH);

describe.skipIf(!hasLocalPrivateData)('Local Gitignored Private Taxonomy Verification', () => {
  it('verifies structural PDF edge cases and real-taxonomy search cues locally', () => {
    const taxonomy = JSON.parse(
      fs.readFileSync(LOCAL_TAXONOMY_PATH, 'utf-8'),
    ) as TaxonomyDataset;
    const fixture = JSON.parse(
      fs.readFileSync(LOCAL_FIXTURE_PATH, 'utf-8'),
    ) as PrivateFixtureFile;

    const byId = new Map(taxonomy.labels.map((l) => [l.label_id, l]));
    expect(taxonomy.labels.length).toBeGreaterThan(100);
    expect(byId.size).toBe(taxonomy.labels.length); // 100% unique Label IDs

    for (const sa of fixture.structural_assertions) {
      const lbl = byId.get(sa.label_id);
      expect(lbl, `Missing label ${sa.label_id}`).toBeDefined();
      if (!lbl) continue;
      if (sa.expected_pages) {
        expect(lbl.source_pages).toEqual(sa.expected_pages);
      }
      if (sa.expect_empty_canonical) {
        expect(lbl.canonical_name).toBe('');
      }
      if (sa.expect_empty_rule) {
        expect(lbl.extraction_rule).toBe('');
      }
      if (sa.expect_empty_stt) {
        expect(lbl.stt_raw).toBe('');
      }
      if (sa.expect_product_contains) {
        expect(
          lbl.representative_products.some((p) => p.includes(sa.expect_product_contains!)),
        ).toBe(true);
      }
    }

    const engine = new LexicalSearchEngine();
    engine.index(taxonomy, []);

    for (const q of fixture.search_assertions) {
      const resp = engine.search({
        query: q.query,
        brand: q.brand,
        store: q.store,
        threshold: 15,
        topK: 10,
      });

      if (q.expected_top_k_label_id) {
        const k = q.top_k ?? 3;
        const topIds = resp.results.slice(0, k).map((r) => r.label.label_id);
        expect(
          topIds,
          `Case ${q.id}: expected ${q.expected_top_k_label_id} in top ${k}, got ${topIds.join(', ')}`,
        ).toContain(q.expected_top_k_label_id);
      }

      if (q.expect_conflict_on_label_id) {
        const target = resp.results.find(
          (r) => r.label.label_id === q.expect_conflict_on_label_id,
        );
        if (target) {
          expect(target.ruleCues.some((c) => c.severity === 'conflict')).toBe(true);
        }
      }

      if (q.expect_needs_verification && resp.results.length > 0) {
        expect(resp.results[0].needsVerification).toBe(true);
      }
    }
  });
});
