import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import {
  LabelingCase,
  LabelSearchResult,
  TaxonomyDataset,
  TaxonomyLabel,
  UserAlias,
} from './types/taxonomy';
import { LexicalSearchEngine } from './engine';
import { localDb, StoredPdfFile } from './storage/db';
import { SYNTHETIC_SAMPLE_TAXONOMY } from './data/sampleTaxonomy';
import {
  buildBackupJson,
  casesToCsvString,
  casesToExcelBuffer,
  parseBackupJson,
  triggerDownload,
  validateTaxonomyJson,
} from './utils/export';
import { ActiveTab, TopBar } from './components/TopBar';
import { SearchBar } from './components/SearchBar';
import { ResultList } from './components/ResultList';
import { DetailPanel } from './components/DetailPanel';
import { PdfViewerModal } from './components/PdfViewerModal';
import { CompareDrawer } from './components/CompareDrawer';
import { CaseFormModal } from './components/CaseFormModal';
import { CaseHistoryView } from './components/CaseHistoryView';

interface ToastState {
  type: 'info' | 'success' | 'error';
  message: string;
}

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export const App: React.FC = () => {
  const [hydrated, setHydrated] = useState(false);
  const [taxonomy, setTaxonomy] = useState<TaxonomyDataset | null>(null);
  const [pdfFile, setPdfFile] = useState<StoredPdfFile | null>(null);
  const [aliases, setAliases] = useState<UserAlias[]>([]);
  const [cases, setCases] = useState<LabelingCase[]>([]);

  const [activeTab, setActiveTab] = useState<ActiveTab>('lookup');
  const [query, setQuery] = useState('');
  const [brand, setBrand] = useState('');
  const [store, setStore] = useState('');
  const [macroCategory, setMacroCategory] = useState('ALL');
  const [threshold, setThreshold] = useState(25);
  const [topK, setTopK] = useState(8);

  const [selectedLabelId, setSelectedLabelId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [pdfModalPage, setPdfModalPage] = useState<number | null>(null);
  const [caseModalState, setCaseModalState] = useState<{
    open: boolean;
    editId: string | null;
    initial: Partial<LabelingCase>;
  }>({ open: false, editId: null, initial: {} });
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const engineRef = useRef<LexicalSearchEngine>(new LexicalSearchEngine());

  const showToast = useCallback((type: ToastState['type'], message: string) => {
    setToast({ type, message });
  }, []);

  // Hydrate from IndexedDB on initial load; fall back to synthetic sample dataset
  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const [savedTax, savedPdf, savedAliases, savedCases] = await Promise.all([
          localDb.getTaxonomy(),
          localDb.getPdfFile(),
          localDb.getAliases(),
          localDb.getCases(),
        ]);
        if (!active) return;

        if (savedTax) {
          setTaxonomy(savedTax);
        } else {
          setTaxonomy(SYNTHETIC_SAMPLE_TAXONOMY);
        }
        setPdfFile(savedPdf);
        setAliases(savedAliases);
        setCases(savedCases);
      } catch {
        if (!active) return;
        setTaxonomy(SYNTHETIC_SAMPLE_TAXONOMY);
        showToast('error', 'Không thể đọc IndexedDB; tạm sử dụng bộ dữ liệu mẫu tổng hợp.');
      } finally {
        if (active) setHydrated(true);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, [showToast]);

  // Re-index local search engine whenever taxonomy or user aliases change
  const engineVersion = useMemo(() => {
    if (taxonomy) {
      engineRef.current.index(taxonomy, aliases);
    }
    return `${taxonomy?.source_metadata.source_sha256 ?? 'none'}-${taxonomy?.labels.length ?? 0}-${aliases.length}`;
  }, [taxonomy, aliases]);

  const macroOptions = useMemo(() => {
    if (!taxonomy) return [];
    const set = new Set<string>();
    for (const lbl of taxonomy.labels) {
      if (lbl.macro_category) set.add(lbl.macro_category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [taxonomy]);

  const searchResponse = useMemo(() => {
    void engineVersion;
    if (!taxonomy) {
      return {
        rawQuery: query,
        normalizedQuery: '',
        normalizedNoDiacritics: '',
        appliedNormalizations: [],
        results: [],
        globalWarnings: ['Chưa có bộ taxonomy nào được nạp. Hãy bấm "Import JSON" hoặc "Dữ liệu mẫu".'],
        elapsedMs: 0,
        engineId: engineRef.current.id,
      };
    }
    return engineRef.current.search({
      query,
      brand,
      store,
      macroCategory,
      threshold,
      topK,
    });
  }, [taxonomy, engineVersion, query, brand, store, macroCategory, threshold, topK]);

  // Keep selectedLabelId synchronized cleanly with current results
  useEffect(() => {
    if (searchResponse.results.length === 0) return;
    if (!selectedLabelId || !searchResponse.results.some((r) => r.label.label_id === selectedLabelId)) {
      setSelectedLabelId(searchResponse.results[0].label.label_id);
    }
  }, [searchResponse.results, selectedLabelId]);

  const labelById = useMemo(() => {
    const map = new Map<string, TaxonomyLabel>();
    for (const l of taxonomy?.labels ?? []) {
      map.set(l.label_id, l);
    }
    return map;
  }, [taxonomy]);

  const resultById = useMemo(() => {
    const map = new Map<string, LabelSearchResult>();
    for (const r of searchResponse.results) {
      map.set(r.label.label_id, r);
    }
    return map;
  }, [searchResponse.results]);

  const selectedLabel = selectedLabelId ? labelById.get(selectedLabelId) ?? null : null;
  const selectedResult = selectedLabelId ? resultById.get(selectedLabelId) ?? null : null;

  const selectedSectionNote = useMemo(() => {
    if (!selectedLabel || !taxonomy) return undefined;
    return taxonomy.section_notes.find(
      (s) =>
        (selectedLabel.section_roman &&
          s.roman === selectedLabel.section_roman &&
          s.macro_category.toLowerCase() === selectedLabel.macro_category.toLowerCase()) ||
        s.macro_category.toLowerCase() === selectedLabel.macro_category.toLowerCase(),
    );
  }, [selectedLabel, taxonomy]);

  const selectedLabelAliases = useMemo(() => {
    if (!selectedLabelId) return [];
    return aliases.filter((a) => a.label_id === selectedLabelId);
  }, [aliases, selectedLabelId]);

  const compareLabels = useMemo(() => {
    return compareIds.map((id) => labelById.get(id)).filter((x): x is TaxonomyLabel => Boolean(x));
  }, [compareIds, labelById]);

  const handleToggleCompare = useCallback(
    (labelId: string) => {
      setCompareIds((prev) => {
        if (prev.includes(labelId)) {
          return prev.filter((id) => id !== labelId);
        }
        if (prev.length >= 3) {
          showToast('info', 'Chỉ so sánh tối đa 3 nhãn cạnh tranh cùng lúc.');
          return prev;
        }
        return [...prev, labelId];
      });
    },
    [showToast],
  );

  const openLogCaseModal = useCallback(
    (label: TaxonomyLabel | null, result?: LabelSearchResult | null, undetermined = false) => {
      const topRes = result ?? searchResponse.results[0] ?? null;
      setCaseModalState({
        open: true,
        editId: null,
        initial: {
          original_product_name: query.trim(),
          brand_context: brand.trim(),
          store_context: store.trim(),
          selected_label_id: undetermined ? null : label?.label_id ?? null,
          selected_canonical_name: undetermined ? 'Chưa xác định' : label?.canonical_name ?? '',
          selected_macro_category: undetermined ? '' : label?.macro_category ?? '',
          is_undetermined: undetermined,
          top_similarity_score: topRes ? topRes.similarityScore : null,
          top_matched_product: topRes ? topRes.bestProductMatch.text : '',
          current_extraction_rule: undetermined ? '' : label?.extraction_rule ?? '',
          selection_reason:
            !undetermined && result
              ? `Gần nhất "${result.bestProductMatch.text}" (${result.similarityScore}/100). `
              : '',
          proposed_rule_or_brand_note: '',
          review_status: 'unreviewed',
        },
      });
    },
    [query, brand, store, searchResponse.results],
  );

  // Keyboard shortcuts for desktop analyst speed
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (pdfModalPage !== null) {
          setPdfModalPage(null);
          return;
        }
        if (caseModalState.open) {
          setCaseModalState({ open: false, editId: null, initial: {} });
          return;
        }
        if (confirmClearOpen) {
          setConfirmClearOpen(false);
          return;
        }
      }

      if (pdfModalPage !== null || caseModalState.open || confirmClearOpen) return;

      if (e.key === '/' && !isTyping) {
        e.preventDefault();
        setActiveTab('lookup');
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if (activeTab !== 'lookup' || searchResponse.results.length === 0) return;

      if (e.key === 'ArrowDown' && (!isTyping || target === searchInputRef.current)) {
        e.preventDefault();
        const currIdx = searchResponse.results.findIndex((r) => r.label.label_id === selectedLabelId);
        const nextIdx = (currIdx + 1) % searchResponse.results.length;
        setSelectedLabelId(searchResponse.results[nextIdx].label.label_id);
        return;
      }

      if (e.key === 'ArrowUp' && (!isTyping || target === searchInputRef.current)) {
        e.preventDefault();
        const currIdx = searchResponse.results.findIndex((r) => r.label.label_id === selectedLabelId);
        const prevIdx =
          currIdx <= 0 ? searchResponse.results.length - 1 : currIdx - 1;
        setSelectedLabelId(searchResponse.results[prevIdx].label.label_id);
        return;
      }

      if (!isTyping && selectedLabel) {
        if (e.key === 'c' || e.key === 'C') {
          e.preventDefault();
          handleToggleCompare(selectedLabel.label_id);
        } else if (e.key === 'l' || e.key === 'L') {
          e.preventDefault();
          openLogCaseModal(selectedLabel, selectedResult, false);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    searchResponse.results,
    selectedLabelId,
    selectedLabel,
    selectedResult,
    pdfModalPage,
    caseModalState.open,
    confirmClearOpen,
    handleToggleCompare,
    openLogCaseModal,
  ]);

  // Handlers for local data import/export/storage
  const handleImportTaxonomyJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const validated = validateTaxonomyJson(parsed);
      if (!validated.ok || !validated.data) {
        showToast('error', validated.error ?? 'File JSON taxonomy không hợp lệ.');
        return;
      }
      await localDb.saveTaxonomy(validated.data);
      setTaxonomy(validated.data);
      setMacroCategory('ALL');
      setCompareIds([]);
      setSelectedLabelId(validated.data.labels[0]?.label_id ?? null);
      showToast(
        'success',
        `Đã nạp cục bộ ${validated.data.labels.length} nhãn từ "${file.name}" vào IndexedDB (không tải lên mạng).`,
      );
    } catch {
      showToast('error', 'Không thể đọc file JSON. Vui lòng kiểm tra định dạng UTF-8 JSON.');
    }
  };

  const handleImportPdf = async (file: File) => {
    try {
      const buffer = await file.arrayBuffer();
      const stored: StoredPdfFile = {
        name: file.name,
        size: file.size,
        lastModified: file.lastModified,
        data: buffer,
      };
      await localDb.savePdfFile(stored);
      setPdfFile(stored);
      showToast(
        'success',
        `Đã lưu PDF "${file.name}" cục bộ trong trình duyệt. Bấm vào số trang ở chi tiết nhãn để xem trực tiếp.`,
      );
    } catch {
      showToast('error', 'Không thể lưu file PDF vào IndexedDB.');
    }
  };

  const handleLoadSample = async () => {
    await localDb.saveTaxonomy(SYNTHETIC_SAMPLE_TAXONOMY);
    setTaxonomy(SYNTHETIC_SAMPLE_TAXONOMY);
    setMacroCategory('ALL');
    setCompareIds([]);
    setSelectedLabelId(SYNTHETIC_SAMPLE_TAXONOMY.labels[0]?.label_id ?? null);
    showToast('info', 'Đã nạp bộ dữ liệu mẫu tổng hợp (16 nhãn demo, không chứa dữ liệu nội bộ).');
  };

  const handleAddAlias = async (labelId: string, phrase: string, note: string) => {
    const newAlias: UserAlias = {
      id: makeId(),
      label_id: labelId,
      phrase,
      note: note || undefined,
      created_at: new Date().toISOString(),
      origin: 'user_alias',
    };
    const next = [newAlias, ...aliases];
    await localDb.saveAliases(next);
    setAliases(next);
    showToast('success', `Đã thêm alias cục bộ "${phrase}" cho ${labelId} (taxonomy gốc giữ nguyên).`);
  };

  const handleDeleteAlias = async (aliasId: string) => {
    const next = aliases.filter((a) => a.id !== aliasId);
    await localDb.saveAliases(next);
    setAliases(next);
  };

  const handleSaveCase = async (data: Omit<LabelingCase, 'id' | 'created_at' | 'updated_at'>) => {
    const now = new Date().toISOString();
    let next: LabelingCase[];
    if (caseModalState.editId) {
      next = cases.map((c) =>
        c.id === caseModalState.editId ? { ...c, ...data, updated_at: now } : c,
      );
      showToast('success', 'Đã cập nhật case trong lịch sử cục bộ.');
    } else {
      const created: LabelingCase = {
        ...data,
        id: makeId(),
        created_at: now,
        updated_at: now,
      };
      next = [created, ...cases];
      showToast('success', 'Đã lưu case vào lịch sử cục bộ (IndexedDB).');
    }
    await localDb.saveCases(next);
    setCases(next);
    setCaseModalState({ open: false, editId: null, initial: {} });
  };

  const handleDeleteCase = async (id: string) => {
    const next = cases.filter((c) => c.id !== id);
    await localDb.saveCases(next);
    setCases(next);
    showToast('info', 'Đã xóa case khỏi lịch sử cục bộ.');
  };

  const handleToggleReviewStatus = async (id: string) => {
    const now = new Date().toISOString();
    const next = cases.map((c) =>
      c.id === id
        ? {
            ...c,
            review_status: c.review_status === 'reviewed' ? ('unreviewed' as const) : ('reviewed' as const),
            updated_at: now,
          }
        : c,
    );
    await localDb.saveCases(next);
    setCases(next);
  };

  const handleExportCsv = () => {
    const csv = casesToCsvString(cases);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(blob, `product-label-cases-${stamp}.csv`);
    showToast('success', `Đã xuất ${cases.length} case ra file CSV UTF-8.`);
  };

  const handleExportExcel = () => {
    const bytes = casesToExcelBuffer(cases);
    const blob = new Blob([bytes.slice().buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(blob, `product-label-cases-${stamp}.xlsx`);
    showToast('success', `Đã xuất ${cases.length} case ra file Excel (.xlsx).`);
  };

  const handleExportBackup = () => {
    const json = buildBackupJson(taxonomy, aliases, cases);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(blob, `product-label-lookup-backup-${stamp}.json`);
    showToast('success', 'Đã tải xuống file backup JSON (taxonomy, alias bổ sung, lịch sử case).');
  };

  const handleRestoreBackup = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseBackupJson(text);
      if (!parsed.ok || !parsed.data) {
        showToast('error', parsed.error ?? 'File backup JSON không hợp lệ.');
        return;
      }
      if (parsed.data.taxonomy) {
        await localDb.saveTaxonomy(parsed.data.taxonomy);
        setTaxonomy(parsed.data.taxonomy);
      }
      await localDb.saveAliases(parsed.data.aliases);
      await localDb.saveCases(parsed.data.cases);
      setAliases(parsed.data.aliases);
      setCases(parsed.data.cases);
      setCompareIds([]);
      showToast(
        'success',
        `Đã khôi phục backup: ${parsed.data.aliases.length} alias và ${parsed.data.cases.length} case.`,
      );
    } catch {
      showToast('error', 'Không thể đọc file backup JSON.');
    }
  };

  const handleConfirmClearAll = async () => {
    await localDb.clearAllData();
    setTaxonomy(null);
    setPdfFile(null);
    setAliases([]);
    setCases([]);
    setCompareIds([]);
    setSelectedLabelId(null);
    setQuery('');
    setBrand('');
    setStore('');
    setConfirmClearOpen(false);
    showToast('info', 'Đã xóa toàn bộ dữ liệu khỏi IndexedDB của trình duyệt.');
  };

  const handleOpenPdfPage = (page: number) => {
    if (!pdfFile) {
      showToast('info', 'Hãy bấm nút "Import PDF" ở góc trên để nạp file PDF cục bộ trước khi mở trang.');
      return;
    }
    setPdfModalPage(page);
  };

  return (
    <div className="app-shell">
      <TopBar
        taxonomy={taxonomy}
        pdfName={pdfFile?.name ?? null}
        activeTab={activeTab}
        compareCount={compareIds.length}
        caseCount={cases.length}
        onTabChange={setActiveTab}
        onImportTaxonomyJson={handleImportTaxonomyJson}
        onImportPdf={handleImportPdf}
        onLoadSample={handleLoadSample}
        onExportBackup={handleExportBackup}
        onRestoreBackup={handleRestoreBackup}
        onRequestClearAll={() => setConfirmClearOpen(true)}
      />

      <main className="main-container">
        {toast && (
          <div className={`toast-bar ${toast.type}`} role="status" data-testid="toast-bar">
            <span>{toast.message}</span>
            <button
              type="button"
              className="btn btn-sm"
              style={{ border: 'none', background: 'transparent', padding: 2 }}
              onClick={() => setToast(null)}
              aria-label="Đóng thông báo"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {!hydrated ? (
          <div className="panel-card empty-state">Đang khởi tạo kho dữ liệu cục bộ (IndexedDB)...</div>
        ) : (
          <>
            {activeTab !== 'history' && (
              <SearchBar
                query={query}
                brand={brand}
                store={store}
                macroCategory={macroCategory}
                macroOptions={macroOptions}
                threshold={threshold}
                topK={topK}
                appliedNormalizations={searchResponse.appliedNormalizations}
                elapsedMs={searchResponse.elapsedMs}
                inputRef={searchInputRef}
                onQueryChange={setQuery}
                onBrandChange={setBrand}
                onStoreChange={setStore}
                onMacroChange={setMacroCategory}
                onThresholdChange={setThreshold}
                onTopKChange={setTopK}
              />
            )}

            {activeTab === 'lookup' && (
              <div className="workspace-grid">
                <ResultList
                  rawQuery={query}
                  results={searchResponse.results}
                  globalWarnings={searchResponse.globalWarnings}
                  selectedLabelId={selectedLabelId}
                  compareIds={compareIds}
                  onSelectLabel={setSelectedLabelId}
                  onToggleCompare={handleToggleCompare}
                  onLogCaseForLabel={(res) => openLogCaseModal(res.label, res, false)}
                  onLogUndetermined={() => openLogCaseModal(null, null, true)}
                />

                <DetailPanel
                  label={selectedLabel}
                  searchResult={selectedResult}
                  sectionNote={selectedSectionNote}
                  aliases={selectedLabelAliases}
                  hasPdf={Boolean(pdfFile)}
                  isCompared={Boolean(selectedLabel && compareIds.includes(selectedLabel.label_id))}
                  canAddCompare={compareIds.length < 3}
                  onOpenPdfPage={handleOpenPdfPage}
                  onAddAlias={handleAddAlias}
                  onDeleteAlias={handleDeleteAlias}
                  onToggleCompare={handleToggleCompare}
                  onSelectAndLogCase={() => openLogCaseModal(selectedLabel, selectedResult, false)}
                  onMarkUndetermined={() => openLogCaseModal(null, null, true)}
                />
              </div>
            )}

            {activeTab === 'compare' && (
              <CompareDrawer
                labels={compareLabels}
                resultMap={resultById}
                hasPdf={Boolean(pdfFile)}
                onRemove={(id) => setCompareIds((prev) => prev.filter((x) => x !== id))}
                onClearAll={() => setCompareIds([])}
                onOpenPdfPage={handleOpenPdfPage}
                onSelectLabelForCase={(lbl, res) => openLogCaseModal(lbl, res ?? null, false)}
              />
            )}

            {activeTab === 'history' && (
              <CaseHistoryView
                cases={cases}
                onCreateBlankCase={() => openLogCaseModal(null, null, false)}
                onEditCase={(c) =>
                  setCaseModalState({ open: true, editId: c.id, initial: { ...c } })
                }
                onDeleteCase={handleDeleteCase}
                onToggleReviewStatus={handleToggleReviewStatus}
                onExportCsv={handleExportCsv}
                onExportExcel={handleExportExcel}
              />
            )}
          </>
        )}
      </main>

      {pdfModalPage !== null && pdfFile && (
        <PdfViewerModal
          pdfFile={pdfFile}
          initialPage={pdfModalPage}
          onClose={() => setPdfModalPage(null)}
        />
      )}

      {caseModalState.open && (
        <CaseFormModal
          initialCase={caseModalState.initial}
          allLabels={taxonomy?.labels ?? []}
          isEditMode={Boolean(caseModalState.editId)}
          onSave={handleSaveCase}
          onClose={() => setCaseModalState({ open: false, editId: null, initial: {} })}
        />
      )}

      {confirmClearOpen && (
        <div
          className="modal-backdrop"
          onClick={() => setConfirmClearOpen(false)}
          role="dialog"
          aria-modal="true"
          data-testid="confirm-clear-modal"
        >
          <div className="modal-card" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title" style={{ color: 'var(--danger)' }}>
                <AlertTriangle size={18} />
                <span>Xóa toàn bộ dữ liệu cục bộ?</span>
              </div>
            </div>
            <div className="modal-body">
              <p style={{ margin: 0 }}>
                Thao tác này sẽ xóa sạch <strong>taxonomy đã import, file PDF cục bộ, alias bổ sung và toàn bộ lịch sử case</strong> khỏi IndexedDB của trình duyệt này.
              </p>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                Khuyến nghị: Hãy bấm <strong>Backup</strong> trước nếu bạn cần lưu lại lịch sử case.
              </p>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setConfirmClearOpen(false)}>
                Hủy
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ background: 'var(--danger)', borderColor: 'var(--danger)' }}
                onClick={handleConfirmClearAll}
                data-testid="confirm-clear-submit-btn"
              >
                Xác nhận xóa sạch
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
