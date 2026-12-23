import { describe, expect, it } from 'vitest';
import { normalizeText, removeVietnameseDiacritics } from '../engine/normalize';

describe('Vietnamese text normalization', () => {
  it('normalizes NFD decomposed Vietnamese text to NFC and preserves original', () => {
    const nfd = 'Cà phê sữa đá'.normalize('NFD');
    const res = normalizeText(nfd);
    expect(res.original).toBe(nfd);
    expect(res.nfc).toBe('Cà phê sữa đá'.normalize('NFC'));
    expect(res.cleaned).toBe('cà phê sữa đá');
    expect(res.noDiacritics).toBe('ca phe sua da');
    expect(res.appliedSteps.some((s) => s.includes('NFC'))).toBe(true);
  });

  it('strips Vietnamese diacritics accurately including đ/Đ', () => {
    expect(removeVietnameseDiacritics('Đồ uống — Nước đường đá')).toBe('Do uong — Nuoc duong da');
  });

  it('expands common POS abbreviations on whole tokens only', () => {
    const res = normalizeText('SRM tạo bọt 150ml + KCN SPF50');
    expect(res.cleaned).toContain('sua rua mat');
    expect(res.cleaned).toContain('kem chong nang');
    expect(res.unitsFound).toContain('150ml');
    expect(res.coreTokensNoDiacritics).not.toContain('150ml');
    expect(res.appliedSteps.some((s) => s.includes('Mở rộng viết tắt'))).toBe(true);
  });

  it('applies conservative OCR corrections without corrupting numeric product codes', () => {
    const ocr = normalizeText('Nu0c tay trang m1cellar 500ml');
    expect(ocr.noDiacritics).toContain('nuoc');
    expect(ocr.noDiacritics).toContain('micellar');

    const numericCodes = normalizeText('7Up 330ml 2in1 3M');
    expect(numericCodes.noDiacritics).toContain('7up');
    expect(numericCodes.noDiacritics).toContain('2in1');
    expect(numericCodes.noDiacritics).toContain('3m');
  });

  it('handles empty or punctuation-only inputs safely', () => {
    const empty = normalizeText('   --- / ...   ');
    expect(empty.cleaned).toBe('');
    expect(empty.tokens).toEqual([]);
    expect(empty.coreTokens).toEqual([]);
  });
});
