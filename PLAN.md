# PLAN.md — Product Label Lookup

## 1. Goal & Scope
Build a **privacy-first, offline-capable Product Label Lookup web application** for data analysts to search product names against a multi-page product taxonomy, inspect similarity scores and verbatim extraction rules, compare competing labels, view source PDF pages locally, log labeling decisions/proposed rules, and export clean CSV/Excel/JSON backups.

**Core Principles:**
- **Decision-support, never auto-labeling:** Surface candidate reference products, separate lexical similarity (0–100) from rule cues (priority/exclusions), never claim similarity as probability, and always require human selection or explicit "Chưa xác định".
- **Zero data leakage:** No backend, no external AI APIs, no analytics, no external CDN assets. Real PDF/JSON/case data remain strictly local in browser IndexedDB (`local_data/` gitignored). Deployed static site ships **only** application code and a 100% synthetic sample dataset.
- **Original data integrity:** Preserve source taxonomy text verbatim; keep user-added aliases/verbatims strictly separate from source taxonomy records.

---

## 2. Milestones & Acceptance Criteria

### Milestone 1 — Workspace, Privacy Guardrails & PDF Inspection (Phase 0)
- [x] Inspect local toolchains (Python 3.12 venv, Node 25, npm, Git).
- [x] Locate local PDF input and inspect full 38-page table layout, section headers, mid-word wraps, cross-page rows, empty/duplicate/suffixed STTs, and empty cells.
- [x] Configure strict `.gitignore` blocking all PDFs, local taxonomy JSONs, audit reports, and private fixtures before any commit.
- [x] Scaffold repository layout (`parser/`, `frontend/`, `e2e/`).

### Milestone 2 — Offline PDF Taxonomy Parser & Audit Report (Phase A)
- [ ] Implement `parser/extract_taxonomy.py` with CLI (`--input`, `--output`, `--audit`, `--audit-md`).
- [ ] Accurately reconstruct character-wrapped words & Label IDs using PDF glyph trailing-space geometry.
- [ ] Handle multi-page tables, overview pages vs taxonomy pages, Roman section headers & section-level rules, cross-page continuations (`source_pages[]`), empty/duplicate/suffixed STTs, and missing fields without fabricating or altering rules.
- [ ] Generate comprehensive audit report checking: uniqueness of `label_id`, declared vs actual section group counts, missing fields, duplicate/suffixed/missing STTs, macro casing variants, cross-page merges, and uncertain line joins.
- [ ] Run parser on local 38-page PDF (output strictly in gitignored `local_data/`) and manually spot-check audit anomalies against source PDF pages.
- [ ] Write Python unit tests in `parser/tests/test_extract_taxonomy.py` using synthetic PDF/mock tables (no internal data).

**Acceptance Criteria:**
- `pytest` passes 100%.
- All `label_id` values are unique and valid `UPPER_SNAKE_CASE`.
- Zero fabricated rules or canonical names; every anomaly is surfaced in the audit report.

### Milestone 3 — Browser Search Engine (Phase B)
- [ ] Implement `normalize.ts`: Unicode NFC, Vietnamese diacritic stripping, punctuation/whitespace normalization, POS abbreviation expansion, packaging/unit extraction, and conservative OCR error fixes while preserving original input.
- [ ] Implement `similarity.ts`: multi-signal scoring combining exact phrase match, token overlap (diacritic-aware + accent-insensitive), fuzzy token Levenshtein similarity, character 3-gram Jaccard/Dice similarity, and bounded full-string edit similarity (strictly `[0, 100]`).
- [ ] Implement `rules.ts`: non-mutating rule cue extractor (priority rank, exclusion/redirect warnings, single-word guards, context-required cues, brand hints, missing-rule warnings) kept strictly separate from similarity score.
- [ ] Implement `searchEngine.ts`: product-level matching aggregated by `label_id` (returning both per-product evidence and label-level ranking), optional brand/store/macro context, tie/ambiguity verification flags, and clean `SearchEngine` + `SemanticScorer` interface for future local Vietnamese embeddings.

**Acceptance Criteria:**
- Score strictly bounded `[0, 100]` and never labeled as probability.
- Every result includes explicit Vietnamese match reasons and rule cues.
- Ambiguous/short inputs or close ties trigger `needsVerification = true`.

### Milestone 4 — Vietnamese Desktop-Optimized UI (Phase C)
- [ ] Local-only IndexedDB persistence (`db.ts`) for imported taxonomy JSON, local PDF blob, user aliases (separated from original taxonomy), labeling cases, and UI preferences, plus **Delete All Data** action.
- [ ] Top bar with clear local-only privacy indicator ("100% cục bộ — chưa tải lên mạng"), Import JSON, Import PDF, Load Synthetic Sample, Backup/Restore JSON, and Wipe Data.
- [ ] Fast keyboard-first search workspace (`/` focus search, `↑/↓` navigate results, `Enter` open detail, `C` toggle compare, `L` log case, `Esc` close modals).
- [ ] Instant search bar with optional Brand/Store context, Macro Category filter, and adjustable Similarity Threshold slider.
- [ ] Top 5–10 result cards showing best matched product, per-product & label similarity score, Label ID, canonical name, match reasons, rule cues, and verification status badge.
- [ ] Detail panel showing all original reference products, user-added aliases (clearly tagged & editable without mutating original taxonomy), verbatim extraction rule, section-level notes, source PDF page buttons opening local `pdfjs-dist` modal directly at the exact page.
- [ ] Side-by-side comparison drawer for 2–3 competing labels.
- [ ] Case logging modal + Case History tab: manual label selection or "Chưa xác định", original product name, reason, current rule, proposed rule/brand note, date, review status (`Chưa review` / `Đã review`), edit/delete, UTF-8 CSV & Excel (`.xlsx`) export.

**Acceptance Criteria:**
- Responsive desktop-first Vietnamese UI with zero external network calls (zero Google Fonts, CDNs, analytics, or backend APIs).
- Importing local PDF opens exact `source_pages` in-browser.

### Milestone 5 — Automated Testing, Synthetic Benchmark & Security Audit (Phase D)
- [ ] Unit tests (`vitest`): normalization, exact/fuzzy/accent-insensitive/OCR match, tie handling, missing data, score bounds `[0, 100]`, rule conflict detection, alias separation, IndexedDB persistence, and CSV/Excel/JSON export-import roundtrip.
- [ ] Independent synthetic benchmark (`syntheticBenchmark.test.ts`): easy, abbreviated, no-diacritics, OCR-corrupted, keyword-collision, and out-of-taxonomy cases; compute & report Recall@3, Recall@5, and MRR (explicitly labeled synthetic).
- [ ] Local gitignored private test fixture (`local_data/private_edge_cases.json` + conditional test) verifying real PDF edge cases locally without leaking to repo/CI.
- [ ] Production build check (`npm run build`), bundle string scan confirming zero internal data leakage, and Playwright / real-browser E2E test covering import, search, detail + PDF page open, compare, select label, create case, export Excel/CSV, reload persistence, and wipe data, plus zero outbound data network requests.

### Milestone 6 — Static Hosting Deployment & Live Verification (Phase E)
- [ ] Check available static HTTPS hosting options (GitHub Pages / equivalent) without creating paid services or exposing internal data.
- [ ] Deploy generic app with synthetic sample dataset only.
- [ ] Verify live HTTPS URL in browser (import, search, detail, case log, export, zero outbound API calls, zero internal taxonomy strings in deployed bundle).
- [ ] Write complete `README.md` (setup, parser CLI, local import workflow, UI guide, testing, build, deploy, backup, security & limitations).

---

## 3. Execution Checklist
- [x] Phase 0: Environment check, PDF inspection, `.gitignore`, project scaffold
- [x] Phase A: `extract_taxonomy.py` + local PDF extraction & audit + parser tests (5/5 passed)
- [x] Phase B: Browser search engine (`normalize`, `similarity`, `rules`, `searchEngine`)
- [x] Phase C: Vietnamese React UI + IndexedDB + PDF viewer + Compare + Case History + Excel/CSV/JSON
- [x] Phase D: Unit tests, synthetic benchmark (Recall@3/5, MRR), local private fixture test (19/19 Vitest passed), E2E browser test (Playwright passed), bundle/network security check (0 leaks, 0 outbound requests)
- [x] Phase E: Deploy generic app, verify live URL (`https://binhg05.github.io/product-label-lookup/`), complete `README.md` and final report
