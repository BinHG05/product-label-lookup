import React, { useRef } from 'react';
import {
  Database,
  Download,
  FileText,
  FolderUp,
  History,
  Layers,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { TaxonomyDataset } from '../types/taxonomy';

export type ActiveTab = 'lookup' | 'compare' | 'history';

interface TopBarProps {
  taxonomy: TaxonomyDataset | null;
  pdfName: string | null;
  activeTab: ActiveTab;
  compareCount: number;
  caseCount: number;
  onTabChange: (tab: ActiveTab) => void;
  onImportTaxonomyJson: (file: File) => void;
  onImportPdf: (file: File) => void;
  onLoadSample: () => void;
  onExportBackup: () => void;
  onRestoreBackup: (file: File) => void;
  onRequestClearAll: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  taxonomy,
  pdfName,
  activeTab,
  compareCount,
  caseCount,
  onTabChange,
  onImportTaxonomyJson,
  onImportPdf,
  onLoadSample,
  onExportBackup,
  onRestoreBackup,
  onRequestClearAll,
}) => {
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  const isSample = taxonomy?.source_metadata.is_synthetic_sample;

  return (
    <>
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand-title">
            <span className="brand-logo" aria-hidden="true">
              PL
            </span>
            <span>Product Label Lookup</span>
          </div>

          <span
            className="privacy-badge"
            data-testid="privacy-indicator"
            title="Toàn bộ taxonomy, file PDF, alias và lịch sử case chỉ lưu trong IndexedDB của trình duyệt này. Ứng dụng không gửi dữ liệu lên máy chủ hay API bên ngoài."
          >
            <ShieldCheck size={14} />
            100% cục bộ — chưa tải lên mạng
          </span>

          {taxonomy ? (
            <span className={`source-pill ${isSample ? 'demo' : 'local'}`} data-testid="dataset-pill">
              <Database size={13} />
              {isSample
                ? `Mẫu tổng hợp (${taxonomy.labels.length} nhãn)`
                : `Local: ${taxonomy.source_metadata.source_file} (${taxonomy.labels.length} nhãn)`}
            </span>
          ) : (
            <span className="source-pill">Chưa nạp taxonomy</span>
          )}

          <span className={`source-pill ${pdfName ? 'local' : ''}`} data-testid="pdf-pill">
            <FileText size={13} />
            {pdfName ? `PDF: ${pdfName}` : 'Chưa nạp PDF'}
          </span>
        </div>

        <div className="topbar-actions">
          <input
            ref={jsonInputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            data-testid="import-json-input"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportTaxonomyJson(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            className="btn btn-soft"
            onClick={() => jsonInputRef.current?.click()}
            title="Nạp file JSON taxonomy đã extract từ máy cá nhân"
          >
            <Upload size={14} />
            Import JSON
          </button>

          <input
            ref={pdfInputRef}
            type="file"
            accept=".pdf,application/pdf"
            style={{ display: 'none' }}
            data-testid="import-pdf-input"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportPdf(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            className="btn"
            onClick={() => pdfInputRef.current?.click()}
            title="Nạp file PDF nguồn cục bộ để mở trực tiếp đúng trang gốc"
          >
            <FileText size={14} />
            Import PDF
          </button>

          <button
            type="button"
            className="btn"
            onClick={onLoadSample}
            title="Nạp lại bộ dữ liệu mẫu tổng hợp (không chứa dữ liệu nội bộ)"
          >
            <Sparkles size={14} />
            Dữ liệu mẫu
          </button>

          <button
            type="button"
            className="btn"
            onClick={onExportBackup}
            title="Sao lưu taxonomy hiện tại, alias bổ sung và toàn bộ lịch sử case ra file JSON"
          >
            <Download size={14} />
            Backup
          </button>

          <input
            ref={backupInputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            data-testid="restore-backup-input"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onRestoreBackup(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            className="btn"
            onClick={() => backupInputRef.current?.click()}
            title="Khôi phục dữ liệu từ file backup JSON"
          >
            <FolderUp size={14} />
            Restore
          </button>

          <button
            type="button"
            className="btn btn-danger-outline"
            onClick={onRequestClearAll}
            data-testid="clear-all-btn"
            title="Xóa toàn bộ taxonomy, PDF, alias và lịch sử case khỏi IndexedDB"
          >
            <Trash2 size={14} />
            Xóa dữ liệu
          </button>
        </div>
      </header>

      <nav className="nav-bar" aria-label="Điều hướng chính">
        <div className="nav-tabs">
          <button
            type="button"
            className={`nav-tab ${activeTab === 'lookup' ? 'active' : ''}`}
            onClick={() => onTabChange('lookup')}
          >
            <Search size={15} />
            Tra cứu nhãn
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'compare' ? 'active' : ''}`}
            onClick={() => onTabChange('compare')}
          >
            <Scale size={15} />
            So sánh nhãn
            <span className="tab-count">{compareCount}/3</span>
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => onTabChange('history')}
            data-testid="tab-history"
          >
            <History size={15} />
            Lịch sử &amp; Đề xuất quy tắc
            <span className="tab-count">{caseCount}</span>
          </button>
        </div>

        <div className="kbd-hints">
          <span>
            <kbd>/</kbd> Tìm nhanh
          </span>
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd> Chọn kết quả
          </span>
          <span>
            <kbd>C</kbd> So sánh
          </span>
          <span>
            <kbd>L</kbd> Ghi case
          </span>
          <span>
            <kbd>Esc</kbd> Đóng
          </span>
          <span title="Engine chạy hoàn toàn trên trình duyệt">
            <Layers size={12} style={{ verticalAlign: 'middle', marginRight: 3 }} />
            Offline Engine
          </span>
        </div>
      </nav>
    </>
  );
};
