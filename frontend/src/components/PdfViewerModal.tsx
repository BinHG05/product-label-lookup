import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, FileText, X, ZoomIn, ZoomOut } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { StoredPdfFile } from '../storage/db';

// Bundle worker locally via Vite — ZERO external CDN requests
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfViewerModalProps {
  pdfFile: StoredPdfFile;
  initialPage: number;
  onClose: () => void;
}

export const PdfViewerModal: React.FC<PdfViewerModalProps> = ({
  pdfFile,
  initialPage,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState<number>(Math.max(1, initialPage));
  const [numPages, setNumPages] = useState<number>(0);
  const [scale, setScale] = useState<number>(1.3);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let loadedDoc: pdfjsLib.PDFDocumentProxy | null = null;

    const load = async () => {
      try {
        setLoading(true);
        setError(null);
        // Clone buffer so pdf.js transfer does not detach the StoredPdfFile ArrayBuffer
        const copy = pdfFile.data.slice(0);
        const loadingTask = pdfjsLib.getDocument({ data: copy });
        loadedDoc = await loadingTask.promise;
        if (cancelled) {
          await loadedDoc.destroy();
          return;
        }
        setPdfDoc(loadedDoc);
        setNumPages(loadedDoc.numPages);
        setPageNumber(Math.min(Math.max(1, initialPage), loadedDoc.numPages));
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? `Không thể đọc file PDF cục bộ: ${err.message}`
              : 'Không thể mở file PDF cục bộ.',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
      if (loadedDoc) {
        loadedDoc.destroy().catch(() => {});
      }
    };
  }, [pdfFile, initialPage]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let renderTask: pdfjsLib.RenderTask | null = null;
    let cancelled = false;

    const renderPage = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = viewport.width;
        canvas.height = viewport.height;
        renderTask = page.render({ canvas, canvasContext: ctx, viewport });
        await renderTask.promise;
      } catch (err) {
        if (!cancelled && (err as { name?: string })?.name !== 'RenderingCancelledException') {
          setError('Lỗi khi hiển thị trang PDF.');
        }
      }
    };

    renderPage();
    return () => {
      cancelled = true;
      if (renderTask) renderTask.cancel();
    };
  }, [pdfDoc, pageNumber, scale]);

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" data-testid="pdf-viewer-modal">
      <div className="modal-card wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <FileText size={16} />
            <span>
              {pdfFile.name} — Trang {pageNumber}/{numPages || '?'}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
              disabled={pageNumber <= 1}
              aria-label="Trang trước"
            >
              <ChevronLeft size={14} />
            </button>
            <input
              type="number"
              min={1}
              max={numPages || 1}
              value={pageNumber}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isFinite(n) && n >= 1 && (!numPages || n <= numPages)) {
                  setPageNumber(n);
                }
              }}
              style={{ width: 62, padding: '3px 6px', borderRadius: 5, border: '1px solid var(--border-strong)' }}
              aria-label="Số trang"
            />
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setPageNumber((p) => Math.min(numPages || p, p + 1))}
              disabled={numPages > 0 && pageNumber >= numPages}
              aria-label="Trang sau"
            >
              <ChevronRight size={14} />
            </button>

            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setScale((s) => Math.max(0.7, Number((s - 0.2).toFixed(2))))}
              aria-label="Thu nhỏ"
            >
              <ZoomOut size={14} />
            </button>
            <span style={{ fontSize: 12, minWidth: 42, textAlign: 'center' }}>
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setScale((s) => Math.min(2.5, Number((s + 0.2).toFixed(2))))}
              aria-label="Phóng to"
            >
              <ZoomIn size={14} />
            </button>

            <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Đóng PDF">
              <X size={14} />
              Đóng
            </button>
          </div>
        </div>

        <div className="modal-body">
          {error ? (
            <div className="warning-banner" style={{ margin: 0 }}>
              {error}
            </div>
          ) : loading ? (
            <div className="empty-state">Đang mở file PDF cục bộ trong trình duyệt...</div>
          ) : (
            <div className="pdf-canvas-wrap">
              <canvas ref={canvasRef} data-testid="pdf-canvas" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
