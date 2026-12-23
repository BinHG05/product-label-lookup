import * as XLSX from 'xlsx';
import {
  BackupPayload,
  LabelingCase,
  TaxonomyDataset,
  UserAlias,
} from '../types/taxonomy';

export interface ValidationResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

export function validateTaxonomyJson(raw: unknown): ValidationResult<TaxonomyDataset> {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'File JSON không hợp lệ (không phải đối tượng JSON).' };
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.labels) || obj.labels.length === 0) {
    return { ok: false, error: 'File JSON thiếu mảng "labels" hoặc danh sách nhãn đang trống.' };
  }

  const seenIds = new Set<string>();
  const cleanedLabels = [];
  for (let i = 0; i < obj.labels.length; i++) {
    const item = obj.labels[i] as Record<string, unknown>;
    if (!item || typeof item.label_id !== 'string' || !item.label_id.trim()) {
      return { ok: false, error: `Nhãn tại vị trí #${i + 1} thiếu trường bắt buộc "label_id".` };
    }
    const id = item.label_id.trim();
    if (seenIds.has(id)) {
      return { ok: false, error: `Phát hiện trùng khóa "label_id": ${id}.` };
    }
    seenIds.add(id);

    const macro = typeof item.macro_category === 'string' ? item.macro_category.trim() : '';
    const macroRaw =
      typeof item.macro_category_raw === 'string' ? item.macro_category_raw : macro;
    const repProducts = Array.isArray(item.representative_products)
      ? item.representative_products.filter((x): x is string => typeof x === 'string')
      : [];
    const repRaw =
      typeof item.representative_products_raw === 'string'
        ? item.representative_products_raw
        : repProducts.join(', ');
    const pages = Array.isArray(item.source_pages)
      ? item.source_pages.filter((p): p is number => typeof p === 'number' && Number.isFinite(p))
      : [];

    cleanedLabels.push({
      label_id: id,
      stt_raw: typeof item.stt_raw === 'string' ? item.stt_raw : '',
      macro_category: macro || 'Chưa phân ngành',
      macro_category_raw: macroRaw,
      canonical_name: typeof item.canonical_name === 'string' ? item.canonical_name : '',
      representative_products: repProducts,
      representative_products_raw: repRaw,
      extraction_rule: typeof item.extraction_rule === 'string' ? item.extraction_rule : '',
      source_pages: pages,
      section_roman: typeof item.section_roman === 'string' ? item.section_roman : undefined,
      parse_warnings: Array.isArray(item.parse_warnings)
        ? item.parse_warnings.filter((w): w is string => typeof w === 'string')
        : undefined,
    });
  }

  const meta = (obj.source_metadata as Record<string, unknown> | undefined) ?? {};
  const dataset: TaxonomyDataset = {
    schema_version: typeof obj.schema_version === 'string' ? obj.schema_version : '1.0.0',
    source_metadata: {
      source_file:
        typeof meta.source_file === 'string' ? meta.source_file : 'imported_taxonomy.json',
      source_sha256: typeof meta.source_sha256 === 'string' ? meta.source_sha256 : 'unknown',
      extracted_at:
        typeof meta.extracted_at === 'string' ? meta.extracted_at : new Date().toISOString(),
      total_pages: typeof meta.total_pages === 'number' ? meta.total_pages : 0,
      parser_version: typeof meta.parser_version === 'string' ? meta.parser_version : 'unknown',
      is_synthetic_sample: Boolean(meta.is_synthetic_sample),
      notes: typeof meta.notes === 'string' ? meta.notes : undefined,
    },
    section_notes: Array.isArray(obj.section_notes) ? (obj.section_notes as TaxonomyDataset['section_notes']) : [],
    labels: cleanedLabels,
  };

  return { ok: true, data: dataset };
}

function escapeCsvCell(value: string): string {
  const s = value ?? '';
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function casesToCsvString(cases: LabelingCase[]): string {
  const headers = [
    'Ngày',
    'Tên sản phẩm gốc',
    'Thương hiệu (ngữ cảnh)',
    'Cửa hàng (ngữ cảnh)',
    'Label ID đã chọn',
    'Tên nhóm chuẩn',
    'Ngành hàng lớn',
    'Trạng thái chọn',
    'Điểm tương đồng cao nhất',
    'Sản phẩm tiêu biểu gần nhất',
    'Lý do chọn / nhận xét',
    'Quy tắc hiện tại',
    'Quy tắc / Brand ghi chú đề xuất',
    'Trạng thái review',
  ];

  const rows = cases.map((c) => [
    c.date,
    c.original_product_name,
    c.brand_context,
    c.store_context,
    c.is_undetermined ? 'CHUA_XAC_DINH' : c.selected_label_id ?? '',
    c.selected_canonical_name,
    c.selected_macro_category,
    c.is_undetermined ? 'Chưa xác định' : 'Đã chọn thủ công',
    c.top_similarity_score !== null ? String(c.top_similarity_score) : '',
    c.top_matched_product,
    c.selection_reason,
    c.current_extraction_rule,
    c.proposed_rule_or_brand_note,
    c.review_status === 'reviewed' ? 'Đã review' : 'Chưa review',
  ]);

  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map((cell) => escapeCsvCell(cell)).join(',')),
  ];

  // UTF-8 BOM ensures Excel on Windows displays Vietnamese diacritics properly
  return '\uFEFF' + lines.join('\r\n');
}

export function casesToExcelBuffer(cases: LabelingCase[]): Uint8Array {
  const sheetRows = cases.map((c) => ({
    'Ngày': c.date,
    'Tên sản phẩm gốc': c.original_product_name,
    'Thương hiệu': c.brand_context,
    'Cửa hàng': c.store_context,
    'Label ID': c.is_undetermined ? 'CHUA_XAC_DINH' : c.selected_label_id ?? '',
    'Tên nhóm chuẩn': c.selected_canonical_name,
    'Ngành hàng lớn': c.selected_macro_category,
    'Trạng thái chọn': c.is_undetermined ? 'Chưa xác định' : 'Đã chọn thủ công',
    'Điểm tương đồng cao nhất': c.top_similarity_score ?? '',
    'Sản phẩm gần nhất': c.top_matched_product,
    'Lý do chọn': c.selection_reason,
    'Quy tắc hiện tại': c.current_extraction_rule,
    'Đề xuất quy tắc / Brand ghi chú': c.proposed_rule_or_brand_note,
    'Trạng thái review': c.review_status === 'reviewed' ? 'Đã review' : 'Chưa review',
  }));

  const ws = XLSX.utils.json_to_sheet(sheetRows);
  ws['!cols'] = [
    { wch: 12 },
    { wch: 30 },
    { wch: 16 },
    { wch: 18 },
    { wch: 24 },
    { wch: 22 },
    { wch: 18 },
    { wch: 18 },
    { wch: 16 },
    { wch: 24 },
    { wch: 32 },
    { wch: 36 },
    { wch: 36 },
    { wch: 14 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Case_Gan_Nhan');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Uint8Array(out);
}

export function buildBackupJson(
  taxonomy: TaxonomyDataset | null,
  aliases: UserAlias[],
  cases: LabelingCase[],
): string {
  const payload: BackupPayload = {
    backup_version: '1.0.0',
    exported_at: new Date().toISOString(),
    taxonomy,
    aliases,
    cases,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBackupJson(rawText: string): ValidationResult<BackupPayload> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'File backup không đúng định dạng JSON.' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Nội dung backup không hợp lệ.' };
  }
  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.cases) || !Array.isArray(obj.aliases)) {
    return {
      ok: false,
      error: 'File backup thiếu mảng "cases" hoặc "aliases". Hãy kiểm tra đúng file backup JSON.',
    };
  }

  let validatedTaxonomy: TaxonomyDataset | null = null;
  if (obj.taxonomy !== null && obj.taxonomy !== undefined) {
    const check = validateTaxonomyJson(obj.taxonomy);
    if (!check.ok) {
      return { ok: false, error: `Taxonomy trong file backup lỗi: ${check.error}` };
    }
    validatedTaxonomy = check.data ?? null;
  }

  return {
    ok: true,
    data: {
      backup_version: typeof obj.backup_version === 'string' ? obj.backup_version : '1.0.0',
      exported_at: typeof obj.exported_at === 'string' ? obj.exported_at : new Date().toISOString(),
      taxonomy: validatedTaxonomy,
      aliases: obj.aliases as UserAlias[],
      cases: obj.cases as LabelingCase[],
    },
  };
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
