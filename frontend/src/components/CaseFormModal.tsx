import React, { useState } from 'react';
import { ClipboardCheck, HelpCircle, X } from 'lucide-react';
import {
  LabelingCase,
  ReviewStatus,
  TaxonomyLabel,
} from '../types/taxonomy';

interface CaseFormModalProps {
  initialCase: Partial<LabelingCase>;
  allLabels: TaxonomyLabel[];
  isEditMode: boolean;
  onSave: (caseData: Omit<LabelingCase, 'id' | 'created_at' | 'updated_at'>) => void;
  onClose: () => void;
}

export const CaseFormModal: React.FC<CaseFormModalProps> = ({
  initialCase,
  allLabels,
  isEditMode,
  onSave,
  onClose,
}) => {
  const today = new Date().toISOString().slice(0, 10);

  const [originalProductName, setOriginalProductName] = useState(
    initialCase.original_product_name ?? '',
  );
  const [brandContext, setBrandContext] = useState(initialCase.brand_context ?? '');
  const [storeContext, setStoreContext] = useState(initialCase.store_context ?? '');
  const [isUndetermined, setIsUndetermined] = useState(Boolean(initialCase.is_undetermined));
  const [selectedLabelId, setSelectedLabelId] = useState<string>(
    initialCase.selected_label_id ?? '',
  );
  const [selectionReason, setSelectionReason] = useState(initialCase.selection_reason ?? '');
  const [proposedRule, setProposedRule] = useState(
    initialCase.proposed_rule_or_brand_note ?? '',
  );
  const [date, setDate] = useState(initialCase.date ?? today);
  const [reviewStatus, setReviewStatus] = useState<ReviewStatus>(
    initialCase.review_status ?? 'unreviewed',
  );

  const selectedLabelObj = allLabels.find((l) => l.label_id === selectedLabelId) ?? null;

  const currentRule = isUndetermined
    ? ''
    : selectedLabelObj?.extraction_rule ?? initialCase.current_extraction_rule ?? '';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!originalProductName.trim()) return;
    if (!isUndetermined && !selectedLabelId) return;

    onSave({
      original_product_name: originalProductName.trim(),
      brand_context: brandContext.trim(),
      store_context: storeContext.trim(),
      selected_label_id: isUndetermined ? null : selectedLabelId,
      selected_canonical_name: isUndetermined
        ? 'Chưa xác định'
        : selectedLabelObj?.canonical_name ?? initialCase.selected_canonical_name ?? '',
      selected_macro_category: isUndetermined
        ? ''
        : selectedLabelObj?.macro_category ?? initialCase.selected_macro_category ?? '',
      is_undetermined: isUndetermined,
      top_similarity_score: initialCase.top_similarity_score ?? null,
      top_matched_product: initialCase.top_matched_product ?? '',
      selection_reason: selectionReason.trim(),
      current_extraction_rule: currentRule,
      proposed_rule_or_brand_note: proposedRule.trim(),
      date,
      review_status: reviewStatus,
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" data-testid="case-form-modal">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            {isUndetermined ? <HelpCircle size={17} /> : <ClipboardCheck size={17} />}
            <span>{isEditMode ? 'Chỉnh sửa case đã ghi' : 'Ghi nhận case & Đề xuất quy tắc'}</span>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Đóng form">
            <X size={14} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="field-group">
              <label className="field-label" htmlFor="case-product-name">
                Tên sản phẩm gốc (từ hóa đơn / input) *
              </label>
              <input
                id="case-product-name"
                type="text"
                className="text-input"
                value={originalProductName}
                onChange={(e) => setOriginalProductName(e.target.value)}
                required
                data-testid="case-product-input"
              />
            </div>

            <div className="form-grid-2">
              <div className="field-group">
                <label className="field-label" htmlFor="case-brand">
                  Thương hiệu (ngữ cảnh)
                </label>
                <input
                  id="case-brand"
                  type="text"
                  className="text-input"
                  value={brandContext}
                  onChange={(e) => setBrandContext(e.target.value)}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="case-store">
                  Cửa hàng / Nơi bán (ngữ cảnh)
                </label>
                <input
                  id="case-store"
                  type="text"
                  className="text-input"
                  value={storeContext}
                  onChange={(e) => setStoreContext(e.target.value)}
                />
              </div>
            </div>

            {/* Manual label choice vs Undetermined */}
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={isUndetermined}
                  onChange={(e) => setIsUndetermined(e.target.checked)}
                  data-testid="case-undetermined-checkbox"
                />
                <span>Đánh dấu "Chưa xác định nhãn" (cần thảo luận / tạo nhóm mới)</span>
              </label>

              {!isUndetermined && (
                <div className="field-group">
                  <label className="field-label" htmlFor="case-label-select">
                    Nhãn được bạn chọn thủ công (Label ID) *
                  </label>
                  <select
                    id="case-label-select"
                    className="select-input"
                    value={selectedLabelId}
                    onChange={(e) => setSelectedLabelId(e.target.value)}
                    required={!isUndetermined}
                    data-testid="case-label-select"
                  >
                    <option value="">-- Chọn Label ID --</option>
                    {allLabels.map((lbl) => (
                      <option key={lbl.label_id} value={lbl.label_id}>
                        {lbl.label_id} — {lbl.canonical_name || '(Trống)'} [{lbl.macro_category}]
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="field-group">
              <label className="field-label">
                Quy tắc hiện tại trong file nguồn (chỉ đọc — không ghi đè taxonomy gốc)
              </label>
              <div className="rule-verbatim-box" style={{ fontSize: 12.5, maxHeight: 110, overflowY: 'auto' }}>
                {currentRule || '(Chưa có quy tắc hiện tại hoặc chưa chọn nhãn)'}
              </div>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="case-reason">
                Lý do chọn nhãn / Bằng chứng đối chiếu
              </label>
              <textarea
                id="case-reason"
                className="textarea-input"
                rows={2}
                value={selectionReason}
                onChange={(e) => setSelectionReason(e.target.value)}
                placeholder="Ví dụ: Khớp sản phẩm tiêu biểu và không vi phạm ngoại lệ..."
                data-testid="case-reason-input"
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="case-proposed-rule">
                Quy tắc / Brand ghi chú đề xuất bổ sung
              </label>
              <textarea
                id="case-proposed-rule"
                className="textarea-input"
                rows={3}
                value={proposedRule}
                onChange={(e) => setProposedRule(e.target.value)}
                placeholder="Ví dụ: Đề xuất bổ sung từ khóa/brand mới hoặc quy tắc loại trừ..."
                data-testid="case-proposed-rule-input"
              />
            </div>

            <div className="form-grid-2">
              <div className="field-group">
                <label className="field-label" htmlFor="case-date">
                  Ngày ghi nhận
                </label>
                <input
                  id="case-date"
                  type="date"
                  className="text-input"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="case-status">
                  Trạng thái review
                </label>
                <select
                  id="case-status"
                  className="select-input"
                  value={reviewStatus}
                  onChange={(e) => setReviewStatus(e.target.value as ReviewStatus)}
                  data-testid="case-status-select"
                >
                  <option value="unreviewed">Chưa review</option>
                  <option value="reviewed">Đã review</option>
                </select>
              </div>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn" onClick={onClose}>
              Hủy
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!originalProductName.trim() || (!isUndetermined && !selectedLabelId)}
              data-testid="case-save-btn"
            >
              <ClipboardCheck size={14} />
              {isEditMode ? 'Cập nhật case' : 'Lưu case cục bộ'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
