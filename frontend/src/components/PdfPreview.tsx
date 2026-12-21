import { useCallback, useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { Loader2, ZoomIn, ZoomOut } from 'lucide-react';
import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentProxy,
  type RenderTask,
} from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { useLanguage } from '../context/useLanguage';
import type { SearchResultItem } from '../types/type';

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfPreviewProps {
  source: File | string;
  fillContainer?: boolean;
  highlights?: SearchResultItem[];
  activeHighlight?: SearchResultItem | null;
  onSelectHighlight?: (highlight: SearchResultItem) => void;
}

interface PdfPageProps {
  pdfDocument: PDFDocumentProxy;
  pageNumber: number;
  pageWidth: number;
  scrollContainerRef: RefObject<HTMLDivElement | null>;
  onActivePage: (pageNumber: number) => void;
  onRegisterPage: (pageNumber: number, element: HTMLDivElement | null) => void;
  highlights: SearchResultItem[];
  activeHighlight: SearchResultItem | null;
  onSelectHighlight?: (highlight: SearchResultItem) => void;
}

interface PageSize {
  width: number;
  height: number;
}

function getScrollTop(
  container: HTMLElement,
  element: HTMLElement,
  center: boolean = false
): number {
  const containerRect = container.getBoundingClientRect();
  const elementRect = element.getBoundingClientRect();
  const elementTop = container.scrollTop + elementRect.top - containerRect.top - container.clientTop;
  return center
    ? elementTop + elementRect.height / 2 - container.clientHeight / 2
    : elementTop;
}

export default function PdfPreview({
  source,
  fillContainer = false,
  highlights = [],
  activeHighlight = null,
  onSelectHighlight,
}: PdfPreviewProps) {
  const { t } = useLanguage();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const thumbnailStripRef = useRef<HTMLDivElement>(null);
  const pageElementsRef = useRef(new Map<number, HTMLDivElement>());
  const zoomAnchorPageRef = useRef<number | null>(null);
  const lastHighlightPageRef = useRef<number | null>(null);
  const [pdfDocument, setPdfDocument] = useState<PDFDocumentProxy | null>(null);
  const [firstPageSize, setFirstPageSize] = useState<PageSize | null>(null);
  const [basePageWidth, setBasePageWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [viewportHeight, setViewportHeight] = useState(() =>
    typeof window === 'undefined' ? 900 : window.innerHeight
  );
  const [activePage, setActivePage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);

  const pageWidth = Math.round(basePageWidth * zoom);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: ReturnType<typeof getDocument> | null = null;

    setPdfDocument(null);
    setFirstPageSize(null);
    setActivePage(1);
    setPageInput('1');
    setZoom(1);
    lastHighlightPageRef.current = null;
    setError(false);
    setIsLoading(true);

    const loadDocument = async () => {
      try {
        const wasmUrl = new URL(
          `${import.meta.env.BASE_URL}pdfjs/wasm/`,
          window.location.href
        ).href;

        if (typeof source === 'string') {
          loadingTask = getDocument({ url: source, wasmUrl });
        } else {
          const data = await source.arrayBuffer();
          if (cancelled) return;
          loadingTask = getDocument({ data, wasmUrl });
        }

        const loadedDocument = await loadingTask.promise;
        if (cancelled) return;

        const firstPage = await loadedDocument.getPage(1);
        if (cancelled) return;
        const firstPageViewport = firstPage.getViewport({ scale: 1 });
        setFirstPageSize({
          width: firstPageViewport.width,
          height: firstPageViewport.height,
        });
        setPdfDocument(loadedDocument);
        setIsLoading(false);
      } catch {
        if (!cancelled) {
          setError(true);
          setIsLoading(false);
        }
      }
    };

    void loadDocument();

    return () => {
      cancelled = true;
      if (loadingTask) void loadingTask.destroy();
    };
  }, [source]);

  useEffect(() => {
    const scrollContainer = scrollContainerRef.current;
    if (!scrollContainer) return;

    const observer = new ResizeObserver(([entry]) => {
      setBasePageWidth(Math.min(entry.contentRect.width, 1000));
    });

    observer.observe(scrollContainer);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const handleResize = () => setViewportHeight(window.innerHeight);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const registerPage = useCallback((pageNumber: number, element: HTMLDivElement | null) => {
    if (element) {
      pageElementsRef.current.set(pageNumber, element);
    } else {
      pageElementsRef.current.delete(pageNumber);
    }
  }, []);

  const handlePageVisible = useCallback((pageNumber: number) => {
    setActivePage((current) => current === pageNumber ? current : pageNumber);
    setPageInput((current) => (current === String(pageNumber) ? current : String(pageNumber)));
  }, []);

  const navigateToPage = (pageNumber: number) => {
    if (!pdfDocument) return;
    const clamped = Math.max(1, Math.min(pdfDocument.numPages, pageNumber));
    const container = scrollContainerRef.current;
    const page = pageElementsRef.current.get(clamped);
    if (container && page) {
      container.scrollTo({ top: Math.max(0, getScrollTop(container, page)), behavior: 'smooth' });
    }
    setActivePage(clamped);
    setPageInput(String(clamped));
  };

  const handlePageJumpSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = Number.parseInt(pageInput, 10);
    if (Number.isFinite(parsed)) {
      navigateToPage(parsed);
    } else {
      setPageInput(String(activePage));
    }
  };

  const applyZoom = (nextZoom: number) => {
    const clamped = Math.max(0.5, Math.min(2.5, Number(nextZoom.toFixed(2))));
    if (clamped === zoom) return;
    zoomAnchorPageRef.current = activePage;
    setZoom(clamped);
  };

  useEffect(() => {
    const anchorPage = zoomAnchorPageRef.current;
    if (anchorPage === null) return;
    zoomAnchorPageRef.current = null;
    const frameId = requestAnimationFrame(() => {
      const container = scrollContainerRef.current;
      const page = pageElementsRef.current.get(anchorPage);
      if (container && page) {
        container.scrollTo({ top: Math.max(0, getScrollTop(container, page)), behavior: 'auto' });
      }
    });
    return () => cancelAnimationFrame(frameId);
  }, [zoom]);

  useEffect(() => {
    if (!activeHighlight || !pdfDocument) return;
    const targetPage = activeHighlight.page_number;
    const container = scrollContainerRef.current;
    const page = pageElementsRef.current.get(targetPage);

    // Only jump to the page top when changing to a different page
    // (or when the target page isn't currently intersecting the viewport).
    const isSamePage = lastHighlightPageRef.current === targetPage;
    let pageVisibleInViewport = false;
    if (container && page) {
      const containerRect = container.getBoundingClientRect();
      const pageRect = page.getBoundingClientRect();
      pageVisibleInViewport =
        pageRect.bottom > containerRect.top && pageRect.top < containerRect.bottom;
    }

    if (container && page && (!isSamePage && !pageVisibleInViewport)) {
      container.scrollTo({ top: Math.max(0, getScrollTop(container, page)), behavior: 'auto' });
    }
    lastHighlightPageRef.current = targetPage;

    const frameId = requestAnimationFrame(() => {
      setActivePage(targetPage);
      setPageInput(String(targetPage));
    });
    return () => cancelAnimationFrame(frameId);
  }, [activeHighlight, pdfDocument]);

  const previewHeight =
    !fillContainer && firstPageSize && basePageWidth > 0
      ? Math.min(
          Math.ceil(firstPageSize.height * (basePageWidth / firstPageSize.width) + 56),
          Math.max(480, viewportHeight - 190)
        )
      : undefined;

  return (
    <div
      className={`flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-100 ${
        fillContainer ? 'h-[72vh] min-h-[480px] lg:h-full lg:min-h-0 lg:flex-1' : ''
      }`}
    >
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5">
        <span className="text-sm font-semibold text-slate-800">
          {t('PDF Preview', 'មើល PDF')}
        </span>

        {pdfDocument && (
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {/* Page Jump Control */}
            <form onSubmit={handlePageJumpSubmit} className="flex items-center gap-1.5 text-xs text-slate-600">
              <label htmlFor="pdf-page-jump" className="sr-only">
                {t('Jump to page', 'ទៅទំព័រ')}
              </label>
              <input
                id="pdf-page-jump"
                type="number"
                min={1}
                max={pdfDocument.numPages}
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                onBlur={() => {
                  const parsed = Number.parseInt(pageInput, 10);
                  if (Number.isFinite(parsed) && parsed !== activePage) {
                    navigateToPage(parsed);
                  } else {
                    setPageInput(String(activePage));
                  }
                }}
                className="w-12 rounded-md border border-slate-200 px-1.5 py-1 text-center text-xs font-medium text-slate-800 tabular-nums focus:border-sky-600 focus:outline-none focus:ring-1 focus:ring-sky-200"
              />
              <span className="whitespace-nowrap tabular-nums">
                / {pdfDocument.numPages}
              </span>
            </form>

            {/* Zoom Controls */}
            <div className="flex items-center gap-1 border-l border-slate-200 pl-2 sm:pl-3">
              <button
                type="button"
                onClick={() => applyZoom(zoom - 0.25)}
                disabled={zoom <= 0.5}
                aria-label={t('Zoom out', 'បង្រួម')}
                title={t('Zoom out', 'បង្រួម')}
                className="rounded-md border border-slate-200 p-1 text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 cursor-pointer"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[42px] text-center text-xs font-medium text-slate-700 tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => applyZoom(zoom + 0.25)}
                disabled={zoom >= 2.5}
                aria-label={t('Zoom in', 'ពង្រីក')}
                title={t('Zoom in', 'ពង្រីក')}
                className="rounded-md border border-slate-200 p-1 text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 cursor-pointer"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => applyZoom(1)}
                disabled={zoom === 1}
                aria-label={t('Fit to width', 'សមទទឹង')}
                title={t('Fit to width', 'សមទទឹង')}
                className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 cursor-pointer"
              >
                {t('Fit', 'សម')}
              </button>
            </div>
          </div>
        )}
      </div>

      <div
        className={`flex min-w-0 ${fillContainer ? 'min-h-0 flex-1' : 'items-start'}`}
      >
        {pdfDocument && (
          <nav
            ref={thumbnailStripRef}
            aria-label={t('PDF page thumbnails', 'រូបភាពតូចៗនៃទំព័រ PDF')}
            className={`flex w-[88px] shrink-0 flex-col items-center gap-2 overflow-y-auto border-r border-slate-200 bg-white p-2 ${
              fillContainer ? 'h-full min-h-0' : ''
            }`}
            style={previewHeight ? { height: `${previewHeight}px` } : undefined}
          >
            {Array.from({ length: pdfDocument.numPages }, (_, index) => {
              const pageNumber = index + 1;
              return (
                <PdfThumbnail
                  key={pageNumber}
                  pdfDocument={pdfDocument}
                  pageNumber={pageNumber}
                  rootRef={thumbnailStripRef}
                  isActive={activePage === pageNumber}
                  onClick={() => navigateToPage(pageNumber)}
                />
              );
            })}
          </nav>
        )}

        <div
          ref={scrollContainerRef}
          className={`min-w-0 flex-1 space-y-4 overflow-auto bg-slate-100 p-4 ${
            fillContainer ? 'min-h-0' : 'min-h-[480px]'
          }`}
          style={previewHeight ? { height: `${previewHeight}px` } : undefined}
        >
          {isLoading && (
            <div className="flex h-full items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{t('Loading PDF...', 'កំពុងផ្ទុក PDF...')}</span>
            </div>
          )}

          {error && (
            <p role="alert" className="p-6 text-center text-sm text-red-700">
              {t(
                'Could not preview this PDF. The file may be invalid or password-protected.',
                'មិនអាចបង្ហាញ PDF នេះបានទេ។ ឯកសារអាចខូច ឬត្រូវការពាក្យសម្ងាត់។'
              )}
            </p>
          )}

          {pdfDocument &&
            pageWidth > 0 &&
            Array.from({ length: pdfDocument.numPages }, (_, index) => (
              <PdfPage
                key={index + 1}
                pdfDocument={pdfDocument}
                pageNumber={index + 1}
                pageWidth={pageWidth}
                scrollContainerRef={scrollContainerRef}
                onActivePage={handlePageVisible}
                onRegisterPage={registerPage}
                highlights={highlights.filter((result) => result.page_number === index + 1)}
                activeHighlight={activeHighlight}
                onSelectHighlight={onSelectHighlight}
              />
            ))}
        </div>
      </div>
    </div>
  );
}

function PdfPage({
  pdfDocument,
  pageNumber,
  pageWidth,
  scrollContainerRef,
  onActivePage,
  onRegisterPage,
  highlights,
  activeHighlight,
  onSelectHighlight,
}: PdfPageProps) {
  const { t } = useLanguage();
  const pageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const activeHighlightRef = useRef<HTMLButtonElement>(null);
  const [isNearViewport, setIsNearViewport] = useState(false);
  const [isRendering, setIsRendering] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [aspectRatio, setAspectRatio] = useState(1 / 1.414);
  const [pageSize, setPageSize] = useState<PageSize | null>(null);

  useEffect(() => {
    onRegisterPage(pageNumber, pageRef.current);
    return () => onRegisterPage(pageNumber, null);
  }, [onRegisterPage, pageNumber]);

  useEffect(() => {
    const pageElement = pageRef.current;
    const scrollContainer = scrollContainerRef.current;
    if (!pageElement || !scrollContainer) return;

    const observer = new IntersectionObserver(
      ([entry]) => setIsNearViewport(entry.isIntersecting),
      { root: scrollContainer, rootMargin: '800px 0px' }
    );

    observer.observe(pageElement);
    return () => observer.disconnect();
  }, [scrollContainerRef]);

  useEffect(() => {
    const pageElement = pageRef.current;
    const scrollContainer = scrollContainerRef.current;
    if (!pageElement || !scrollContainer) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
          onActivePage(pageNumber);
        }
      },
      { root: scrollContainer, threshold: 0.6 }
    );

    observer.observe(pageElement);
    return () => observer.disconnect();
  }, [onActivePage, pageNumber, scrollContainerRef]);

  useEffect(() => {
    if (!isNearViewport) {
      setIsRendering(false);
      if (canvasRef.current) {
        canvasRef.current.width = 0;
        canvasRef.current.height = 0;
      }
      return;
    }

    let cancelled = false;
    let renderTask: RenderTask | null = null;

    const renderPage = async () => {
      setIsRendering(true);
      setHasError(false);

      try {
        const page = await pdfDocument.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;

        const baseViewport = page.getViewport({ scale: 1 });
        setAspectRatio(baseViewport.width / baseViewport.height);
        setPageSize({ width: baseViewport.width, height: baseViewport.height });

        const scale = pageWidth / baseViewport.width;
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: scale * pixelRatio });
        const canvas = canvasRef.current;
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(viewport.width / pixelRatio)}px`;
        canvas.style.height = `${Math.floor(viewport.height / pixelRatio)}px`;

        renderTask = page.render({ canvas, viewport });
        await renderTask.promise;
      } catch {
        if (!cancelled) setHasError(true);
      } finally {
        if (!cancelled) setIsRendering(false);
      }
    };

    void renderPage();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [isNearViewport, pageNumber, pageWidth, pdfDocument]);

  useEffect(() => {
    if (
      activeHighlight?.page_number !== pageNumber ||
      !isNearViewport ||
      isRendering ||
      hasError
    ) {
      return;
    }

    const frameId = requestAnimationFrame(() => {
      const container = scrollContainerRef.current;
      const activeBox = activeHighlightRef.current;
      if (!container || !activeBox) return;

      // Avoid jumping if the selected highlight is already comfortably visible
      const containerRect = container.getBoundingClientRect();
      const boxRect = activeBox.getBoundingClientRect();
      const verticalMargin = Math.min(48, containerRect.height * 0.12);
      const isComfortablyVisible =
        boxRect.top >= containerRect.top + verticalMargin &&
        boxRect.bottom <= containerRect.bottom - verticalMargin;

      if (!isComfortablyVisible) {
        container.scrollTo({
          top: Math.max(0, getScrollTop(container, activeBox, true)),
          behavior: 'smooth',
        });
      }
    });

    return () => cancelAnimationFrame(frameId);
  }, [activeHighlight, hasError, isNearViewport, isRendering, pageNumber, scrollContainerRef]);

  return (
    <div
      className="mx-auto"
      style={pageWidth > 0 ? { width: `${pageWidth}px`, maxWidth: 'none' } : { width: '100%' }}
    >
      <p className="mb-1 text-center text-xs font-medium text-slate-500">
        {t(`Page ${pageNumber}`, `ទំព័រ ${pageNumber}`)}
      </p>
      <div
        ref={pageRef}
        className="relative flex w-full items-center justify-center overflow-hidden rounded-sm bg-white shadow-md"
        style={{ aspectRatio }}
      >
        {isNearViewport && isRendering && !hasError && (
          <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
        )}
        {isNearViewport && hasError && (
          <p role="alert" className="p-4 text-center text-sm text-red-700">
            {t('Unable to render this page.', 'មិនអាចបង្ហាញទំព័រនេះបានទេ។')}
          </p>
        )}
        <canvas
          ref={canvasRef}
          aria-label={t(`PDF page ${pageNumber}`, `ទំព័រ PDF ${pageNumber}`)}
          className={`max-w-full ${isNearViewport && !isRendering && !hasError ? '' : 'hidden'}`}
        />
        {isNearViewport &&
          !isRendering &&
          !hasError &&
          highlights.map((result, index) => {
            const imageWidth = result.page_width ?? pageSize?.width;
            const imageHeight = result.page_height ?? pageSize?.height;
            if (!imageWidth || !imageHeight) return null;

            const rawWidth = result.bbox.x2 - result.bbox.x1;
            const rawHeight = result.bbox.y2 - result.bbox.y1;
            const padX = Math.max(rawHeight * 0.16, rawWidth * 0.03, 2);
            const padTop = Math.max(rawHeight * 0.14, 1.5);
            const padBottom = Math.max(rawHeight * 0.22, 2.5);

            const x1 = Math.max(0, result.bbox.x1 - padX);
            const y1 = Math.max(0, result.bbox.y1 - padTop);
            const x2 = Math.min(imageWidth, result.bbox.x2 + padX);
            const y2 = Math.min(imageHeight, result.bbox.y2 + padBottom);

            const left = (x1 / imageWidth) * 100;
            const top = (y1 / imageHeight) * 100;
            const width = ((x2 - x1) / imageWidth) * 100;
            const height = ((y2 - y1) / imageHeight) * 100;
            const isActive = result === activeHighlight;

            return (
              <button
                key={`${result.word_id ?? index}-${result.page_number}-${result.line_number}`}
                ref={isActive ? activeHighlightRef : undefined}
                type="button"
                onClick={() => onSelectHighlight?.(result)}
                aria-pressed={isActive}
                aria-label={t(
                  `Select match "${result.recognized_text}" on page ${result.page_number}, line ${result.line_number}`,
                  `ជ្រើសរើស "${result.recognized_text}" ទំព័រ ${result.page_number} បន្ទាត់ ${result.line_number}`
                )}
                title={result.recognized_text}
                className={`absolute box-border rounded-sm p-0 cursor-pointer transition-colors focus:outline-none ${
                  isActive
                    ? 'z-20 border-2 border-amber-500 bg-yellow-300/35'
                    : 'z-10 border-0 bg-sky-200/80 mix-blend-multiply hover:bg-yellow-200/50'
                }`}
                style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}
              />
            );
          })}
      </div>
    </div>
  );
}

interface PdfThumbnailProps {
  pdfDocument: PDFDocumentProxy;
  pageNumber: number;
  rootRef: RefObject<HTMLDivElement | null>;
  isActive: boolean;
  onClick: () => void;
}

function PdfThumbnail({
  pdfDocument,
  pageNumber,
  rootRef,
  isActive,
  onClick,
}: PdfThumbnailProps) {
  const { t } = useLanguage();
  const thumbnailRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isNearViewport, setIsNearViewport] = useState(false);
  const [isRendering, setIsRendering] = useState(false);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    const thumbnail = thumbnailRef.current;
    const root = rootRef.current;
    if (!thumbnail || !root) return;

    const observer = new IntersectionObserver(
      ([entry]) => setIsNearViewport(entry.isIntersecting),
      { root, rootMargin: '200px 0px' }
    );

    observer.observe(thumbnail);
    return () => observer.disconnect();
  }, [rootRef]);

  useEffect(() => {
    if (!isActive) return;
    const root = rootRef.current;
    const thumbnail = thumbnailRef.current;
    if (!root || !thumbnail) return;

    const targetTop = Math.max(0, getScrollTop(root, thumbnail, true));
    if (Math.abs(root.scrollTop - targetTop) > 4) {
      root.scrollTo({ top: targetTop, behavior: 'smooth' });
    }
  }, [isActive, rootRef]);

  useEffect(() => {
    if (!isNearViewport) {
      setIsRendering(false);
      if (canvasRef.current) {
        canvasRef.current.width = 0;
        canvasRef.current.height = 0;
      }
      return;
    }

    let cancelled = false;
    let renderTask: RenderTask | null = null;

    const renderThumbnail = async () => {
      setIsRendering(true);
      setHasError(false);

      try {
        const page = await pdfDocument.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const scale = Math.min(
          56 / baseViewport.width,
          76 / baseViewport.height
        );
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        canvas.style.width = `${Math.ceil(viewport.width)}px`;
        canvas.style.height = `${Math.ceil(viewport.height)}px`;

        renderTask = page.render({ canvas, viewport });
        await renderTask.promise;
      } catch {
        if (!cancelled) setHasError(true);
      } finally {
        if (!cancelled) setIsRendering(false);
      }
    };

    void renderThumbnail();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [isNearViewport, pageNumber, pdfDocument]);

  return (
    <button
      ref={thumbnailRef}
      type="button"
      onClick={onClick}
      aria-label={t(`Go to page ${pageNumber}`, `ទៅទំព័រ ${pageNumber}`)}
      aria-current={isActive ? 'page' : undefined}
      className={`flex shrink-0 flex-col items-center gap-1 rounded-lg border p-1 transition-colors ${
        isActive
          ? 'border-sky-700 bg-sky-50'
          : 'border-slate-200 bg-white hover:border-sky-400'
      }`}
    >
      <span className="flex h-[76px] w-[56px] items-center justify-center overflow-hidden rounded-sm bg-slate-100">
        {isNearViewport && hasError && (
          <span className="text-sm font-bold text-red-600" aria-hidden="true">!</span>
        )}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className={isNearViewport && !isRendering && !hasError ? 'bg-white shadow-sm' : 'hidden'}
        />
      </span>
      <span className="text-[11px] font-medium text-slate-600">{pageNumber}</span>
    </button>
  );
}
