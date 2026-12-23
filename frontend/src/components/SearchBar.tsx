import React from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';

interface SearchBarProps {
  query: string;
  brand: string;
  store: string;
  macroCategory: string;
  macroOptions: string[];
  threshold: number;
  topK: number;
  appliedNormalizations: string[];
  elapsedMs: number;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onQueryChange: (val: string) => void;
  onBrandChange: (val: string) => void;
  onStoreChange: (val: string) => void;
  onMacroChange: (val: string) => void;
  onThresholdChange: (val: number) => void;
  onTopKChange: (val: number) => void;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  query,
  brand,
  store,
  macroCategory,
  macroOptions,
  threshold,
  topK,
  appliedNormalizations,
  elapsedMs,
  inputRef,
  onQueryChange,
  onBrandChange,
  onStoreChange,
  onMacroChange,
  onThresholdChange,
  onTopKChange,
}) => {
  return (
    <section className="search-panel" aria-label="Bộ lọc và tìm kiếm sản phẩm">
      <div className="search-main-row">
        <div className="field-group">
          <label className="field-label" htmlFor="product-search-input">
            <span>Tên sản phẩm cần tra cứu (giữ nguyên input gốc)</span>
            {query.trim() && (
              <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>
                {elapsedMs.toFixed(1)} ms
              </span>
            )}
          </label>
          <div className="search-input-wrap">
            <Search size={16} className="search-input-icon" />
            <input
              id="product-search-input"
              ref={inputRef}
              type="text"
              className="text-input with-icon"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Ví dụ: sua rua mat tao bot 150ml, kcn spf50, cf sua da, banh mi pate..."
              autoComplete="off"
              spellCheck={false}
              data-testid="search-input"
            />
            {query && (
              <button
                type="button"
                className="input-clear-btn"
                onClick={() => {
                  onQueryChange('');
                  inputRef.current?.focus();
                }}
                aria-label="Xóa ô tìm kiếm"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="brand-context-input">
            Thương hiệu (tùy chọn)
          </label>
          <input
            id="brand-context-input"
            type="text"
            className="text-input"
            value={brand}
            onChange={(e) => onBrandChange(e.target.value)}
            placeholder="Ví dụ: tên hãng..."
            autoComplete="off"
          />
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="store-context-input">
            Cửa hàng / Nơi bán (tùy chọn)
          </label>
          <input
            id="store-context-input"
            type="text"
            className="text-input"
            value={store}
            onChange={(e) => onStoreChange(e.target.value)}
            placeholder="Ví dụ: quán cà phê, siêu thị..."
            autoComplete="off"
          />
        </div>
      </div>

      <div className="search-filter-row">
        <div className="filter-controls">
          <div className="inline-control">
            <SlidersHorizontal size={14} />
            <label htmlFor="macro-filter">Ngành lớn:</label>
            <select
              id="macro-filter"
              value={macroCategory}
              onChange={(e) => onMacroChange(e.target.value)}
              data-testid="macro-filter"
            >
              <option value="ALL">Tất cả ngành ({macroOptions.length})</option>
              {macroOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="inline-control">
            <label htmlFor="threshold-slider">
              Ngưỡng điểm: <strong>{threshold}</strong>
            </label>
            <input
              id="threshold-slider"
              type="range"
              min={0}
              max={90}
              step={5}
              value={threshold}
              onChange={(e) => onThresholdChange(Number(e.target.value))}
              data-testid="threshold-slider"
            />
          </div>

          <div className="inline-control">
            <label htmlFor="topk-select">Hiển thị:</label>
            <select
              id="topk-select"
              value={topK}
              onChange={(e) => onTopKChange(Number(e.target.value))}
            >
              <option value={5}>Top 5</option>
              <option value={8}>Top 8</option>
              <option value={10}>Top 10</option>
            </select>
          </div>
        </div>

        {appliedNormalizations.length > 0 && (
          <div className="norm-chips" aria-label="Các bước chuẩn hóa đã áp dụng">
            {appliedNormalizations.map((step, idx) => (
              <span key={idx} className="norm-chip">
                {step}
              </span>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
