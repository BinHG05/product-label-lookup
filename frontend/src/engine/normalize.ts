/**
 * Vietnamese text normalization tailored for POS receipts / invoice product strings.
 * Always preserves the caller's original input separately; this module only produces
 * normalized search forms and an auditable list of transformations applied.
 */

export interface NormalizedText {
  original: string;
  nfc: string;
  cleaned: string;
  noDiacritics: string;
  tokens: string[];
  tokensNoDiacritics: string[];
  coreTokens: string[];
  coreTokensNoDiacritics: string[];
  unitsFound: string[];
  appliedSteps: string[];
}

/**
 * Common Vietnamese POS invoice abbreviations (generic retail/F&B/household/pharma terms).
 * Only applied on whole-token boundaries to avoid corrupting real words.
 */
const VIETNAMESE_ABBREVIATIONS: Record<string, string> = {
  cf: 'ca phe',
  cfe: 'ca phe',
  caphe: 'ca phe',
  ts: 'tra sua',
  trasua: 'tra sua',
  srm: 'sua rua mat',
  kcn: 'kem chong nang',
  scn: 'sua chong nang',
  kdr: 'kem danh rang',
  bcdr: 'ban chai danh rang',
  ddvs: 'dung dich ve sinh',
  bvs: 'bang ve sinh',
  nc: 'nuoc',
  nct: 'nuoc',
  ns: 'nuoc suoi',
  nngot: 'nuoc ngot',
  nrg: 'nuoc rua chen',
  nrc: 'nuoc rua chen',
  nrt: 'nuoc rua tay',
  nls: 'nuoc lau san',
  ngiat: 'nuoc giat',
  nxa: 'nuoc xa',
  bm: 'banh mi',
  bmi: 'banh mi',
  ktt: 'khoai tay chien',
  ktc: 'khoai tay chien',
  xx: 'xuc xich',
  tpcn: 'thuc pham chuc nang',
  sgk: 'sach giao khoa',
  vpp: 'van phong pham',
  dthoai: 'dien thoai',
  dtdd: 'dien thoai di dong',
  tnghe: 'tai nghe',
  ttrang: 'tay trang',
  ntt: 'nuoc tay trang',
  btt: 'bong tay trang',
  dg: 'dau goi',
  dx: 'dau xa',
  st: 'sua tam',
  nhh: 'nuoc hoa hong',
  kd: 'kem duong',
  kda: 'kem duong am',
  pm: 'pho mai',
  phomai: 'pho mai',
  sl: 'salad',
  mbh: 'mu bao hiem',
  kt: 'khau trang',
  ktyt: 'khau trang y te',
  sp: 'san pham',
  tpc: 'thuc pham',
  hs: 'hai san',
  tg: 'trung ga',
  tv: 'trung vit',
};

/**
 * Common OCR confusions seen on Vietnamese receipts (e.g. '0' for 'o', '1' for 'l'/'i', '|' for 'l', 'rn' for 'm').
 * Applied conservatively ONLY inside alphabetic words so numbers like "7up", "2in1", "500ml", "3m" are preserved.
 */
const OCR_WORD_FIXES: Array<[RegExp, string, string]> = [
  [/([a-zà-ỹ])0([a-zà-ỹ])/gi, '$1o$2', 'OCR 0->o'],
  [/([a-zà-ỹ])1([a-zà-ỹ])/gi, '$1i$2', 'OCR 1->i'],
  [/([a-zà-ỹ])\|([a-zà-ỹ])/gi, '$1l$2', 'OCR |->l'],
  [/([a-zà-ỹ])5([a-zà-ỹ])/gi, '$1s$2', 'OCR 5->s'],
];

/**
 * Packaging / measurement unit patterns that add noise when comparing product names
 * (e.g., "500ml", "1.5l", "200g", "1kg", "x6", "lốc 4", "chai 330ml").
 */
const QUANTITY_UNIT_REGEX =
  /\b\d+(?:[.,]\d+)?\s*(?:ml|l|lit|lít|g|gr|gam|kg|mg|oz|cm|mm|m|pcs|pc|cai|cái|goi|gói|hop|hộp|chai|lon|tui|túi|bich|bịch|loc|lốc|thung|thùng|vi|vỉ|vien|viên|to|tờ|cuon|cuộn|set|bo|bộ|cap|cặp)\b/gi;

const MULTIPLIER_REGEX = /\b(?:x\d+|\d+x\d+|\d+x)\b/gi;

const PACKAGING_NOISE_TOKENS = new Set([
  'chai',
  'lon',
  'hop',
  'goi',
  'tui',
  'bich',
  'loc',
  'thung',
  'vi',
  'vien',
  'size',
  'sz',
  'ml',
  'gr',
  'kg',
  'gam',
  'lit',
  'pcs',
]);

export function removeVietnameseDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export function normalizeText(raw: string): NormalizedText {
  const original = raw ?? '';
  const appliedSteps: string[] = [];

  // 1. Unicode NFC + trim
  let text = original.normalize('NFC').trim();
  if (text !== original.trim()) {
    appliedSteps.push('Chuẩn hóa Unicode NFC');
  }

  // 2. Lowercase
  text = text.toLowerCase();

  // 3. Conservative OCR fixes inside alphabetic words
  for (const [pattern, replacement, label] of OCR_WORD_FIXES) {
    const next = text.replace(pattern, replacement);
    if (next !== text) {
      appliedSteps.push(label);
      text = next;
    }
  }

  // 4. Normalize common separators & punctuation (preserve & / + as separators)
  text = text
    .replace(/[“”„"''`´]/g, ' ')
    .replace(/[()[\]{}]/g, ' ')
    .replace(/[/\\|_,.;:!?*+~–—-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // 5. Extract & strip quantity+unit expressions for core token matching (while keeping raw tokens too)
  const unitsFound: string[] = [];
  let withoutUnits = text.replace(QUANTITY_UNIT_REGEX, (match) => {
    unitsFound.push(match.trim());
    return ' ';
  });
  withoutUnits = withoutUnits.replace(MULTIPLIER_REGEX, (match) => {
    unitsFound.push(match.trim());
    return ' ';
  });
  withoutUnits = withoutUnits.replace(/\s+/g, ' ').trim();
  if (unitsFound.length > 0) {
    appliedSteps.push(`Tách đơn vị/định lượng: ${unitsFound.join(', ')}`);
  }

  // 6. Expand common Vietnamese POS abbreviations on whole tokens
  const rawTokens = text ? text.split(' ').filter(Boolean) : [];
  const expandedTokens: string[] = [];
  const expandedAbbrs: string[] = [];

  for (const tok of rawTokens) {
    const plain = removeVietnameseDiacritics(tok);
    const expanded = VIETNAMESE_ABBREVIATIONS[plain];
    if (expanded) {
      expandedAbbrs.push(`${tok}→${expanded}`);
      expandedTokens.push(...expanded.split(' '));
    } else {
      expandedTokens.push(tok);
    }
  }
  if (expandedAbbrs.length > 0) {
    appliedSteps.push(`Mở rộng viết tắt: ${expandedAbbrs.join(', ')}`);
  }

  // Build cleaned form & no-diacritics form
  const cleaned = expandedTokens.join(' ').replace(/\s+/g, ' ').trim();
  const noDiacritics = removeVietnameseDiacritics(cleaned);
  const tokens = cleaned ? cleaned.split(' ').filter(Boolean) : [];
  const tokensNoDiacritics = noDiacritics ? noDiacritics.split(' ').filter(Boolean) : [];

  // Core tokens: expanded tokens minus extracted units & standalone pure numbers (unless all tokens would vanish)
  const coreRawTokens = withoutUnits ? withoutUnits.split(' ').filter(Boolean) : [];
  const expandedCore: string[] = [];
  for (const tok of coreRawTokens) {
    const plain = removeVietnameseDiacritics(tok);
    const expanded = VIETNAMESE_ABBREVIATIONS[plain];
    if (expanded) {
      expandedCore.push(...expanded.split(' '));
    } else if (!/^\d+$/.test(tok)) {
      expandedCore.push(tok);
    }
  }

  // Keep packaging words if they are the ONLY tokens (e.g. query "chai" or "hop"), otherwise keep them in full tokens
  // and optionally filter pure packaging noise only when >= 2 other meaningful tokens remain.
  const nonPackaging = expandedCore.filter(
    (t) => !PACKAGING_NOISE_TOKENS.has(removeVietnameseDiacritics(t)),
  );
  const coreTokens =
    nonPackaging.length >= 1 && expandedCore.length >= 2
      ? nonPackaging
      : expandedCore.length > 0
        ? expandedCore
        : tokens;
  const coreTokensNoDiacritics = coreTokens.map(removeVietnameseDiacritics);

  return {
    original,
    nfc: original.normalize('NFC'),
    cleaned,
    noDiacritics,
    tokens,
    tokensNoDiacritics,
    coreTokens,
    coreTokensNoDiacritics,
    unitsFound,
    appliedSteps,
  };
}
