import { NormalizedText, removeVietnameseDiacritics } from './normalize';
import { RuleCue, SectionNote, TaxonomyLabel } from '../types/taxonomy';

const PRIORITY_RE = /ưu\s*tiên\s*\((\d+)\)/i;
const QUOTED_PHRASE_RE = /[“"']([^“”"']{2,45})[”"']/g;
const LABEL_REF_RE = /\b([A-Z]{2,}_[A-Z0-9_]{2,})\b/g;

function extractQuotedTerms(text: string): string[] {
  const out: string[] = [];
  let m: RegExpExecArray | null;
  const re = new RegExp(QUOTED_PHRASE_RE.source, 'g');
  while ((m = re.exec(text)) !== null) {
    const cleaned = m[1].trim();
    if (cleaned) out.push(cleaned);
  }
  return out;
}

function containsWholeTerm(haystackPlain: string, needlePlain: string): boolean {
  if (!haystackPlain || !needlePlain) return false;
  const escaped = needlePlain.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:[^a-z0-9]|$)`).test(haystackPlain);
}

export interface RuleAnalysis {
  priorityRank?: number;
  cues: RuleCue[];
  hasConflict: boolean;
  requiresContext: boolean;
}

/**
 * Inspects original extraction_rule and section_notes without EVER modifying them
 * or mutating similarityScore. Surfaces transparent rule cues for the human analyst.
 */
export function analyzeRuleCues(
  label: TaxonomyLabel,
  queryNorm: NormalizedText,
  sectionNote: SectionNote | undefined,
  brandContext?: string,
  storeContext?: string,
): RuleAnalysis {
  const cues: RuleCue[] = [];
  let priorityRank: number | undefined;
  let hasConflict = false;
  let requiresContext = false;

  const rule = (label.extraction_rule || '').trim();
  const rulePlain = removeVietnameseDiacritics(rule.toLowerCase());
  const queryPlain = queryNorm.noDiacritics;
  const queryCorePlain = queryNorm.coreTokensNoDiacritics;
  const combinedContextPlain = removeVietnameseDiacritics(
    [queryNorm.original, brandContext || '', storeContext || ''].join(' ').toLowerCase(),
  );

  // 1. Missing rule warning
  if (!rule) {
    cues.push({
      type: 'missing_rule',
      severity: 'warning',
      message: 'Nhãn chưa có quy tắc bóc tách trong file nguồn — cần đối chiếu và đề xuất bổ sung.',
      sourceSnippet: '(Trống)',
    });
  } else {
    // 2. Priority rank (e.g. "Ưu tiên (1)")
    const pMatch = rule.match(PRIORITY_RE);
    if (pMatch) {
      priorityRank = Number(pMatch[1]);
      cues.push({
        type: 'priority',
        severity: 'info',
        message: `Thứ tự ưu tiên quy tắc trong ngành: (${priorityRank})`,
        sourceSnippet: pMatch[0],
      });
    }

    // 3. Parse sentences / clauses for exclusions & redirects
    const clauses = rule
      .split(/(?<=[.;\n])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const clause of clauses) {
      const clausePlain = removeVietnameseDiacritics(clause.toLowerCase());

      // Single-word prohibition in label rule (e.g. `không nhận "lót" đứng một mình`)
      if (
        (clausePlain.includes('dung mot minh') || clausePlain.includes('don le')) &&
        (clausePlain.includes('khong') || clausePlain.includes('chua du'))
      ) {
        const guarded = extractQuotedTerms(clause);
        if (queryCorePlain.length <= 1) {
          for (const g of guarded) {
            const gPlain = removeVietnameseDiacritics(g.toLowerCase());
            if (queryCorePlain.includes(gPlain)) {
              hasConflict = true;
              requiresContext = true;
              cues.push({
                type: 'single_word_guard',
                severity: 'conflict',
                message: `Quy tắc cấm gán khi chỉ có từ "${g}" đứng một mình — thiếu ngữ cảnh.`,
                sourceSnippet: clause,
              });
            }
          }
        }
      }

      // Redirect / Exclusion clauses (e.g., `"Khăn giấy" -> Other`, `loại "Sơn", "Sony"`, `Không thuộc nhóm -> ...`, `Không nhầm ...`, `đã bị ... bắt trước`)
      const isRedirectOrExclusion =
        clause.includes('→') ||
        clause.includes('->') ||
        clause.includes('=>') ||
        /\b(khong nham|khong thuoc nhom|khong gan|khong phai|loai|tach biet|bat truoc|da bi)\b/.test(clausePlain);

      if (isRedirectOrExclusion) {
        const quoted = extractQuotedTerms(clause);
        const labelRefs = Array.from(clause.matchAll(LABEL_REF_RE)).map((m) => m[1]);
        const externalRef = labelRefs.find((ref) => ref !== label.label_id);

        let triggeredPhrase: string | null = null;
        for (const q of quoted) {
          const qPlain = removeVietnameseDiacritics(q.toLowerCase());
          // Split slash-separated shorthand like "nước rửa chén/kính"
          const variants = qPlain.includes('/')
            ? expandSlashVariants(qPlain)
            : [qPlain];

          for (const v of variants) {
            if (v.length >= 2 && containsWholeTerm(combinedContextPlain, v)) {
              // For `"son" match nguyên từ, loại "Sơn", "Johnson"`, check exact diacritic when original had diacritics
              if (
                clausePlain.includes('loai') &&
                q.toLowerCase() !== qPlain &&
                !queryNorm.original.toLowerCase().includes(q.toLowerCase())
              ) {
                continue;
              }
              // Only flag if this quoted term appears in the negative/redirect part of the clause
              if (isTermInNegativeOrRedirectPosition(clause, q)) {
                triggeredPhrase = q;
                break;
              }
            }
          }
          if (triggeredPhrase) break;
        }

        // Also check unquoted `Không thuộc nhóm -> A, B, C`
        if (!triggeredPhrase && clausePlain.includes('khong thuoc nhom')) {
          const afterArrow = clause.split(/->|→/)[1] || '';
          const excludedList = afterArrow
            .split(',')
            .map((x) => x.trim())
            .filter((x) => x.length >= 3);
          for (const item of excludedList) {
            const itemPlain = removeVietnameseDiacritics(item.toLowerCase());
            if (containsWholeTerm(combinedContextPlain, itemPlain)) {
              triggeredPhrase = item;
              break;
            }
          }
        }

        if (triggeredPhrase) {
          hasConflict = true;
          cues.push({
            type: externalRef ? 'redirect' : 'exclusion',
            severity: 'conflict',
            message: externalRef
              ? `Xung đột quy tắc: cụm "${triggeredPhrase}" có chỉ dẫn chuyển sang ${externalRef}.`
              : `Xung đột quy tắc: cụm "${triggeredPhrase}" bị loại trừ hoặc chuyển nhóm trong quy tắc.`,
            relatedLabelId: externalRef,
            sourceSnippet: clause,
          });
        }
      }
    }

    // 4. Context requirement cue
    if (
      /\b(phai xac dinh|can ngu canh|chi dung lam fallback|chi khi|chi nhan khi|phai co ngu canh|khong du|can .* context)\b/.test(
        rulePlain,
      )
    ) {
      requiresContext = true;
      cues.push({
        type: 'context_required',
        severity: 'warning',
        message: 'Quy tắc yêu cầu xác minh rõ ngữ cảnh/công dụng sản phẩm trước khi chọn nhãn.',
        sourceSnippet: rule.slice(0, 140) + (rule.length > 140 ? '…' : ''),
      });
    }
  }

  // 5. Section-level single-word guards (e.g., `Không match "sữa", "kem", "dầu" đứng một mình`)
  if (sectionNote && sectionNote.note) {
    const secNotePlain = removeVietnameseDiacritics(sectionNote.note.toLowerCase());
    if (secNotePlain.includes('dung mot minh') && queryCorePlain.length <= 1) {
      const guardedWords = extractQuotedTerms(sectionNote.note);
      for (const gw of guardedWords) {
        const gwPlain = removeVietnameseDiacritics(gw.toLowerCase());
        if (queryCorePlain.includes(gwPlain)) {
          hasConflict = true;
          requiresContext = true;
          cues.push({
            type: 'single_word_guard',
            severity: 'conflict',
            message: `Quy tắc ngành (${sectionNote.macro_category || sectionNote.title}) cấm match "${gw}" đứng một mình.`,
            sourceSnippet: sectionNote.note,
          });
          break;
        }
      }
    }
  }

  // 6. Optional Brand / Store context match cue (never modifies similarityScore!)
  const contextHints = [
    { label: 'Thương hiệu', value: (brandContext || '').trim() },
    { label: 'Cửa hàng', value: (storeContext || '').trim() },
  ].filter((x) => x.value.length >= 2);

  for (const ctx of contextHints) {
    const ctxPlain = removeVietnameseDiacritics(ctx.value.toLowerCase());
    const inRule = containsWholeTerm(rulePlain, ctxPlain);
    const inProducts = containsWholeTerm(
      removeVietnameseDiacritics(label.representative_products_raw.toLowerCase()),
      ctxPlain,
    );
    if (inRule || inProducts) {
      cues.push({
        type: 'brand_match',
        severity: 'info',
        message: `${ctx.label} "${ctx.value}" xuất hiện trong ${inRule ? 'quy tắc bóc tách' : 'sản phẩm tham chiếu'} của nhãn này.`,
        sourceSnippet: inRule ? rule.slice(0, 120) : label.representative_products_raw.slice(0, 120),
      });
    }
  }

  // Suppress duplicate cues with identical messages
  const deduped: RuleCue[] = [];
  const seen = new Set<string>();
  for (const c of cues) {
    const key = `${c.type}|${c.message}`;
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(c);
    }
  }

  // Check if queryPlain is empty -> don't emit conflicts
  if (!queryPlain) {
    return { priorityRank, cues: [], hasConflict: false, requiresContext: false };
  }

  return {
    priorityRank,
    cues: deduped,
    hasConflict,
    requiresContext,
  };
}

function expandSlashVariants(phrase: string): string[] {
  // e.g. "nước rửa chén/kính" -> ["nước rửa chén", "nước rửa kính"]
  const tokens = phrase.split(/\s+/);
  const slashIdx = tokens.findIndex((t) => t.includes('/'));
  if (slashIdx === -1) return [phrase];
  const parts = tokens[slashIdx].split('/').filter(Boolean);
  const prefix = tokens.slice(0, slashIdx).join(' ');
  const suffix = tokens.slice(slashIdx + 1).join(' ');
  return parts.map((p) => [prefix, p, suffix].filter(Boolean).join(' ').trim());
}

function isTermInNegativeOrRedirectPosition(clause: string, quotedTerm: string): boolean {
  const idx = clause.indexOf(quotedTerm);
  if (idx === -1) return false;
  const before = removeVietnameseDiacritics(clause.slice(0, idx).toLowerCase());
  const after = removeVietnameseDiacritics(clause.slice(idx + quotedTerm.length).toLowerCase());

  // Positive statements like `"bông tẩy trang" phải vào đây` or `"chống nắng" là vào đây` are NOT exclusions!
  if (/^\s*[”"']?\s*(?:phai )?(?:vao day|la vao day|match nguyen tu|=|la tin hieu)/.test(after)) {
    return false;
  }

  // Negative/redirect indicators right before or right after the quoted phrase
  const negBefore = /(?:khong nham|khong gan|khong nhan|khong phai|loai|tach biet|ngoai tru|dat cuoi de)[^.;]*$/.test(
    before,
  );
  const redirectAfter = /^\s*[”"']?\s*(?:->|→|=>|khong vao|khong thuoc|khong phai|da bi|bat truoc)/.test(after);
  return negBefore || redirectAfter;
}
