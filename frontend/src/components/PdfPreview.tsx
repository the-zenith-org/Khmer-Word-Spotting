import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Loader2 } from 'lucide-react';
import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentProxy,
  type RenderTask,
} from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { useLanguage } from '../context/useLanguage';

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfPreviewProps {
  source: File | string;
}

interface PdfPageProps {
  pdfDocument: PDFDocumentProxy;
  pageNumber: number;
  pageWidth: number;
  scrollContainerRef: RefObject<HTMLDivElement | null>;
  onActivePage: (pageNumber: number) => void;
  onRegisterPage: (pageNumber: number, element: HTMLDivElement | null) => void;
}

interface PageSize {
  width: number;
  height: number;
}

export default function PdfPreview({ source }: PdfPreviewProps) {
  const { t } = useLanguage();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const thumbnailStripRef = useRef<HTMLDivElement>(null);
  const pageElementsRef = useRef(new Map<number, HTMLDivElement>());
  const [pdfDocument, setPdfDocument] = useState<PDFDocumentProxy | null>(null);
  const [firstPageSize, setFirstPageSize] = useState<PageSize | null>(null);
  const [pageWidth, setPageWidth] = useState(0);
  const [activePage, setActivePage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: ReturnType<typeof getDocument> | null = null;

    setPdfDocument(null);
    setFirstPageSize(null);
    setActivePage(1);
    setError(false);
    setIsLoading(true);

    const loadDocument = async () => {
      try {
        if (typeof source === 'string') {
          loadingTask = getDocument({ url: source });
        } else {
          const data = await source.arrayBuffer();
          if (cancelled) return;
          loadingTask = getDocument({ data });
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
      setPageWidth(Math.min(entry.contentRect.width, 1000));
    });

    observer.observe(scrollContainer);
    return () => observer.disconnect();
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
  }, []);

  const navigateToPage = (pageNumber: number) => {
    pageElementsRef.current.get(pageNumber)?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
    setActivePage(pageNumber);
  };

  const previewHeight = firstPageSize && pageWidth > 0
    ? Math.ceil(
        firstPageSize.height *
          Math.min(pageWidth / firstPageSize.width, 1) +
          56
      )
    : undefined;

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
        <span className="text-sm font-semibold text-slate-800">
          {t('PDF Preview', 'មើល PDF')}
        </span>
        {pdfDocument && (
          <span className="text-sm text-slate-500">
            {t(`${pdfDocument.numPages} pages`, `${pdfDocument.numPages} ទំព័រ`)}
          </span>
        )}
      </div>

      <div
        className="flex min-w-0 items-start"
      >
        {pdfDocument && (
          <nav
            ref={thumbnailStripRef}
            aria-label={t('PDF page thumbnails', 'រូបភាពតូចៗនៃទំព័រ PDF')}
            className="flex w-[88px] shrink-0 flex-col items-center gap-2 overflow-y-auto border-r border-slate-200 bg-white p-2"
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
          className="min-h-[480px] min-w-0 flex-1 space-y-4 overflow-auto bg-slate-100 p-4"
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
}: PdfPageProps) {
  const { t } = useLanguage();
  const pageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isNearViewport, setIsNearViewport] = useState(false);
  const [isRendering, setIsRendering] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [aspectRatio, setAspectRatio] = useState(1 / 1.414);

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

        const scale = Math.min(pageWidth / baseViewport.width, 1);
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

  return (
    <div className="mx-auto w-full max-w-[1000px]">
      <p className="mb-1 text-center text-xs font-medium text-slate-500">
        {t(`Page ${pageNumber}`, `ទំព័រ ${pageNumber}`)}
      </p>
      <div
        ref={pageRef}
        className="flex w-full items-center justify-center overflow-hidden rounded-sm bg-white shadow-md"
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
