#!/usr/bin/env python3
"""
Offline PDF Taxonomy Extractor & Auditor.

Reads a multi-page product taxonomy PDF (with 6-column table structure:
STT | Macro Category | Label ID | Canonical Name | Representative Products | Extraction Rule),
reconstructs mid-word line wraps using PDF glyph trailing-space geometry,
merges cross-page row continuations, preserves verbatim text and source pages,
and emits both a structured JSON taxonomy and a thorough audit report.

SECURITY NOTE:
This tool runs 100% offline. Never commit generated real taxonomy JSONs,
PDFs, or audit reports containing internal company data to Git or public hosting.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import pdfplumber

PARSER_VERSION = "1.0.0"
SCHEMA_VERSION = "1.0.0"

ROMAN_RE = re.compile(r"^[IVXLCDM]+$")
LABEL_ID_RE = re.compile(r"^[A-Z][A-Z0-9_]{2,}$")
SUFFIXED_STT_RE = re.compile(r"^\d+[A-Za-z]+$")
SECTION_COUNT_RE = re.compile(r"-\s*(\d+)\s*NH[ÓO]M", re.IGNORECASE)
BULLET_START_RE = re.compile(r"^[•\-\*]\s*")


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def normalize_nfc(text: str) -> str:
    return unicodedata.normalize("NFC", text)


def extract_cell_lines(page: pdfplumber.page.Page, bbox: tuple[float, float, float, float] | None) -> list[str]:
    """
    Extract exact character lines from a table cell bounding box, preserving
    trailing spaces emitted by PDF word-wrap so mid-word breaks can be joined
    deterministically without guessing.
    """
    if bbox is None:
        return []

    x0, top, x1, bottom = bbox
    # Clamp bbox safely within page bounds
    x0 = max(0.0, min(x0, float(page.width)))
    x1 = max(x0, min(x1, float(page.width)))
    top = max(0.0, min(top, float(page.height)))
    bottom = max(top, min(bottom, float(page.height)))
    if x1 - x0 < 1.0 or bottom - top < 1.0:
        return []

    cropped = page.crop((x0, top, x1, bottom))
    chars = cropped.chars
    if not chars:
        return []

    # Group characters into visual lines by vertical coordinate (top), tolerance 3.5pt
    sorted_chars = sorted(chars, key=lambda c: (c["top"], c["x0"]))
    line_groups: list[list[dict[str, Any]]] = []
    line_tops: list[float] = []

    for ch in sorted_chars:
        ch_top = float(ch["top"])
        if not line_groups or abs(ch_top - line_tops[-1]) > 3.5:
            line_groups.append([ch])
            line_tops.append(ch_top)
        else:
            line_groups[-1].append(ch)

    lines: list[str] = []
    for grp in line_groups:
        grp.sort(key=lambda c: float(c["x0"]))
        raw_line = "".join(c.get("text", "") for c in grp)
        lines.append(normalize_nfc(raw_line))
    return lines


def reconstruct_text_from_lines(
    lines: list[str],
    *,
    is_label_id: bool = False,
    preserve_bullets: bool = True,
) -> tuple[str, list[dict[str, str]]]:
    """
    Join PDF visual lines into clean text while tracking any uncertain joins.
    - For Label IDs: strip all whitespace/linebreaks completely.
    - For prose/lists: a line ending with whitespace broke at a word boundary;
      a line NOT ending with whitespace wrapped mid-word (or right before punctuation).
    """
    uncertain_joins: list[dict[str, str]] = []
    if not lines:
        return "", uncertain_joins

    if is_label_id:
        joined = "".join(line.strip() for line in lines)
        joined = re.sub(r"\s+", "", joined)
        return normalize_nfc(joined), uncertain_joins

    parts: list[str] = []
    for idx, line in enumerate(lines):
        if idx == 0:
            parts.append(line)
            continue

        prev = parts[-1]
        prev_has_trailing_space = prev.endswith(" ") or prev.endswith("\t")
        curr_stripped = line.lstrip()
        if not curr_stripped:
            continue

        if preserve_bullets and BULLET_START_RE.match(curr_stripped):
            parts.append("\n" + curr_stripped)
            continue

        if prev_has_trailing_space:
            parts.append(curr_stripped)
        else:
            # No trailing space on previous line -> mid-word wrap or tight punctuation
            prev_last = prev[-1] if prev else ""
            curr_first = curr_stripped[0] if curr_stripped else ""

            # If prev ended with terminal punctuation (like '.', ':', ';') and next starts with uppercase/quote/paren,
            # insert a space rather than gluing words.
            if prev_last in ".;:!?" and (curr_first.isupper() or curr_first in '“"('):
                parts.append(" " + curr_stripped)
                uncertain_joins.append(
                    {
                        "prev_tail": prev[-20:],
                        "next_head": curr_stripped[:20],
                        "decision": "inserted_space_after_punct",
                    }
                )
            elif prev_last == "," and curr_first.isalnum():
                parts.append(" " + curr_stripped)
                uncertain_joins.append(
                    {
                        "prev_tail": prev[-20:],
                        "next_head": curr_stripped[:20],
                        "decision": "inserted_space_after_comma",
                    }
                )
            else:
                # Deterministic mid-word join (e.g., "khoán" + "g", "photocop" + "y", "Sashi" + "mi")
                # Check if an uppercase letter follows a lowercase letter unexpectedly (possible missing space)
                if prev_last.islower() and curr_first.isupper():
                    uncertain_joins.append(
                        {
                            "prev_tail": prev[-20:],
                            "next_head": curr_stripped[:20],
                            "decision": "joined_without_space_lower_to_upper",
                        }
                    )
                parts.append(curr_stripped)

    result = "".join(parts)
    # Collapse repeated spaces within each line, preserve explicit newlines
    cleaned_lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in result.split("\n")]
    result = "\n".join(ln for ln in cleaned_lines if ln)
    # Clean stray space before comma/period caused by PDF quirks
    result = re.sub(r"\s+([,.;:!?])", r"\1", result)
    return normalize_nfc(result.strip()), uncertain_joins


def split_representative_products(raw_text: str) -> list[str]:
    """
    Split a comma-separated representative products string into clean individual items
    without breaking commas inside parentheses. Preserves original phrasing & casing.
    """
    if not raw_text or not raw_text.strip():
        return []

    text = normalize_nfc(raw_text).replace("\n", " ").strip()
    items: list[str] = []
    buf: list[str] = []
    depth = 0

    for i, ch in enumerate(text):
        if ch in "([{":
            depth += 1
            buf.append(ch)
        elif ch in ")]}":
            depth = max(0, depth - 1)
            buf.append(ch)
        elif ch == "," and depth == 0:
            # Do NOT split Vietnamese decimal numbers like "DO 0,05S-II" or "1,5L"
            prev_ch = text[i - 1] if i > 0 else ""
            next_ch = text[i + 1] if i + 1 < len(text) else ""
            if prev_ch.isdigit() and next_ch.isdigit():
                buf.append(ch)
            else:
                items.append("".join(buf))
                buf = []
        else:
            buf.append(ch)
    if buf:
        items.append("".join(buf))

    cleaned_items: list[str] = []
    seen_lower: set[str] = set()
    for item in items:
        s = re.sub(r"\s+", " ", item).strip()
        # Strip trailing ellipsis / stray punctuation
        s = re.sub(r"[\s.…,:;]+$", "", s).strip()
        s = re.sub(r"^[\s.…,:;]+", "", s).strip()
        if not s:
            continue
        key = s.lower()
        if key not in seen_lower:
            seen_lower.add(key)
            cleaned_items.append(s)
    return cleaned_items


def is_header_row(col0: str, col1: str, col2: str) -> bool:
    c0 = col0.strip().lower()
    c2 = col2.strip().lower()
    return c0 == "stt" and ("label" in c2 or "mã nhãn" in c2 or "ma nhan" in c2)


def is_section_header_row(col0: str, col1: str, col2: str, col3: str, col4: str, col5: str) -> bool:
    c0 = col0.strip()
    c2 = re.sub(r"\s+", "", col2)
    if ROMAN_RE.match(c0) and not LABEL_ID_RE.match(c2):
        return True
    # Also catch merged section header where col0 is empty but col1 has "- XX NHÓM" and col2..5 empty
    if not c0 and SECTION_COUNT_RE.search(col1) and not c2 and not col3 and not col4 and not col5:
        return True
    return False


def is_continuation_row(col0: str, col1: str, col2: str, col3: str, col4: str, col5: str) -> bool:
    return (
        not col0.strip()
        and not col1.strip()
        and not col2.strip()
        and any(x.strip() for x in (col3, col4, col5))
    )


def merge_continuation_text(prev: str, addition: str, *, is_products: bool = False) -> str:
    if not addition.strip():
        return prev
    if not prev.strip():
        return addition.strip()
    p = prev.rstrip()
    a = addition.lstrip()
    if is_products:
        # Join cleanly: if previous ended with comma or open phrase, add single space
        return normalize_nfc(f"{p} {a}")
    return normalize_nfc(f"{p} {a}")


def extract_taxonomy_from_pdf(pdf_path: Path) -> tuple[dict[str, Any], dict[str, Any]]:
    """
    Parse all pages of a taxonomy PDF and return (taxonomy_dataset, audit_report).
    """
    if not pdf_path.exists():
        raise FileNotFoundError(f"PDF file not found: {pdf_path}")

    file_hash = sha256_file(pdf_path)
    extracted_at = datetime.now(timezone.utc).isoformat()

    labels: list[dict[str, Any]] = []
    section_notes: list[dict[str, Any]] = []
    overview_pages: list[int] = []
    taxonomy_pages: list[int] = []
    unparsed_rows: list[dict[str, Any]] = []
    cross_page_continuations: list[dict[str, Any]] = []
    uncertain_joins_log: list[dict[str, Any]] = []
    section_declared_counts: list[dict[str, Any]] = []

    current_section: dict[str, Any] | None = None
    found_main_header = False

    with pdfplumber.open(pdf_path) as pdf:
        total_pages = len(pdf.pages)

        for page_idx, page in enumerate(pdf.pages, start=1):
            tables = page.find_tables(
                table_settings={
                    "vertical_strategy": "lines",
                    "horizontal_strategy": "lines",
                }
            )
            if not tables:
                continue

            page_has_taxonomy = False

            for tbl_idx, table in enumerate(tables):
                if not table.rows:
                    continue

                num_cols = max(len(r.cells) for r in table.rows)
                if num_cols != 6:
                    if not found_main_header:
                        if page_idx not in overview_pages:
                            overview_pages.append(page_idx)
                    else:
                        unparsed_rows.append(
                            {
                                "page": page_idx,
                                "table_index": tbl_idx,
                                "reason": f"unexpected_column_count_{num_cols}",
                                "row_count": len(table.rows),
                            }
                        )
                    continue

                page_has_taxonomy = True

                for row_idx, row in enumerate(table.rows):
                    cells = row.cells
                    if len(cells) != 6:
                        unparsed_rows.append(
                            {
                                "page": page_idx,
                                "table_index": tbl_idx,
                                "row_index": row_idx,
                                "reason": f"row_column_count_{len(cells)}",
                            }
                        )
                        continue

                    raw_lines = [extract_cell_lines(page, c) for c in cells]

                    col0, _ = reconstruct_text_from_lines(raw_lines[0], preserve_bullets=False)
                    col1, u1 = reconstruct_text_from_lines(raw_lines[1], preserve_bullets=True)
                    col2_text, _ = reconstruct_text_from_lines(raw_lines[2], preserve_bullets=False)
                    col2_id, _ = reconstruct_text_from_lines(raw_lines[2], is_label_id=True)
                    col3, u3 = reconstruct_text_from_lines(raw_lines[3], preserve_bullets=False)
                    col4, u4 = reconstruct_text_from_lines(raw_lines[4], preserve_bullets=False)
                    col5, u5 = reconstruct_text_from_lines(raw_lines[5], preserve_bullets=True)

                    # 1. Skip completely empty rows
                    if not any([col0, col1, col2_text, col3, col4, col5]):
                        continue

                    # 2. Main table header row
                    if is_header_row(col0, col1, col2_text):
                        found_main_header = True
                        continue

                    # 3. Section header row (Roman numeral macro block)
                    if is_section_header_row(col0, col1, col2_text, col3, col4, col5):
                        found_main_header = True
                        flat_col1 = re.sub(r"\s+", " ", col1.replace("\n", " ")).strip()
                        declared_match = SECTION_COUNT_RE.search(flat_col1)
                        declared_count = int(declared_match.group(1)) if declared_match else None

                        note_parts: list[str] = []
                        if declared_match:
                            title = flat_col1[: declared_match.end()].strip()
                            trailing_note = flat_col1[declared_match.end() :].strip()
                            if trailing_note:
                                note_parts.append(trailing_note)
                        else:
                            sec_title_lines = [ln.strip() for ln in col1.split("\n") if ln.strip()]
                            title = sec_title_lines[0] if sec_title_lines else flat_col1
                            note_parts.extend(sec_title_lines[1:])

                        if col2_text.strip():
                            note_parts.append(col2_text.strip())
                        for extra_col in (col3, col4, col5):
                            if extra_col.strip():
                                note_parts.append(extra_col.strip())

                        current_section = {
                            "roman": col0.strip(),
                            "title": title,
                            "macro_category": "",  # populated from first child label
                            "note": "\n".join(note_parts).strip(),
                            "source_page": page_idx,
                            "_declared_count": declared_count,
                            "_actual_count": 0,
                        }
                        section_notes.append(current_section)
                        continue

                    # 4. Cross-page continuation row
                    if is_continuation_row(col0, col1, col2_text, col3, col4, col5):
                        if not labels:
                            unparsed_rows.append(
                                {
                                    "page": page_idx,
                                    "table_index": tbl_idx,
                                    "row_index": row_idx,
                                    "reason": "orphan_continuation_row_no_previous_label",
                                    "snippet": (col3 or col4 or col5)[:80],
                                }
                            )
                            continue

                        prev_label = labels[-1]
                        if col3.strip():
                            prev_label["canonical_name"] = merge_continuation_text(
                                prev_label["canonical_name"], col3
                            )
                        if col4.strip():
                            prev_label["representative_products_raw"] = merge_continuation_text(
                                prev_label["representative_products_raw"], col4, is_products=True
                            )
                            prev_label["representative_products"] = split_representative_products(
                                prev_label["representative_products_raw"]
                            )
                        if col5.strip():
                            prev_label["extraction_rule"] = merge_continuation_text(
                                prev_label["extraction_rule"], col5
                            )
                        if page_idx not in prev_label["source_pages"]:
                            prev_label["source_pages"].append(page_idx)

                        cross_page_continuations.append(
                            {
                                "label_id": prev_label["label_id"],
                                "continued_on_page": page_idx,
                                "fields_appended": [
                                    name
                                    for name, val in [
                                        ("canonical_name", col3),
                                        ("representative_products", col4),
                                        ("extraction_rule", col5),
                                    ]
                                    if val.strip()
                                ],
                            }
                        )
                        for field_name, u_list in [("canonical_name", u3), ("representative_products", u4), ("extraction_rule", u5)]:
                            for item in u_list:
                                uncertain_joins_log.append(
                                    {
                                        "page": page_idx,
                                        "label_id": prev_label["label_id"],
                                        "field": field_name,
                                        **item,
                                    }
                                )
                        continue

                    # 5. Standard label row
                    if not col2_id:
                        unparsed_rows.append(
                            {
                                "page": page_idx,
                                "table_index": tbl_idx,
                                "row_index": row_idx,
                                "reason": "missing_label_id",
                                "stt_raw": col0,
                                "macro_raw": col1,
                                "canonical_raw": col3,
                            }
                        )
                        continue

                    warnings: list[str] = []
                    if not LABEL_ID_RE.match(col2_id):
                        warnings.append(f"malformed_label_id:{col2_id}")
                    if not col0.strip():
                        warnings.append("missing_stt")
                    if not col1.strip():
                        warnings.append("missing_macro_category")
                    if not col3.strip():
                        warnings.append("missing_canonical_name")
                    if not col4.strip():
                        warnings.append("missing_representative_products")
                    if not col5.strip():
                        warnings.append("missing_extraction_rule")

                    macro_raw = re.sub(r"\s+", " ", col1.replace("\n", " ")).strip()
                    rep_products = split_representative_products(col4)

                    label_record: dict[str, Any] = {
                        "label_id": col2_id,
                        "stt_raw": col0.strip(),
                        "macro_category": macro_raw,
                        "macro_category_raw": macro_raw,
                        "canonical_name": col3.strip(),
                        "representative_products": rep_products,
                        "representative_products_raw": col4.strip(),
                        "extraction_rule": col5.strip(),
                        "source_pages": [page_idx],
                        "section_roman": current_section["roman"] if current_section else "",
                    }
                    if warnings:
                        label_record["parse_warnings"] = warnings

                    labels.append(label_record)

                    if current_section is not None:
                        current_section["_actual_count"] += 1
                        if not current_section["macro_category"] and macro_raw:
                            current_section["macro_category"] = macro_raw

                    for field_name, u_list in [
                        ("macro_category", u1),
                        ("canonical_name", u3),
                        ("representative_products", u4),
                        ("extraction_rule", u5),
                    ]:
                        for item in u_list:
                            uncertain_joins_log.append(
                                {
                                    "page": page_idx,
                                    "label_id": col2_id,
                                    "field": field_name,
                                    **item,
                                }
                            )

            if page_has_taxonomy and page_idx not in taxonomy_pages:
                taxonomy_pages.append(page_idx)

    # Normalize macro_category display casing using majority canonical form (while preserving macro_category_raw verbatim!)
    macro_groups: dict[str, Counter[str]] = defaultdict(Counter)
    for lbl in labels:
        raw = lbl["macro_category_raw"]
        if raw:
            macro_groups[raw.lower()][raw] += 1

    macro_casing_variants: list[dict[str, Any]] = []
    canonical_macro_map: dict[str, str] = {}
    for low, counter in macro_groups.items():
        best_form = counter.most_common(1)[0][0]
        canonical_macro_map[low] = best_form
        if len(counter) > 1:
            macro_casing_variants.append(
                {
                    "normalized_to": best_form,
                    "variants": dict(counter),
                }
            )

    for lbl in labels:
        raw = lbl["macro_category_raw"]
        if raw and raw.lower() in canonical_macro_map:
            norm_macro = canonical_macro_map[raw.lower()]
            if norm_macro != raw:
                lbl["macro_category"] = norm_macro
                lbl.setdefault("parse_warnings", []).append(f"macro_casing_variant:{raw}->{norm_macro}")

    # Finalize section notes & declared vs actual counts
    clean_section_notes: list[dict[str, Any]] = []
    roman_counter: Counter[str] = Counter()
    for sec in section_notes:
        roman_counter[sec["roman"]] += 1
        declared = sec.pop("_declared_count")
        actual = sec.pop("_actual_count")
        if sec["macro_category"] and sec["macro_category"].lower() in canonical_macro_map:
            sec["macro_category"] = canonical_macro_map[sec["macro_category"].lower()]
        clean_section_notes.append(sec)
        section_declared_counts.append(
            {
                "roman": sec["roman"],
                "title": sec["title"],
                "source_page": sec["source_page"],
                "declared_count": declared,
                "actual_parsed_count": actual,
                "matches_declared": (declared == actual) if declared is not None else None,
            }
        )

    # Build Audit Report
    label_id_counts = Counter(lbl["label_id"] for lbl in labels)
    duplicate_label_ids = {k: v for k, v in label_id_counts.items() if v > 1}

    stt_to_labels: dict[str, list[str]] = defaultdict(list)
    for lbl in labels:
        if lbl["stt_raw"]:
            stt_to_labels[lbl["stt_raw"]].append(lbl["label_id"])

    duplicate_stts = {k: v for k, v in stt_to_labels.items() if len(v) > 1}
    suffixed_stts = [
        {"stt_raw": lbl["stt_raw"], "label_id": lbl["label_id"], "pages": lbl["source_pages"]}
        for lbl in labels
        if SUFFIXED_STT_RE.match(lbl["stt_raw"])
    ]
    missing_stt = [
        {"label_id": lbl["label_id"], "pages": lbl["source_pages"]}
        for lbl in labels
        if not lbl["stt_raw"]
    ]
    missing_canonical_name = [
        {"label_id": lbl["label_id"], "stt_raw": lbl["stt_raw"], "pages": lbl["source_pages"]}
        for lbl in labels
        if not lbl["canonical_name"]
    ]
    missing_extraction_rule = [
        {"label_id": lbl["label_id"], "stt_raw": lbl["stt_raw"], "pages": lbl["source_pages"]}
        for lbl in labels
        if not lbl["extraction_rule"]
    ]
    missing_representative_products = [
        {"label_id": lbl["label_id"], "stt_raw": lbl["stt_raw"], "pages": lbl["source_pages"]}
        for lbl in labels
        if not lbl["representative_products"]
    ]
    malformed_label_ids = [
        {"label_id": lbl["label_id"], "pages": lbl["source_pages"]}
        for lbl in labels
        if not LABEL_ID_RE.match(lbl["label_id"])
    ]
    duplicate_roman_sections = {k: v for k, v in roman_counter.items() if v > 1}

    taxonomy_dataset: dict[str, Any] = {
        "schema_version": SCHEMA_VERSION,
        "source_metadata": {
            "source_file": pdf_path.name,
            "source_sha256": file_hash,
            "extracted_at": extracted_at,
            "total_pages": total_pages,
            "parser_version": PARSER_VERSION,
            "is_synthetic_sample": False,
        },
        "section_notes": clean_section_notes,
        "labels": labels,
    }

    audit_report: dict[str, Any] = {
        "audit_version": PARSER_VERSION,
        "generated_at": extracted_at,
        "source_file": pdf_path.name,
        "source_sha256": file_hash,
        "verification_status": "NEEDS_HUMAN_SPOT_CHECK",
        "verification_note": (
            "Parser output must be spot-checked against the source PDF pages, especially "
            "rows with missing fields, cross-page continuations, section count mismatches, "
            "and uncertain line joins."
        ),
        "summary": {
            "total_pages": total_pages,
            "overview_pages": overview_pages,
            "taxonomy_pages_range": [min(taxonomy_pages), max(taxonomy_pages)] if taxonomy_pages else [],
            "total_labels_parsed": len(labels),
            "unique_label_ids": len(label_id_counts),
            "duplicate_label_id_count": len(duplicate_label_ids),
            "section_count": len(clean_section_notes),
            "cross_page_continuation_count": len(cross_page_continuations),
            "unparsed_row_count": len(unparsed_rows),
            "missing_stt_count": len(missing_stt),
            "duplicate_stt_count": len(duplicate_stts),
            "suffixed_stt_count": len(suffixed_stts),
            "missing_canonical_name_count": len(missing_canonical_name),
            "missing_extraction_rule_count": len(missing_extraction_rule),
            "missing_representative_products_count": len(missing_representative_products),
            "malformed_label_id_count": len(malformed_label_ids),
            "macro_casing_variant_count": len(macro_casing_variants),
            "uncertain_line_join_count": len(uncertain_joins_log),
        },
        "checks": {
            "duplicate_label_ids": duplicate_label_ids,
            "malformed_label_ids": malformed_label_ids,
            "duplicate_roman_sections": duplicate_roman_sections,
            "section_declared_vs_actual": section_declared_counts,
            "cross_page_continuations": cross_page_continuations,
            "missing_stt": missing_stt,
            "duplicate_stts": duplicate_stts,
            "suffixed_stts": suffixed_stts,
            "missing_canonical_name": missing_canonical_name,
            "missing_extraction_rule": missing_extraction_rule,
            "missing_representative_products": missing_representative_products,
            "macro_casing_variants": macro_casing_variants,
            "uncertain_line_joins": uncertain_joins_log,
            "unparsed_rows": unparsed_rows,
        },
    }

    return taxonomy_dataset, audit_report


def render_audit_markdown(audit: dict[str, Any]) -> str:
    s = audit["summary"]
    c = audit["checks"]
    lines = [
        f"# Taxonomy Extraction Audit Report — {audit['source_file']}",
        "",
        f"- **Generated at:** {audit['generated_at']}",
        f"- **Source SHA-256:** `{audit['source_sha256']}`",
        f"- **Status:** `{audit['verification_status']}`",
        f"- **Note:** {audit['verification_note']}",
        "",
        "## Summary Metrics",
        "| Metric | Value |",
        "|---|---|",
        f"| Total PDF Pages | {s['total_pages']} |",
        f"| Overview Pages (skipped) | {s['overview_pages']} |",
        f"| Taxonomy Page Range | {s['taxonomy_pages_range']} |",
        f"| Total Labels Parsed | {s['total_labels_parsed']} |",
        f"| Unique Label IDs | {s['unique_label_ids']} |",
        f"| Duplicate Label IDs | {s['duplicate_label_id_count']} |",
        f"| Sections Parsed | {s['section_count']} |",
        f"| Cross-Page Continuations | {s['cross_page_continuation_count']} |",
        f"| Unparsed Rows | {s['unparsed_row_count']} |",
        f"| Missing STT | {s['missing_stt_count']} |",
        f"| Duplicate STTs | {s['duplicate_stt_count']} |",
        f"| Suffixed STTs | {s['suffixed_stt_count']} |",
        f"| Missing Canonical Name | {s['missing_canonical_name_count']} |",
        f"| Missing Extraction Rule | {s['missing_extraction_rule_count']} |",
        f"| Missing Representative Products | {s['missing_representative_products_count']} |",
        f"| Malformed Label IDs | {s['malformed_label_id_count']} |",
        f"| Macro Casing Variants | {s['macro_casing_variant_count']} |",
        f"| Uncertain Line Joins | {s['uncertain_line_join_count']} |",
        "",
        "## Section Declared vs Actual Group Counts",
        "| Roman | Page | Title | Declared | Parsed | Match? |",
        "|---|---:|---|---:|---:|---|",
    ]
    for sec in c["section_declared_vs_actual"]:
        match_str = "YES" if sec["matches_declared"] is True else ("DIFF" if sec["matches_declared"] is False else "N/A")
        lines.append(
            f"| {sec['roman']} | {sec['source_page']} | {sec['title']} | {sec['declared_count']} | {sec['actual_parsed_count']} | {match_str} |"
        )

    def add_section(title: str, items: Any) -> None:
        lines.append("")
        lines.append(f"## {title}")
        if not items:
            lines.append("- None")
        else:
            lines.append("```json")
            lines.append(json.dumps(items, ensure_ascii=False, indent=2))
            lines.append("```")

    add_section("Duplicate Label IDs", c["duplicate_label_ids"])
    add_section("Duplicate Roman Sections (Source PDF Typo Check)", c["duplicate_roman_sections"])
    add_section("Cross-Page Continuations", c["cross_page_continuations"])
    add_section("Missing Canonical Name", c["missing_canonical_name"])
    add_section("Missing Extraction Rule", c["missing_extraction_rule"])
    add_section("Missing Representative Products", c["missing_representative_products"])
    add_section("Missing STT", c["missing_stt"])
    add_section("Duplicate STTs", c["duplicate_stts"])
    add_section("Suffixed STTs", c["suffixed_stts"])
    add_section("Macro Casing Variants", c["macro_casing_variants"])
    add_section("Uncertain Line Joins", c["uncertain_line_joins"])
    add_section("Unparsed Rows", c["unparsed_rows"])

    return "\n".join(lines) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Offline PDF taxonomy extractor & auditor for Product Label Lookup."
    )
    parser.add_argument("-i", "--input", required=True, help="Path to input taxonomy PDF.")
    parser.add_argument("-o", "--output", required=True, help="Path to output taxonomy JSON.")
    parser.add_argument(
        "-a",
        "--audit",
        default=None,
        help="Path to output audit report JSON (default: <output>.audit.json).",
    )
    parser.add_argument(
        "--audit-md",
        default=None,
        help="Optional path to output human-readable Markdown audit report.",
    )
    args = parser.parse_args(argv)

    pdf_path = Path(args.input).resolve()
    out_path = Path(args.output).resolve()
    audit_path = Path(args.audit).resolve() if args.audit else out_path.with_suffix(".audit.json")

    taxonomy, audit = extract_taxonomy_from_pdf(pdf_path)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("w", encoding="utf-8") as f:
        json.dump(taxonomy, f, ensure_ascii=False, indent=2)

    audit_path.parent.mkdir(parents=True, exist_ok=True)
    with audit_path.open("w", encoding="utf-8") as f:
        json.dump(audit, f, ensure_ascii=False, indent=2)

    if args.audit_md:
        md_path = Path(args.audit_md).resolve()
        md_path.parent.mkdir(parents=True, exist_ok=True)
        md_path.write_text(render_audit_markdown(audit), encoding="utf-8")

    s = audit["summary"]
    print(f"[OK] Extracted {s['total_labels_parsed']} labels ({s['unique_label_ids']} unique IDs) from {s['total_pages']} pages.")
    print(f"[INFO] Output JSON : {out_path}")
    print(f"[INFO] Audit JSON  : {audit_path}")
    if args.audit_md:
        print(f"[INFO] Audit MD    : {Path(args.audit_md).resolve()}")
    if s["duplicate_label_id_count"] or s["unparsed_row_count"] or s["malformed_label_id_count"]:
        print(
            f"[WARN] Attention needed: dup_ids={s['duplicate_label_id_count']}, "
            f"unparsed_rows={s['unparsed_row_count']}, malformed_ids={s['malformed_label_id_count']}"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
