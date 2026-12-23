import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { SYNTHETIC_SAMPLE_TAXONOMY } from '../data/sampleTaxonomy';
import { localDb } from '../storage/db';
import {
  buildBackupJson,
  casesToCsvString,
  casesToExcelBuffer,
  parseBackupJson,
  validateTaxonomyJson,
} from '../utils/export';
import { LabelingCase, UserAlias } from '../types/taxonomy';

const sampleCases: LabelingCase[] = [
  {
    id: 'case-1',
    original_product_name: 'SRM tạo bọt dịu nhẹ 150ml, bản "mới"',
    brand_context: 'DemoSkin',
    store_context: 'Siêu thị A',
    selected_label_id: 'DEMO_PC_CLEANSER',
    selected_canonical_name: 'Sữa rửa mặt',
    selected_macro_category: 'Chăm sóc cá nhân',
    is_undetermined: false,
    top_similarity_score: 88.5,
    top_matched_product: 'Sữa rửa mặt tạo bọt',
    selection_reason: 'Khớp sản phẩm tiêu biểu và đúng ngành',
    current_extraction_rule: 'Ưu tiên (2): Gộp sữa/gel/kem rửa mặt.',
    proposed_rule_or_brand_note: 'Bổ sung brand DemoSkin vào ghi chú',
    date: '2026-12-23',
    review_status: 'unreviewed',
    created_at: '2026-12-23T04:00:00Z',
    updated_at: '2026-12-23T04:00:00Z',
  },
  {
    id: 'case-2',
    original_product_name: 'Phí giao hàng hỏa tốc',
    brand_context: '',
    store_context: '',
    selected_label_id: null,
    selected_canonical_name: 'Chưa xác định',
    selected_macro_category: '',
    is_undetermined: true,
    top_similarity_score: null,
    top_matched_product: '',
    selection_reason: 'Không nằm trong taxonomy hiện có',
    current_extraction_rule: '',
    proposed_rule_or_brand_note: 'Đề xuất bổ sung nhóm phí vận chuyển',
    date: '2026-12-23',
    review_status: 'reviewed',
    created_at: '2026-12-23T04:05:00Z',
    updated_at: '2026-12-23T04:10:00Z',
  },
];

describe('Export, Backup/Restore, Validation, and IndexedDB persistence', () => {
  it('exports UTF-8 BOM CSV with proper quote escaping and Vietnamese diacritics', () => {
    const csv = casesToCsvString(sampleCases);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"SRM tạo bọt dịu nhẹ 150ml, bản ""mới"""');
    expect(csv).toContain('DEMO_PC_CLEANSER');
    expect(csv).toContain('CHUA_XAC_DINH');
    expect(csv).toContain('Đã review');
  });

  it('exports valid .xlsx Excel buffer preserving Vietnamese text', () => {
    const buf = casesToExcelBuffer(sampleCases);
    const wb = XLSX.read(buf, { type: 'array' });
    expect(wb.SheetNames).toContain('Case_Gan_Nhan');
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets['Case_Gan_Nhan']);
    expect(rows).toHaveLength(2);
    expect(rows[0]['Label ID']).toBe('DEMO_PC_CLEANSER');
    expect(rows[0]['Tên sản phẩm gốc']).toBe('SRM tạo bọt dịu nhẹ 150ml, bản "mới"');
    expect(rows[1]['Label ID']).toBe('CHUA_XAC_DINH');
  });

  it('round-trips backup JSON and validates malformed inputs', () => {
    const aliases: UserAlias[] = [
      {
        id: 'a-1',
        label_id: 'DEMO_BEV_COFFEE',
        phrase: 'Cà phê muối',
        created_at: '2026-12-23T00:00:00Z',
        origin: 'user_alias',
      },
    ];
    const json = buildBackupJson(SYNTHETIC_SAMPLE_TAXONOMY, aliases, sampleCases);
    const parsed = parseBackupJson(json);
    expect(parsed.ok).toBe(true);
    expect(parsed.data?.taxonomy?.labels.length).toBe(SYNTHETIC_SAMPLE_TAXONOMY.labels.length);
    expect(parsed.data?.aliases).toHaveLength(1);
    expect(parsed.data?.cases).toHaveLength(2);

    expect(parseBackupJson('{bad json').ok).toBe(false);
    expect(validateTaxonomyJson({ labels: [] }).ok).toBe(false);
    expect(
      validateTaxonomyJson({
        labels: [
          { label_id: 'DUP_ID', macro_category: 'A' },
          { label_id: 'DUP_ID', macro_category: 'A' },
        ],
      }).ok,
    ).toBe(false);
  });

  it('persists and wipes taxonomy, aliases, cases, and PDF blob in IndexedDB', async () => {
    await localDb.clearAllData();
    expect(await localDb.getTaxonomy()).toBeNull();

    await localDb.saveTaxonomy(SYNTHETIC_SAMPLE_TAXONOMY);
    await localDb.saveCases(sampleCases);
    await localDb.savePdfFile({
      name: 'demo.pdf',
      size: 4,
      lastModified: 1000,
      data: new Uint8Array([37, 80, 68, 70]).buffer,
    });

    const loadedTax = await localDb.getTaxonomy();
    const loadedCases = await localDb.getCases();
    const loadedPdf = await localDb.getPdfFile();
    expect(loadedTax?.labels.length).toBe(SYNTHETIC_SAMPLE_TAXONOMY.labels.length);
    expect(loadedCases).toHaveLength(2);
    expect(loadedPdf?.name).toBe('demo.pdf');

    await localDb.clearAllData();
    expect(await localDb.getTaxonomy()).toBeNull();
    expect(await localDb.getCases()).toEqual([]);
    expect(await localDb.getPdfFile()).toBeNull();
  });
});
