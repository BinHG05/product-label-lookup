# Product Label Lookup — Công cụ Tra cứu & Đối chiếu Nhãn Sản Phẩm (100% Cục bộ)

Ứng dụng web tĩnh (React + TypeScript + Vite) kết hợp bộ parser PDF offline (Python) hỗ trợ chuyên viên dữ liệu tra cứu tên sản phẩm trên hóa đơn so với bảng taxonomy chuẩn.

> **Nguyên tắc cốt lõi:**
> - **Hỗ trợ ra quyết định, KHÔNG tự động gán nhãn:** Luôn hiển thị sản phẩm tiêu biểu gần nhất, điểm tương đồng tên (`0–100` — **không phải xác suất đúng nhãn**), bằng chứng quy tắc bóc tách nguyên văn và cảnh báo xác minh để con người tự quyết định hoặc đánh dấu `Chưa xác định`.
> - **Bảo mật 100% cục bộ (Zero Server / Zero Upload):** Không có backend, không gọi AI API, không dùng font/CDN/analytics bên ngoài. Toàn bộ taxonomy JSON, file PDF nguồn, alias bổ sung và lịch sử case chỉ lưu trong **IndexedDB của trình duyệt người dùng**, có nút xóa sạch dữ liệu.
> - **Bản website deploy công khai** chỉ chứa mã nguồn ứng dụng và bộ dữ liệu mẫu tổng hợp (`DEMO_*`), tuyệt đối không chứa tài liệu hoặc taxonomy nội bộ.

---

## 1. Cấu trúc thư mục

```text
Auto_Lable/
├── .gitignore                        # Chặn tuyệt đối *.pdf, local_data/, audit_report, taxonomy thật
├── PLAN.md                           # Kế hoạch thực thi, milestones & checklist
├── README.md                         # Tài liệu hướng dẫn cài đặt, sử dụng, kiểm thử & deploy
├── requirements.txt                  # Phụ thuộc Python cho bộ parser offline
├── parser/
│   ├── __init__.py
│   ├── extract_taxonomy.py           # CLI parse PDF nhiều trang -> JSON chuẩn + Audit Report
│   └── tests/
│       └── test_extract_taxonomy.py  # Unit/integration tests bằng PDF tổng hợp (pytest)
├── frontend/
│   ├── package.json
│   ├── vite.config.ts
│   ├── playwright.config.ts
│   ├── e2e/                          # Playwright E2E tests + synthetic fixtures
│   └── src/
│       ├── types/taxonomy.ts         # Schema taxonomy, case log & SearchEngine/SemanticScorer interface
│       ├── engine/                   # Bộ tìm kiếm chạy trong trình duyệt
│       │   ├── normalize.ts          # Unicode NFC, không dấu, viết tắt POS, tách đơn vị, sửa lỗi OCR
│       │   ├── similarity.ts         # Exact/phrase, token overlap, Levenshtein fuzzy, char n-gram [0-100]
│       │   ├── rules.ts              # Phân tích ưu tiên/loại trừ/chuyển hướng (không sửa quy tắc gốc)
│       │   └── searchEngine.ts       # LexicalSearchEngine (sẵn hook cho embedding tiếng Việt local sau này)
│       ├── storage/db.ts             # IndexedDB (taxonomy, PDF blob, aliases, cases, clearAllData)
│       ├── data/sampleTaxonomy.ts    # Bộ dữ liệu mẫu tổng hợp (16 nhãn DEMO_*, không có dữ liệu nội bộ)
│       ├── utils/export.ts           # Validate JSON, xuất CSV UTF-8 BOM, Excel .xlsx, Backup/Restore JSON
│       ├── components/               # TopBar, SearchBar, ResultList, DetailPanel, PdfViewerModal, CompareDrawer, CaseFormModal, CaseHistoryView
│       └── __tests__/                # Vitest unit tests, synthetic benchmark (Recall@3/5, MRR) & local private runner
└── local_data/                       # (GITIGNORED) Nơi chứa file PDF/JSON thật & audit report trên máy cá nhân
```

---

## 2. Cài đặt môi trường cục bộ

### Yêu cầu
- **Python 3.11 / 3.12+** (khuyến nghị tạo virtual environment `.venv`)
- **Node.js 20+** và `npm`

### Cài đặt Python (Parser offline)
```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
```

### Cài đặt Frontend
```powershell
cd frontend
npm install
```

---

## 3. Chạy bộ Parser PDF offline (`extract_taxonomy.py`)

Chạy trên máy cá nhân với file PDF taxonomy của bạn (luôn xuất ra thư mục `local_data/` đã được `.gitignore` chặn):

```powershell
.\.venv\Scripts\python.exe parser\extract_taxonomy.py `
  --input "ĐƯỜNG_DẪN\TỚI\FILE_TAXONOMY.pdf" `
  --output "local_data\taxonomy_real.json" `
  --audit "local_data\audit_report.json" `
  --audit-md "local_data\audit_report.md"
```

### Những gì parser tự xử lý & kiểm chứng
- Bỏ qua bảng tóm tắt đầu tài liệu (ví dụ trang 1–3) và ghi nhận trong `overview_pages`.
- Khôi phục chính xác **Label ID và từ tiếng Việt bị ngắt dòng giữa từ** dựa trên tọa độ ký tự và khoảng trắng cuối dòng trong luồng PDF.
- Gộp các **hàng bị tách nối sang trang sau** và lưu đầy đủ `source_pages[]` (ví dụ `[16, 17]`).
- Giữ `label_id` làm khóa định danh duy nhất (không dùng `STT`, xử lý an toàn STT trống, STT trùng, STT có hậu tố như `8A`, `66A`).
- Không cắt nhầm số thập phân tiếng Việt (ví dụ `0,05S-II`).
- **Tuyệt đối không tự bịa** `canonical_name` hay `extraction_rule` bị trống; ghi nhận rõ mọi trường thiếu, lệch số lượng nhóm khai báo, trùng số La Mã và biến thể viết hoa/thường trong `audit_report.md` để bạn đối chiếu thủ công với PDF.

---

## 4. Hướng dẫn nạp dữ liệu local & sử dụng trên Web

1. Mở ứng dụng (chạy local `cd frontend; npm run dev` hoặc truy cập bản web tĩnh đã deploy).
2. Kiểm tra huy hiệu góc trên bên trái: **100% cục bộ — chưa tải lên mạng**.
3. Bấm **Import JSON** → chọn file `local_data\taxonomy_real.json` từ máy cá nhân.
4. Bấm **Import PDF** → chọn file PDF gốc từ máy cá nhân để bật tính năng mở đúng trang nguồn ngay trong trình duyệt (dùng `pdfjs-dist` đóng gói cục bộ).
5. **Tra cứu nhanh bằng bàn phím**:
   - `/` — nhảy nhanh vào ô tìm kiếm.
   - `↑` / `↓` — di chuyển giữa các nhãn kết quả (Top 5–10).
   - `C` — thêm/bỏ nhãn đang chọn vào chế độ **So sánh** (tối đa 3 nhãn cạnh tranh song song).
   - `L` — mở form **Ghi nhận case & Đề xuất quy tắc** cho nhãn đang chọn.
   - `Esc` — đóng hộp thoại/trình xem PDF.
6. **Thêm Alias/Verbatim cục bộ**: Trong panel chi tiết, bạn có thể bổ sung các biến thể tên trên hóa đơn. Các alias này lưu riêng (`origin: "user_alias"`), gắn nhãn màu tím để phân biệt và **không bao giờ sửa hay ghi đè taxonomy gốc**.
7. **Ghi case & Xuất báo cáo**:
   - Chọn nhãn thủ công hoặc tích **Chưa xác định nhãn**, điền lý do, quy tắc/brand đề xuất, ngày và trạng thái (`Chưa review` / `Đã review`).
   - Sang tab **Lịch sử & Đề xuất quy tắc** để lọc, sửa, đổi trạng thái review, xóa case hoặc bấm **Xuất Excel (.xlsx)** / **Xuất CSV UTF-8**.
8. **Backup, Restore & Xóa dữ liệu**:
   - Bấm **Backup** để tải file JSON sao lưu toàn bộ taxonomy + alias bổ sung + lịch sử case về máy.
   - Bấm **Restore** để khôi phục trên máy/trình duyệt khác.
   - Bấm **Xóa dữ liệu** để xóa sạch toàn bộ IndexedDB của trình duyệt ngay lập tức.

---

## 5. Kiểm thử (Testing)

### Unit tests Python parser
```powershell
.\.venv\Scripts\python.exe -m pytest -v parser/tests/test_extract_taxonomy.py
```

### Unit tests, Synthetic Benchmark (Recall@3, Recall@5, MRR) & Local Private Check
```powershell
cd frontend
npm test
```
> Lưu ý: Bộ `syntheticBenchmark.test.ts` đo Recall@3, Recall@5 và MRR trên bộ test tổng hợp độc lập (`DEMO_*`), **không phải** chỉ số độ chính xác trên hóa đơn thực tế. Bộ `localPrivate.test.ts` chỉ chạy khi có file trong `local_data/` trên máy cá nhân và tự động bỏ qua trên repo/CI công khai.

### E2E Browser Test (Playwright)
```powershell
cd frontend
npm run build
# Khởi chạy preview server ở cổng 4173, sau đó chạy:
npm run test:e2e
```

---

## 6. Build & Deploy tĩnh

```powershell
cd frontend
npm run build
```
Thư mục `frontend/dist/` là bản web tĩnh hoàn chỉnh (đã cấu hình `base: './'`, bundle local `pdf.worker.min.mjs`, không gọi CDN hay API bên ngoài). Có thể deploy trực tiếp lên **GitHub Pages**, **Cloudflare Pages**, **Netlify** hoặc **Vercel** dưới dạng static site.

> **Cảnh báo bảo mật trước khi deploy:** Luôn đảm bảo `git status` không chứa file PDF, JSON thật hoặc `audit_report`, và quét `frontend/dist/` để chắc chắn không có nhãn hay quy tắc nội bộ nào lọt vào bundle.

---

## 7. Giới hạn hiện tại & Hướng mở rộng
- **Search engine ở MVP là lexical + fuzzy + char n-gram:** Xử lý tốt dấu tiếng Việt, viết tắt phổ biến, tách đơn vị và lỗi OCR nhẹ, nhưng chưa hiểu ngữ nghĩa đồng nghĩa sâu (ví dụ tên món hoàn toàn khác từ vựng với sản phẩm mẫu). Interface `SearchEngine` đã thiết kế sẵn hook `attachSemanticScorer(SemanticScorer)` để tích hợp model embedding tiếng Việt chạy cục bộ (ONNX/WebGPU) ở giai đoạn sau mà không cần đổi UI.
- **Dữ liệu IndexedDB gắn với từng trình duyệt & domain:** Nếu xóa cache trình duyệt hoặc đổi máy, hãy dùng nút **Backup / Restore JSON** định kỳ.
- **Đối chiếu PDF thủ công:** Parser luôn gắn trạng thái `NEEDS_HUMAN_SPOT_CHECK` trong audit report; các nhãn thiếu trường hoặc bị ngắt trang trong PDF gốc vẫn cần người dùng kiểm tra một lần trước khi dùng lâu dài.
