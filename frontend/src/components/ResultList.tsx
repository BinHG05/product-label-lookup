import React from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ClipboardPlus,
  HelpCircle,
  Info,
  Scale,
} from 'lucide-react';
import { LabelSearchResult } from '../types/taxonomy';

interface ResultListProps {
  rawQuery: string;
  results: LabelSearchResult[];
  globalWarnings: string[];
  selectedLabelId: string | null;
  compareIds: string[];
  onSelectLabel: (labelId: string) => void;
  onToggleCompare: (labelId: string) => void;
  onLogCaseForLabel: (result: LabelSearchResult) => void;
  onLogUndetermined: () => void;
}

function scoreTone(score: number): 'high' | 'mid' | 'low' {
  if (score >= 75) return 'high';
  if (score >= 50) return 'mid';
  return 'low';
}

export const ResultList: React.FC<ResultListProps> = ({
  rawQuery,
  results,
  globalWarnings,
  selectedLabelId,
  compareIds,
  onSelectLabel,
  onToggleCompare,
  onLogCaseForLabel,
  onLogUndetermined,
}) => {
  return (
    <div className="panel-card">
      <div className="panel-header">
        <div className="panel-title">
          <span>Kết quả gợi ý theo nhãn</span>
          <span className="tab-count" data-testid="result-count">
            {results.length}
          </span>
        </div>

        {rawQuery.trim() && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={onLogUndetermined}
            data-testid="mark-undetermined-btn"
            title="Đánh dấu chưa xác định nhãn và mở form ghi chú đề xuất"
          >
            <HelpCircle size={13} />
            Chưa xác định
          </button>
        )}
      </div>

      <div className="disclaimer-strip">
        <Info size={14} style={{ flexShrink: 0, color: 'var(--accent)' }} />
        <span>
          Điểm tương đồng tên (<strong>0–100</strong>) chỉ phản ánh độ giống chuỗi với sản phẩm tiêu biểu —{' '}
          <strong>không phải xác suất đúng nhãn</strong>. Luôn đối chiếu quy tắc bóc tách trước khi chọn.
        </span>
      </div>

      {globalWarnings.map((warn, idx) => (
        <div key={idx} className="warning-banner" role="status">
          <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{warn}</span>
        </div>
      ))}

      {!rawQuery.trim() ? (
        <div className="empty-state">
          <Info size={26} />
          <div>
            <strong>Nhập tên sản phẩm ở ô tìm kiếm phía trên</strong>
            <div style={{ fontSize: 12.5, marginTop: 4 }}>
              Công cụ sẽ tìm sản phẩm tiêu biểu gần nhất, tính điểm tương đồng 0–100 và hiện bằng chứng quy tắc để bạn tự chọn nhãn.
            </div>
          </div>
        </div>
      ) : results.length === 0 ? (
        <div className="empty-state">
          <HelpCircle size={26} />
          <div>
            <strong>Không có nhãn nào vượt ngưỡng tương đồng hiện tại</strong>
            <div style={{ fontSize: 12.5, marginTop: 4 }}>
              Bạn có thể hạ thanh ngưỡng điểm, bỏ lọc ngành lớn hoặc đánh dấu chưa xác định để ghi nhận case mới.
            </div>
          </div>
          <button type="button" className="btn btn-primary" onClick={onLogUndetermined}>
            <ClipboardPlus size={14} />
            Ghi case "Chưa xác định"
          </button>
        </div>
      ) : (
        <div className="result-list" data-testid="result-list">
          {results.map((res, idx) => {
            const { label, bestProductMatch } = res;
            const isSelected = selectedLabelId === label.label_id;
            const isCompared = compareIds.includes(label.label_id);
            const tone = scoreTone(res.similarityScore);
            const conflictCues = res.ruleCues.filter((c) => c.severity === 'conflict');

            return (
              <article
                key={label.label_id}
                className={`result-card ${isSelected ? 'selected' : ''}`}
                onClick={() => onSelectLabel(label.label_id)}
                data-testid={`result-card-${label.label_id}`}
              >
                <div className="result-top-row">
                  <div className="result-identity">
                    <div className="result-badges">
                      <span className="rank-num">#{idx + 1}</span>
                      <span className="label-id-code">{label.label_id}</span>
                      <span className="macro-pill">{label.macro_category}</span>
                      {res.priorityRank !== undefined && (
                        <span className="cue-badge info">Ưu tiên ({res.priorityRank})</span>
                      )}
                    </div>

                    {label.canonical_name ? (
                      <div className="canonical-title">{label.canonical_name}</div>
                    ) : (
                      <div className="canonical-missing">(Tên nhóm chuẩn trống trong file nguồn)</div>
                    )}
                  </div>

                  <div className="score-box" title="Điểm tương đồng tên (0–100), tách biệt hoàn toàn khỏi quy tắc ưu tiên">
                    <span className={`score-value ${tone}`}>{res.similarityScore}</span>
                    <div className="score-bar">
                      <div
                        className={`score-bar-fill ${tone}`}
                        style={{ width: `${Math.min(100, res.similarityScore)}%` }}
                      />
                    </div>
                    <span className="score-caption">Similarity /100</span>
                  </div>
                </div>

                {/* Nearest matched product evidence */}
                <div className="matched-product-box">
                  <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>Gần nhất:</span>
                  <strong>{bestProductMatch.text}</strong>
                  <span
                    className={`tag-origin ${
                      bestProductMatch.source === 'user_alias'
                        ? 'alias'
                        : bestProductMatch.source === 'canonical_name'
                          ? 'canonical'
                          : 'original'
                    }`}
                  >
                    {bestProductMatch.source === 'user_alias'
                      ? 'Alias bổ sung'
                      : bestProductMatch.source === 'canonical_name'
                        ? 'Tên nhóm'
                        : 'Gốc'}
                  </span>
                  <span style={{ marginLeft: 'auto', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                    {bestProductMatch.similarityScore}/100
                  </span>
                </div>

                {/* Secondary per-product scores */}
                {res.productMatches.length > 1 && (
                  <div className="sub-matches-row">
                    {res.productMatches.slice(1, 4).map((pm, pIdx) => (
                      <span key={pIdx} className="sub-match-chip">
                        {pm.text}: <strong>{pm.similarityScore}</strong>
                      </span>
                    ))}
                  </div>
                )}

                {/* Match reasons */}
                <ul className="reason-list">
                  {res.reasons.slice(0, 3).map((r, rIdx) => (
                    <li key={rIdx}>{r}</li>
                  ))}
                </ul>

                {/* Rule cues & verification status */}
                <div className="cue-row">
                  {res.needsVerification ? (
                    <span
                      className="cue-badge warning"
                      title={res.verificationReasons.join(' • ')}
                    >
                      <AlertTriangle size={12} />
                      Cần xác minh: {res.verificationReasons[0]}
                    </span>
                  ) : (
                    <span className="cue-badge safe">
                      <CheckCircle2 size={12} />
                      Tín hiệu tên rõ (vẫn cần kiểm tra quy tắc)
                    </span>
                  )}

                  {conflictCues.map((c, cIdx) => (
                    <span key={cIdx} className="cue-badge conflict" title={c.sourceSnippet}>
                      <AlertOctagon size={12} />
                      {c.message}
                    </span>
                  ))}
                </div>

                <div className="result-footer-row" onClick={(e) => e.stopPropagation()}>
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    Trang PDF: {label.source_pages.length > 0 ? label.source_pages.join(', ') : 'N/A'}
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${isCompared ? 'btn-soft' : ''}`}
                      onClick={() => onToggleCompare(label.label_id)}
                      disabled={!isCompared && compareIds.length >= 3}
                      title={isCompared ? 'Bỏ khỏi danh sách so sánh' : 'Thêm vào so sánh (tối đa 3 nhãn)'}
                    >
                      <Scale size={12} />
                      {isCompared ? 'Đang so sánh' : 'So sánh'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => onLogCaseForLabel(res)}
                      data-testid={`select-label-${label.label_id}`}
                    >
                      <ClipboardPlus size={12} />
                      Chọn &amp; Ghi case
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
