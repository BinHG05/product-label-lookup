import React, { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  BookOpen,
  ClipboardPlus,
  FileText,
  HelpCircle,
  Info,
  Plus,
  Scale,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  LabelSearchResult,
  SectionNote,
  TaxonomyLabel,
  UserAlias,
} from '../types/taxonomy';

interface DetailPanelProps {
  label: TaxonomyLabel | null;
  searchResult: LabelSearchResult | null;
  sectionNote: SectionNote | undefined;
  aliases: UserAlias[];
  hasPdf: boolean;
  isCompared: boolean;
  canAddCompare: boolean;
  onOpenPdfPage: (pageNumber: number) => void;
  onAddAlias: (labelId: string, phrase: string, note: string) => void;
  onDeleteAlias: (aliasId: string) => void;
  onToggleCompare: (labelId: string) => void;
  onSelectAndLogCase: () => void;
  onMarkUndetermined: () => void;
}

export const DetailPanel: React.FC<DetailPanelProps> = ({
  label,
  searchResult,
  sectionNote,
  aliases,
  hasPdf,
  isCompared,
  canAddCompare,
  onOpenPdfPage,
  onAddAlias,
  onDeleteAlias,
  onToggleCompare,
  onSelectAndLogCase,
  onMarkUndetermined,
}) => {
  const [aliasPhrase, setAliasPhrase] = useState('');
  const [aliasNote, setAliasNote] = useState('');

  if (!label) {
    return (
      <div className="panel-card">
        <div className="panel-header">
          <div className="panel-title">
            <BookOpen size={15} />
            Chi tiết nhãn &amp; Bằng chứng quy tắc
          </div>
        </div>
        <div className="empty-state">
          <BookOpen size={28} />
          <div>
            <strong>Chọn một nhãn ở danh sách bên trái để xem chi tiết</strong>
            <div style={{ fontSize: 12.5, marginTop: 4 }}>
              Hiển thị đầy đủ sản phẩm tiêu biểu gốc, alias bổ sung, quy tắc bóc tách nguyên văn và nút mở đúng trang PDF nguồn.
            </div>
          </div>
        </div>
      </div>
    );
  }

  const scoreByProduct = new Map<string, number>();
  for (const pm of searchResult?.productMatches ?? []) {
    scoreByProduct.set(pm.text.toLowerCase(), pm.similarityScore);
  }

  const handleAliasSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = aliasPhrase.trim();
    if (!trimmed) return;
    onAddAlias(label.label_id, trimmed, aliasNote.trim());
    setAliasPhrase('');
    setAliasNote('');
  };

  return (
    <div className="panel-card" data-testid="detail-panel">
      <div className="panel-header">
        <div className="panel-title">
          <BookOpen size={15} />
          <span>Chi tiết nhãn</span>
          <span className="label-id-code">{label.label_id}</span>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className={`btn btn-sm ${isCompared ? 'btn-soft' : ''}`}
            onClick={() => onToggleCompare(label.label_id)}
            disabled={!isCompared && !canAddCompare}
          >
            <Scale size={13} />
            {isCompared ? 'Đang so sánh' : 'So sánh'}
          </button>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={onSelectAndLogCase}
            data-testid="detail-select-case-btn"
          >
            <ClipboardPlus size={13} />
            Chọn &amp; Ghi case
          </button>
        </div>
      </div>

      <div className="detail-body">
        {/* Identity summary */}
        <div className="detail-section">
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <span className="macro-pill">{label.macro_category}</span>
            {label.macro_category_raw && label.macro_category_raw !== label.macro_category && (
              <span className="norm-chip">Nguyên văn ngành: "{label.macro_category_raw}"</span>
            )}
            <span className="norm-chip">
              STT gốc: {label.stt_raw || '(trống)'} (chỉ tham khảo, khóa chính là Label ID)
            </span>
          </div>

          <h2 style={{ margin: '4px 0 0', fontSize: 18 }}>
            {label.canonical_name || (
              <span className="canonical-missing">(Tên nhóm chuẩn trống trong file nguồn)</span>
            )}
          </h2>

          {/* Source PDF Pages */}
          <div className="page-btn-row" style={{ marginTop: 4 }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
              Trang PDF nguồn:
            </span>
            {label.source_pages.length > 0 ? (
              label.source_pages.map((pg) => (
                <button
                  key={pg}
                  type="button"
                  className={`btn btn-sm ${hasPdf ? 'btn-soft' : ''}`}
                  onClick={() => onOpenPdfPage(pg)}
                  data-testid={`open-pdf-page-${pg}`}
                  title={
                    hasPdf
                      ? `Mở trực tiếp trang ${pg} của file PDF cục bộ`
                      : 'Hãy Import PDF cục bộ ở thanh trên để xem trực tiếp trang nguồn'
                  }
                >
                  <FileText size={13} />
                  Trang {pg}
                </button>
              ))
            ) : (
              <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>Không có thông tin trang</span>
            )}
            {!hasPdf && label.source_pages.length > 0 && (
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                (Import PDF cục bộ để mở đúng trang)
              </span>
            )}
          </div>
        </div>

        {/* Parse warnings if any */}
        {label.parse_warnings && label.parse_warnings.length > 0 && (
          <div className="warning-banner" style={{ margin: 0 }}>
            <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <strong>Ghi chú audit khi parse PDF:</strong> {label.parse_warnings.join(', ')}
            </div>
          </div>
        )}

        {/* Active search rule cues */}
        {searchResult && searchResult.ruleCues.length > 0 && (
          <div className="detail-section">
            <div className="detail-section-title">
              <span>Phân tích quy tắc cho input hiện tại (tách biệt với điểm similarity)</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {searchResult.ruleCues.map((cue, idx) => (
                <div
                  key={idx}
                  className={`cue-badge ${cue.severity}`}
                  style={{ padding: '7px 10px', flexDirection: 'column', alignItems: 'flex-start' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {cue.severity === 'conflict' ? (
                      <AlertOctagon size={14} />
                    ) : cue.severity === 'warning' ? (
                      <AlertTriangle size={14} />
                    ) : (
                      <Info size={14} />
                    )}
                    <span>{cue.message}</span>
                  </div>
                  {cue.sourceSnippet && cue.sourceSnippet !== '(Trống)' && (
                    <div style={{ fontSize: 11.5, fontWeight: 400, opacity: 0.9 }}>
                      Trích quy tắc: "{cue.sourceSnippet}"
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Verbatim Extraction Rule */}
        <div className="detail-section">
          <div className="detail-section-title">
            <span>Quy tắc bóc tách &amp; Brand ghi chú (nguyên văn file nguồn — chỉ đọc)</span>
          </div>
          <div className="rule-verbatim-box" data-testid="detail-extraction-rule">
            {label.extraction_rule ? (
              label.extraction_rule
            ) : (
              <span style={{ color: 'var(--warn)', fontStyle: 'italic' }}>
                (Chưa có quy tắc bóc tách trong file nguồn. Bạn có thể ghi chú đề xuất trong form Case.)
              </span>
            )}
          </div>
          {sectionNote && sectionNote.note && (
            <div className="section-note-box">
              <strong>
                Ghi chú cấp ngành ({sectionNote.roman} — {sectionNote.title}, trang {sectionNote.source_page}):
              </strong>
              <div>{sectionNote.note}</div>
            </div>
          )}
        </div>

        {/* Full Representative Products (Original Taxonomy) */}
        <div className="detail-section">
          <div className="detail-section-title">
            <span>
              Mặt hàng tiêu biểu gốc ({label.representative_products.length} mục — giữ nguyên từ file nguồn)
            </span>
          </div>
          <div className="product-chips-wrap">
            {label.representative_products.length > 0 ? (
              label.representative_products.map((prod, idx) => {
                const sc = scoreByProduct.get(prod.toLowerCase());
                return (
                  <span
                    key={idx}
                    className={`product-chip ${sc !== undefined && sc >= 40 ? 'matched' : ''}`}
                  >
                    <span>{prod}</span>
                    {sc !== undefined && (
                      <strong style={{ fontSize: 11, fontVariantNumeric: 'tabular-nums' }}>
                        ({sc})
                      </strong>
                    )}
                  </span>
                );
              })
            ) : (
              <span style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>
                Không có danh sách sản phẩm tiêu biểu trong file nguồn.
              </span>
            )}
          </div>
        </div>

        {/* User-Added Aliases / Verbatims (strictly separate from original taxonomy) */}
        <div className="detail-section">
          <div className="detail-section-title">
            <span>
              <Tag size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              Alias / Verbatim bạn tự bổ sung ({aliases.length})
            </span>
            <span className="tag-origin alias">Không sửa taxonomy gốc</span>
          </div>

          {aliases.length > 0 && (
            <div className="product-chips-wrap">
              {aliases.map((al) => {
                const sc = scoreByProduct.get(al.phrase.toLowerCase());
                return (
                  <span key={al.id} className="product-chip alias-chip" title={al.note || 'Alias cục bộ'}>
                    <span>{al.phrase}</span>
                    {sc !== undefined && <strong>({sc})</strong>}
                    <button
                      type="button"
                      onClick={() => onDeleteAlias(al.id)}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: 'inherit',
                        padding: 0,
                        display: 'inline-flex',
                      }}
                      aria-label={`Xóa alias ${al.phrase}`}
                    >
                      <Trash2 size={12} />
                    </button>
                  </span>
                );
              })}
            </div>
          )}

          <form onSubmit={handleAliasSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div className="alias-form-row">
              <input
                type="text"
                className="text-input"
                value={aliasPhrase}
                onChange={(e) => setAliasPhrase(e.target.value)}
                placeholder="Thêm tên hóa đơn / biến thể thực tế (lưu riêng trong IndexedDB)..."
                data-testid="add-alias-input"
              />
              <button type="submit" className="btn btn-soft" disabled={!aliasPhrase.trim()}>
                <Plus size={14} />
                Thêm alias
              </button>
            </div>
            {aliasPhrase.trim() && (
              <input
                type="text"
                className="text-input"
                value={aliasNote}
                onChange={(e) => setAliasNote(e.target.value)}
                placeholder="Ghi chú ngắn (tùy chọn)..."
              />
            )}
          </form>
        </div>

        {/* Quick decision footer */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            paddingTop: 10,
            borderTop: '1px solid var(--border)',
          }}
        >
          <button type="button" className="btn" onClick={onMarkUndetermined}>
            <HelpCircle size={14} />
            Đánh dấu Chưa xác định
          </button>
          <button type="button" className="btn btn-primary" onClick={onSelectAndLogCase}>
            <ClipboardPlus size={14} />
            Xác nhận chọn {label.label_id} &amp; Ghi case
          </button>
        </div>
      </div>
    </div>
  );
};
