import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileSpreadsheet,
  History,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { LabelingCase } from '../types/taxonomy';

interface CaseHistoryViewProps {
  cases: LabelingCase[];
  onCreateBlankCase: () => void;
  onEditCase: (c: LabelingCase) => void;
  onDeleteCase: (id: string) => void;
  onToggleReviewStatus: (id: string) => void;
  onExportCsv: () => void;
  onExportExcel: () => void;
}

export const CaseHistoryView: React.FC<CaseHistoryViewProps> = ({
  cases,
  onCreateBlankCase,
  onEditCase,
  onDeleteCase,
  onToggleReviewStatus,
  onExportCsv,
  onExportExcel,
}) => {
  const [filterText, setFilterText] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unreviewed' | 'reviewed' | 'undetermined'>('all');

  const filtered = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return cases.filter((c) => {
      if (statusFilter === 'unreviewed' && c.review_status !== 'unreviewed') return false;
      if (statusFilter === 'reviewed' && c.review_status !== 'reviewed') return false;
      if (statusFilter === 'undetermined' && !c.is_undetermined) return false;
      if (!q) return true;
      return (
        c.original_product_name.toLowerCase().includes(q) ||
        (c.selected_label_id ?? '').toLowerCase().includes(q) ||
        c.selected_canonical_name.toLowerCase().includes(q) ||
        c.proposed_rule_or_brand_note.toLowerCase().includes(q) ||
        c.selection_reason.toLowerCase().includes(q)
      );
    });
  }, [cases, filterText, statusFilter]);

  return (
    <div className="panel-card" data-testid="case-history-view">
      <div className="panel-header" style={{ flexWrap: 'wrap' }}>
        <div className="panel-title">
          <History size={16} />
          <span>Lịch sử gán nhãn &amp; Đề xuất bổ sung quy tắc</span>
          <span className="tab-count">{filtered.length}/{cases.length}</span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button type="button" className="btn btn-sm" onClick={onCreateBlankCase}>
            <Plus size={13} />
            Ghi case mới
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={onExportCsv}
            disabled={cases.length === 0}
            data-testid="export-csv-btn"
          >
            <Download size={13} />
            Xuất CSV UTF-8
          </button>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={onExportExcel}
            disabled={cases.length === 0}
            data-testid="export-excel-btn"
          >
            <FileSpreadsheet size={13} />
            Xuất Excel (.xlsx)
          </button>
        </div>
      </div>

      <div
        style={{
          padding: '10px 16px',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 10,
          alignItems: 'center',
        }}
      >
        <div className="search-input-wrap" style={{ flex: '1 1 260px', maxWidth: 400 }}>
          <Search size={14} className="search-input-icon" />
          <input
            type="text"
            className="text-input with-icon"
            style={{ fontSize: 13 }}
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Lọc theo tên sản phẩm, Label ID, đề xuất quy tắc..."
          />
        </div>

        <div className="inline-control">
          <label htmlFor="history-status-filter">Trạng thái:</label>
          <select
            id="history-status-filter"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | 'unreviewed' | 'reviewed' | 'undetermined')
            }
          >
            <option value="all">Tất cả</option>
            <option value="unreviewed">Chưa review</option>
            <option value="reviewed">Đã review</option>
            <option value="undetermined">Chưa xác định nhãn</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <History size={28} />
          <div>
            <strong>{cases.length === 0 ? 'Chưa có case nào được lưu' : 'Không có case khớp bộ lọc'}</strong>
            <div style={{ fontSize: 12.5, marginTop: 4 }}>
              Khi tra cứu sản phẩm, chọn nhãn thủ công hoặc đánh dấu Chưa xác định để lưu lịch sử và đề xuất quy tắc bổ sung.
            </div>
          </div>
        </div>
      ) : (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Ngày</th>
                <th>Sản phẩm gốc</th>
                <th>Nhãn đã chọn</th>
                <th>Lý do chọn</th>
                <th>Đề xuất quy tắc / Brand</th>
                <th>Review</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.id} data-testid={`case-row-${c.id}`}>
                  <td style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{c.date}</td>
                  <td>
                    <strong>{c.original_product_name}</strong>
                    {(c.brand_context || c.store_context) && (
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {[c.brand_context && `Brand: ${c.brand_context}`, c.store_context && `CH: ${c.store_context}`]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    )}
                    {c.top_matched_product && (
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                        Gần nhất: {c.top_matched_product} ({c.top_similarity_score ?? '–'}/100)
                      </div>
                    )}
                  </td>
                  <td>
                    {c.is_undetermined ? (
                      <span className="cue-badge warning">Chưa xác định</span>
                    ) : (
                      <div>
                        <span className="label-id-code">{c.selected_label_id}</span>
                        <div style={{ fontSize: 12, marginTop: 2 }}>{c.selected_canonical_name}</div>
                      </div>
                    )}
                  </td>
                  <td style={{ maxWidth: 220 }}>{c.selection_reason || '—'}</td>
                  <td style={{ maxWidth: 260 }}>{c.proposed_rule_or_brand_note || '—'}</td>
                  <td>
                    <button
                      type="button"
                      className={`cue-badge ${c.review_status === 'reviewed' ? 'safe' : 'warning'}`}
                      style={{ cursor: 'pointer' }}
                      onClick={() => onToggleReviewStatus(c.id)}
                      title="Bấm để đổi trạng thái Chưa review / Đã review"
                    >
                      {c.review_status === 'reviewed' ? (
                        <>
                          <CheckCircle2 size={12} />
                          Đã review
                        </>
                      ) : (
                        <>
                          <Clock size={12} />
                          Chưa review
                        </>
                      )}
                    </button>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => onEditCase(c)}
                        title="Chỉnh sửa case"
                      >
                        <Edit3 size={13} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-danger-outline"
                        onClick={() => onDeleteCase(c.id)}
                        title="Xóa case"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
