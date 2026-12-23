import React from 'react';
import { ClipboardPlus, FileText, Scale, Trash2, X } from 'lucide-react';
import { LabelSearchResult, TaxonomyLabel } from '../types/taxonomy';

interface CompareDrawerProps {
  labels: TaxonomyLabel[];
  resultMap: Map<string, LabelSearchResult>;
  hasPdf: boolean;
  onRemove: (labelId: string) => void;
  onClearAll: () => void;
  onOpenPdfPage: (page: number) => void;
  onSelectLabelForCase: (label: TaxonomyLabel, result?: LabelSearchResult) => void;
}

export const CompareDrawer: React.FC<CompareDrawerProps> = ({
  labels,
  resultMap,
  hasPdf,
  onRemove,
  onClearAll,
  onOpenPdfPage,
  onSelectLabelForCase,
}) => {
  if (labels.length === 0) {
    return (
      <div className="panel-card">
        <div className="empty-state">
          <Scale size={30} />
          <div>
            <strong>Chưa chọn nhãn nào để so sánh</strong>
            <div style={{ fontSize: 12.5, marginTop: 4 }}>
              Ở tab <strong>Tra cứu nhãn</strong>, bấm nút <strong>So sánh</strong> (hoặc phím <kbd>C</kbd>) trên 2–3 nhãn cạnh tranh để đối chiếu quy tắc và sản phẩm tiêu biểu cạnh nhau.
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }} data-testid="compare-view">
      <div
        className="panel-card"
        style={{
          padding: '12px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div className="panel-title">
          <Scale size={16} />
          <span>So sánh song song {labels.length}/3 nhãn cạnh tranh</span>
        </div>
        <button type="button" className="btn btn-sm" onClick={onClearAll}>
          <Trash2 size={13} />
          Xóa danh sách so sánh
        </button>
      </div>

      <div className="compare-grid">
        {labels.map((label) => {
          const res = resultMap.get(label.label_id);
          return (
            <div key={label.label_id} className="compare-col">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div>
                  <span className="label-id-code">{label.label_id}</span>
                  <div style={{ marginTop: 4, fontWeight: 700, fontSize: 16 }}>
                    {label.canonical_name || <span className="canonical-missing">(Trống)</span>}
                  </div>
                  <div style={{ marginTop: 4 }}>
                    <span className="macro-pill">{label.macro_category}</span>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onRemove(label.label_id)}
                  aria-label={`Bỏ so sánh ${label.label_id}`}
                >
                  <X size={13} />
                </button>
              </div>

              {res ? (
                <div className="matched-product-box">
                  <span>Điểm tên:</span>
                  <strong>{res.similarityScore}/100</strong>
                  <span style={{ color: 'var(--text-muted)' }}>· Gần nhất: {res.bestProductMatch.text}</span>
                </div>
              ) : (
                <div className="matched-product-box" style={{ color: 'var(--text-muted)' }}>
                  Không nằm trong kết quả tìm kiếm hiện tại
                </div>
              )}

              {res && res.ruleCues.length > 0 && (
                <div className="cue-row">
                  {res.ruleCues.map((cue, idx) => (
                    <span key={idx} className={`cue-badge ${cue.severity}`}>
                      {cue.message}
                    </span>
                  ))}
                </div>
              )}

              <div>
                <div className="detail-section-title" style={{ marginBottom: 4 }}>
                  Quy tắc bóc tách (nguyên văn)
                </div>
                <div className="rule-verbatim-box" style={{ fontSize: 12.5 }}>
                  {label.extraction_rule || '(Chưa có quy tắc trong file nguồn)'}
                </div>
              </div>

              <div>
                <div className="detail-section-title" style={{ marginBottom: 4 }}>
                  Sản phẩm tiêu biểu ({label.representative_products.length})
                </div>
                <div className="product-chips-wrap">
                  {label.representative_products.map((p, i) => (
                    <span key={i} className="product-chip" style={{ fontSize: 12 }}>
                      {p}
                    </span>
                  ))}
                </div>
              </div>

              <div
                style={{
                  marginTop: 'auto',
                  paddingTop: 10,
                  borderTop: '1px solid var(--border)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <div className="page-btn-row">
                  {label.source_pages.map((pg) => (
                    <button
                      key={pg}
                      type="button"
                      className={`btn btn-sm ${hasPdf ? 'btn-soft' : ''}`}
                      onClick={() => onOpenPdfPage(pg)}
                    >
                      <FileText size={12} />
                      Tr.{pg}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => onSelectLabelForCase(label, res)}
                >
                  <ClipboardPlus size={12} />
                  Chọn nhãn này
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
