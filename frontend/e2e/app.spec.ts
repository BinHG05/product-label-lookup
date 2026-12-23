import { test, expect } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FIXTURE_JSON = path.resolve(__dirname, 'fixtures/demo_taxonomy.json');
const FIXTURE_PDF = path.resolve(__dirname, 'fixtures/demo_taxonomy.pdf');
const SHOT_DIR = process.env.CAPTURE_SCREENSHOT_DIR || '';
const TARGET_URL = process.env.TARGET_URL || 'http://127.0.0.1:4173';
const TARGET_ORIGIN = new URL(TARGET_URL).origin;

test('full local workflow: import JSON/PDF, search, PDF page jump, log case, export Excel, reload, wipe, zero external network', async ({
  page,
}) => {
  const externalRequests: string[] = [];
  page.on('request', (req) => {
    const url = req.url();
    if (
      !url.startsWith(TARGET_ORIGIN) &&
      !url.startsWith('blob:') &&
      !url.startsWith('data:')
    ) {
      externalRequests.push(url);
    }
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(TARGET_URL);

  // 1. Verify privacy indicator and initial synthetic sample loaded
  await expect(page.getByTestId('privacy-indicator')).toContainText('100% cục bộ');
  await expect(page.getByTestId('dataset-pill')).toContainText('Mẫu tổng hợp');

  // Capture desktop lookup screenshot on synthetic sample
  await page.getByTestId('search-input').fill('SRM tạo bọt 150ml');
  await expect(page.getByTestId('result-card-DEMO_PC_CLEANSER')).toBeVisible();
  if (SHOT_DIR) {
    await page.screenshot({ path: path.join(SHOT_DIR, 'ui-lookup-desktop.png'), fullPage: false });
  }

  // 2. Import local JSON taxonomy & local PDF
  await page.getByTestId('import-json-input').setInputFiles(FIXTURE_JSON);
  await expect(page.getByTestId('dataset-pill')).toContainText('demo_e2e_import.pdf (2 nhãn)');

  await page.getByTestId('import-pdf-input').setInputFiles(FIXTURE_PDF);
  await expect(page.getByTestId('pdf-pill')).toContainText('demo_taxonomy.pdf');

  // 3. Search using abbreviation + unit ("SRM tao bot 150ml") -> matches E2E_CLEANSER
  await page.getByTestId('search-input').fill('SRM tao bot 150ml');
  await expect(page.getByTestId('result-card-E2E_CLEANSER')).toBeVisible();

  // 4. Inspect detail panel and open exact source PDF page 3
  await expect(page.getByTestId('detail-panel')).toContainText('E2E_CLEANSER');
  await page.getByTestId('open-pdf-page-3').click();
  await expect(page.getByTestId('pdf-viewer-modal')).toBeVisible();
  await expect(page.getByTestId('pdf-viewer-modal')).toContainText('Trang 3/4');
  await expect(page.getByTestId('pdf-canvas')).toBeVisible();
  if (SHOT_DIR) {
    await page.screenshot({ path: path.join(SHOT_DIR, 'ui-pdf-modal.png'), fullPage: false });
  }
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('pdf-viewer-modal')).toBeHidden();

  // 5. Select label manually and log a case with proposed rule
  await page.getByTestId('select-label-E2E_CLEANSER').click();
  await expect(page.getByTestId('case-form-modal')).toBeVisible();
  await page.getByTestId('case-reason-input').fill('Khớp sản phẩm tiêu biểu SRM tạo bọt');
  await page.getByTestId('case-proposed-rule-input').fill('Bổ sung từ khóa viết tắt SRM');
  await page.getByTestId('case-save-btn').click();
  await expect(page.getByTestId('case-form-modal')).toBeHidden();

  // 6. Navigate to History tab and export Excel (.xlsx) & CSV UTF-8
  await page.getByTestId('tab-history').click();
  await expect(page.getByTestId('case-history-view')).toContainText('SRM tao bot 150ml');
  await expect(page.getByTestId('case-history-view')).toContainText('E2E_CLEANSER');
  if (SHOT_DIR) {
    await page.screenshot({ path: path.join(SHOT_DIR, 'ui-case-history.png'), fullPage: false });
  }

  const [xlsxDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('export-excel-btn').click(),
  ]);
  expect(xlsxDownload.suggestedFilename()).toMatch(/\.xlsx$/);

  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('export-csv-btn').click(),
  ]);
  expect(csvDownload.suggestedFilename()).toMatch(/\.csv$/);

  // 7. Reload page -> verify IndexedDB persisted imported JSON, PDF, and case
  await page.reload();
  await expect(page.getByTestId('dataset-pill')).toContainText('demo_e2e_import.pdf (2 nhãn)');
  await expect(page.getByTestId('pdf-pill')).toContainText('demo_taxonomy.pdf');
  await page.getByTestId('tab-history').click();
  await expect(page.getByTestId('case-history-view')).toContainText('SRM tao bot 150ml');

  // 8. Wipe all local data via Clear All button + confirmation modal
  await page.getByTestId('clear-all-btn').click();
  await expect(page.getByTestId('confirm-clear-modal')).toBeVisible();
  await page.getByTestId('confirm-clear-submit-btn').click();
  await expect(page.getByTestId('confirm-clear-modal')).toBeHidden();
  await expect(page.getByTestId('case-history-view')).toContainText('Chưa có case nào được lưu');
  await expect(page.getByTestId('pdf-pill')).toContainText('Chưa nạp PDF');

  // 9. Assert ZERO outbound network requests (no analytics, no CDN, no API data leak)
  expect(externalRequests).toEqual([]);
});
