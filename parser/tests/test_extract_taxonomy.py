"""
Unit & integration tests for parser/extract_taxonomy.py.
Uses 100% synthetic test fixtures (ZERO proprietary/internal data).
"""

from __future__ import annotations

import json
from pathlib import Path

import pymupdf
import pytest

from parser.extract_taxonomy import (
    extract_taxonomy_from_pdf,
    main,
    reconstruct_text_from_lines,
    render_audit_markdown,
    split_representative_products,
)


def test_reconstruct_label_id_removes_mid_word_wraps():
    text, uncertain = reconstruct_text_from_lines(
        ["SAMPLE_LONG_CATEGO", "RY_ITEM "], is_label_id=True
    )
    assert text == "SAMPLE_LONG_CATEGORY_ITEM"
    assert uncertain == []


def test_reconstruct_prose_distinguishes_mid_word_vs_word_boundary_wraps():
    # Trailing space => word boundary; no trailing space => mid-word join
    lines = ["Nước ", "khoán", "g / ", "suối "]
    text, uncertain = reconstruct_text_from_lines(lines)
    assert text == "Nước khoáng / suối"
    assert uncertain == []


def test_reconstruct_prose_preserves_bullets():
    lines = ["• Nhóm A ", "ưu tiên ", "• Nhóm B ", "loại trừ "]
    text, _ = reconstruct_text_from_lines(lines, preserve_bullets=True)
    assert "• Nhóm A ưu tiên" in text
    assert "\n• Nhóm B loại trừ" in text


def test_split_representative_products_handles_decimals_parens_and_ellipsis():
    raw = "Xăng E5, dầu DO 0,05S-II, DO 0,001S-V, Trứng (gà, vịt), bánh quy..."
    items = split_representative_products(raw)
    assert items == [
        "Xăng E5",
        "dầu DO 0,05S-II",
        "DO 0,001S-V",
        "Trứng (gà, vịt)",
        "bánh quy",
    ]


def _draw_table_page(
    doc: pymupdf.Document,
    rows: list[list[str]],
    col_widths: list[float],
    start_y: float = 50.0,
    row_height: float = 48.0,
) -> None:
    page = doc.new_page(width=595, height=842)
    x_positions = [40.0]
    for w in col_widths:
        x_positions.append(x_positions[-1] + w)

    y = start_y
    for row in rows:
        # Draw horizontal top border & vertical cell borders
        for c_idx, cell_text in enumerate(row):
            rect = pymupdf.Rect(x_positions[c_idx], y, x_positions[c_idx + 1], y + row_height)
            page.draw_rect(rect, color=(0, 0, 0), width=0.8)
            if cell_text:
                inner = pymupdf.Rect(rect.x0 + 3, rect.y0 + 3, rect.x1 - 3, rect.y1 - 3)
                page.insert_textbox(inner, cell_text, fontsize=8, fontname="helv")
        y += row_height


def test_extract_synthetic_multipage_pdf_end_to_end(tmp_path: Path):
    """
    Build a 3-page synthetic PDF covering:
    - Page 1: 3-column overview table (must be skipped & logged as overview_pages)
    - Page 2: 6-column taxonomy table with header, section row, wrapped Label ID,
              duplicate STT, suffixed STT, empty STT, missing canonical/rule,
              and a row that continues onto Page 3.
    - Page 3: Continuation row + second section + final label.
    """
    pdf_path = tmp_path / "synthetic_taxonomy.pdf"
    doc = pymupdf.open()

    # Page 1: 3-col overview
    _draw_table_page(
        doc,
        [
            ["STT", "Category", "Overview"],
            ["1", "Drinks", "Tea, Coffee"],
        ],
        [40, 140, 320],
    )

    # Page 2: 6-col main taxonomy
    col_w = [35, 75, 115, 75, 115, 100]
    _draw_table_page(
        doc,
        [
            ["STT", "Nganh Lon", "Ma Nhan (Label ID)", "Ten Nhom", "Mat Hang Tieu Bieu", "Quy Tac"],
            ["I", "DRINKS - 4 NHOM Match uu tien (1)->(4)", "", "", "", ""],
            ["1", "Drinks", "SYN_COFFEE", "Coffee", "Iced coffee, Latte, Espresso...", "Uu tien (1): coffee shop."],
            ["1A", "Drinks", "SYN_TEA_MILK", "Milk Tea", "Bubble tea, matcha latte", ""],
            ["", "Drinks", "SYN_WATER", "", "Mineral water 0,5L, spring water", "Water only."],
            ["2", "drinks", "SYN_VERY_LONG_LABEL_NAME_WRAP", "Juice", "Orange juice, apple,", "Fresh juice only;"],
        ],
        col_w,
        row_height=56.0,
    )

    # Page 3: continuation row + duplicate STT + second section
    _draw_table_page(
        doc,
        [
            ["", "", "", "", "mango juice, guava", "exclude soda."],
            ["II", "SNACKS - 1 NHOM", "", "", "", ""],
            ["2", "Snacks", "SYN_CHIPS", "Chips", "Potato chips, corn chips", "Dry snacks."],
        ],
        col_w,
        row_height=56.0,
    )

    doc.save(pdf_path)
    doc.close()

    taxonomy, audit = extract_taxonomy_from_pdf(pdf_path)

    assert taxonomy["schema_version"] == "1.0.0"
    assert taxonomy["source_metadata"]["total_pages"] == 3
    assert audit["summary"]["overview_pages"] == [1]
    assert audit["summary"]["total_labels_parsed"] == 5
    assert audit["summary"]["unique_label_ids"] == 5
    assert audit["summary"]["duplicate_label_id_count"] == 0
    assert audit["summary"]["cross_page_continuation_count"] == 1
    assert audit["summary"]["missing_stt_count"] == 1
    assert audit["summary"]["duplicate_stt_count"] == 1  # STT "2" appears twice
    assert audit["summary"]["suffixed_stt_count"] == 1  # STT "1A"
    assert audit["summary"]["missing_canonical_name_count"] == 1  # SYN_WATER
    assert audit["summary"]["missing_extraction_rule_count"] == 1  # SYN_TEA_MILK
    assert audit["summary"]["macro_casing_variant_count"] == 1  # "drinks" -> "Drinks"
    assert audit["verification_status"] == "NEEDS_HUMAN_SPOT_CHECK"

    by_id = {lbl["label_id"]: lbl for lbl in taxonomy["labels"]}
    assert set(by_id.keys()) == {
        "SYN_COFFEE",
        "SYN_TEA_MILK",
        "SYN_WATER",
        "SYN_VERY_LONG_LABEL_NAME_WRAP",
        "SYN_CHIPS",
    }

    # Verify cross-page continuation merged products, rule, and source_pages=[2, 3]
    juice = by_id["SYN_VERY_LONG_LABEL_NAME_WRAP"]
    assert juice["source_pages"] == [2, 3]
    assert "mango juice" in juice["representative_products"]
    assert "exclude soda." in juice["extraction_rule"]
    assert juice["macro_category"] == "Drinks"
    assert juice["macro_category_raw"] == "drinks"

    # Verify decimal comma preserved (not split)
    water = by_id["SYN_WATER"]
    assert "Mineral water 0,5L" in water["representative_products"]
    assert water["canonical_name"] == ""  # Never fabricated!

    # Verify missing rule never fabricated
    assert by_id["SYN_TEA_MILK"]["extraction_rule"] == ""

    # Verify section notes split cleanly
    assert len(taxonomy["section_notes"]) == 2
    assert taxonomy["section_notes"][0]["roman"] == "I"
    assert "Match uu tien" in taxonomy["section_notes"][0]["note"]

    # Verify CLI & Markdown rendering
    out_json = tmp_path / "out.json"
    out_audit = tmp_path / "audit.json"
    out_md = tmp_path / "audit.md"
    rc = main(["--input", str(pdf_path), "--output", str(out_json), "--audit", str(out_audit), "--audit-md", str(out_md)])
    assert rc == 0
    assert json.loads(out_json.read_text(encoding="utf-8"))["labels"][0]["label_id"] == "SYN_COFFEE"
    md_text = render_audit_markdown(audit)
    assert "NEEDS_HUMAN_SPOT_CHECK" in md_text
    assert out_md.exists()
