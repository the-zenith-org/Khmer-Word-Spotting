import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  Loader2,
  MapPin,
  Maximize2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useLanguage } from '../context/useLanguage';
import { fetchDocumentPage, prefetchDocumentPage } from '../services/documentService';
import type { DocumentPageData, WordSpottingResult } from '../types/type';

export default function ViewerPage() {
  const { documentId } = useParams<{ documentId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { t } = useLanguage();

  const pageNum = Math.max(1, Number(searchParams.get('page') || 1));
  const targetLine = Number(searchParams.get('line') || 0);
  const targetWordId = Number(searchParams.get('wordId') || 0);
  const queryText = searchParams.get('q') || '';

  const [pageData, setPageData] = useState<DocumentPageData | null>(null);
  const [selectedWordId, setSelectedWordId] = useState<number | null>(
    targetWordId || null
  );
  const [showAllBoxes, setShowAllBoxes] = useState<boolean>(
    !(targetWordId > 0 || targetLine > 0)
  );
  const [zoom, setZoom] = useState<number>(100);
  const [copiedPage, setCopiedPage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const matchedLineRef = useRef<HTMLDivElement>(null);
  const imageRetryAttempted = useRef(false);

  useEffect(() => {
    if (!loading && matchedLineRef.current) {
      matchedLineRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [loading, pageNum, targetLine]);

  useEffect(() => {
    const docId = Number(documentId);
    if (!docId) return;

    let active = true;
    imageRetryAttempted.current = false;
    fetchDocumentPage(docId, pageNum)
      .then((data) => {
        if (!active) return;
        setPageData(data);
        if (targetWordId) {
          setSelectedWordId(targetWordId);
        }
        if (data.page_number < data.total_pages) {
          prefetchDocumentPage(docId, data.page_number + 1);
        }
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to load PDF page.'
        );
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [documentId, pageNum, targetWordId]);

  const handlePageImageError = () => {
    const docId = Number(documentId);
    if (!docId) return;
    if (imageRetryAttempted.current) {
      setErrorMessage(
        t('The page image could not be loaded. Please try again later.', 'មិនអាចផ្ទុករូបភាពទំព័របានទេ។ សូមព្យាយាមម្តងទៀតនៅពេលក្រោយ។')
      );
      return;
    }

    imageRetryAttempted.current = true;
    fetchDocumentPage(docId, pageNum, true)
      .then((data) => {
        setPageData({
          ...data,
          image_url: `${data.image_url}${data.image_url.includes('?') ? '&' : '?'}_=${Date.now()}`,
        });
        setErrorMessage('');
      })
      .catch((err: unknown) => {
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to reload page image.'
        );
      });
  };

  const linesMap = useMemo(() => {
    const map = new Map<number, WordSpottingResult[]>();
    if (!pageData) return map;
    for (const word of pageData.words) {
      const existing = map.get(word.line_number) || [];
      existing.push(word);
      map.set(word.line_number, existing);
    }
    return map;
  }, [pageData]);

  const goToPage = (nextPage: number) => {
    if (!pageData) return;
    const clamped = Math.max(1, Math.min(pageData.total_pages, nextPage));
    setLoading(true);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('page', String(clamped));
      next.delete('wordId');
      next.delete('line');
      return next;
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            to={queryText ? `/search?q=${encodeURIComponent(queryText)}` : '/documents'}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-900 hover:text-sky-950"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>
              {queryText
                ? t('Back to Search Results', 'ត្រឡប់ទៅលទ្ធផលស្វែងរក')
                : t('Back to My Documents', 'ត្រឡប់ទៅឯកសាររបស់ខ្ញុំ')}
            </span>
          </Link>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            {pageData?.filename || `${t('Document', 'ឯកសារ')} #${documentId}`}
          </h1>
        </div>

        {/* Viewer Controls */}
        {pageData && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAllBoxes((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold shadow-2xs cursor-pointer transition-colors ${
                showAllBoxes
                  ? 'bg-sky-50 border-cyan-300 text-sky-950'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>
                {showAllBoxes
                  ? t('Showing All Boxes', 'បង្ហាញប្រអប់ទាំងអស់')
                  : t('Only Highlighted Match', 'បង្ហាញតែពាក្យដែលត្រូវគ្នា')}
              </span>
            </button>

            <div className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-xl px-2 py-1 shadow-2xs">
              <button
                type="button"
                disabled={pageNum <= 1}
                onClick={() => goToPage(pageNum - 1)}
                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                title={t('Previous page', 'ទំព័រមុន')}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-semibold text-slate-800 px-2">
                {t('Page', 'ទំព័រ')} {pageData.page_number} / {pageData.total_pages}
              </span>
              <button
                type="button"
                disabled={pageNum >= pageData.total_pages}
                onClick={() => goToPage(pageNum + 1)}
                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                title="Next page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowAllBoxes((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold shadow-2xs cursor-pointer transition-colors ${
                showAllBoxes
                  ? 'bg-sky-50 border-cyan-300 text-sky-950'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{showAllBoxes ? 'Showing All Boxes' : 'Only Highlighted Match'}</span>
            </button>

            <div className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-xl px-2 py-1 shadow-2xs">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(50, z - 25))}
                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                title="Zoom out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="text-xs font-semibold text-slate-700 w-11 text-center">
                {zoom}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(250, z + 25))}
                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                title="Zoom in"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(100)}
                className="p-1.5 rounded-lg text-sky-900 hover:bg-sky-50 cursor-pointer"
                title="Fit to page"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {!loading && pageData && (targetLine > 0 || selectedWordId) && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              {t('Viewing', 'កំពុងមើល')} <strong>{t('Page', 'ទំព័រ')} {pageData.page_number}</strong>
              {targetLine > 0 ? (
                <>
                  {' '}• <strong>{t('Line', 'បន្ទាត់')} {targetLine}</strong>
                </>
              ) : null}
              {queryText ? (
                <>
                  {' '}• {t('Query:', 'ពាក្យស្វែងរក៖')} <strong>&ldquo;{queryText}&rdquo;</strong>
                </>
              ) : null}
            </span>
          </div>
          <span className="text-[11px] text-amber-800">
            {t(
              'Click any word in the right panel to highlight it on the page.',
              'ចុចលើពាក្យណាមួយខាងស្តាំ ដើម្បីបន្លិចទីតាំងលើទំព័រ។'
            )}
          </span>
        </div>
      )}

      {errorMessage && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3 text-sm text-red-800">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pulse">
          <div className="lg:col-span-7 bg-slate-100 rounded-2xl border border-slate-200 p-6 flex flex-col items-center justify-center min-h-[540px] gap-3">
            <Loader2 className="w-6 h-6 animate-spin text-cyan-600" />
            <span className="text-xs font-medium text-slate-500">
              {t(`Loading page ${pageNum}...`, `កំពុងផ្ទុកទំព័រទី ${pageNum}...`)}
            </span>
          </div>
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="h-5 bg-slate-200 rounded w-32" />
            {[1, 2, 3, 4, 5, 6].map((line) => (
              <div key={line} className="h-10 bg-slate-100 rounded-xl w-full" />
            ))}
          </div>
        </div>
      ) : (
        pageData && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* PDF Page Canvas with Highlighted Bounding Boxes */}
            <div className="lg:col-span-7 bg-slate-100 rounded-2xl border border-slate-200 p-3 sm:p-6 overflow-auto flex justify-center items-start min-h-[340px] sm:min-h-[460px] lg:min-h-[540px]">
              <div
                style={{ width: `${zoom}%`, maxWidth: zoom === 100 ? '620px' : 'none' }}
                className="relative bg-white shadow-md border border-slate-300 rounded overflow-hidden shrink-0"
              >
                <img
                  src={pageData.image_url}
                  alt={`${pageData.filename} page ${pageData.page_number}`}
                  className="block w-full h-auto"
                  onError={handlePageImageError}
                  onLoad={() => setErrorMessage('')}
                />

                {pageData.words
                  .filter((word) => {
                    if (showAllBoxes) return true;
                    return (
                      selectedWordId === word.id ||
                      (targetLine > 0 && word.line_number === targetLine)
                    );
                  })
                  .map((word) => {
                  const leftPct = (word.bbox_x1 / pageData.width) * 100;
                  const topPct = (word.bbox_y1 / pageData.height) * 100;
                  const widthPct = ((word.bbox_x2 - word.bbox_x1) / pageData.width) * 100;
                  const heightPct = ((word.bbox_y2 - word.bbox_y1) / pageData.height) * 100;
                  const isHighlighted =
                    selectedWordId === word.id ||
                    (targetLine > 0 && word.line_number === targetLine && !selectedWordId);

                  return (
                    <div
                      key={word.id}
                      onClick={() => setSelectedWordId(word.id)}
                      style={{
                        left: `${leftPct}%`,
                        top: `${topPct}%`,
                        width: `${widthPct}%`,
                        height: `${heightPct}%`,
                      }}
                      title={`Line ${word.line_number}: ${word.recognized_text} (${(
                        word.confidence_score * 100
                      ).toFixed(0)}%)`}
                      className={`absolute cursor-pointer rounded-xs transition-all ${
                        isHighlighted
                          ? 'border-2 border-amber-500 bg-yellow-300/55 shadow-[0_0_0_4px_rgba(251,191,36,0.28)] z-20'
                          : 'border border-cyan-500/35 bg-cyan-400/10 hover:bg-cyan-400/25 z-10'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            {/* Extracted Lines & Readable Khmer Text Panel */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs flex flex-col max-h-[480px] lg:max-h-[680px]">
              <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    {t(`Page ${pageData.page_number} Text`, `អត្ថបទទំព័រទី ${pageData.page_number}`)}
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    {t(
                      `${linesMap.size} lines • Click any word to locate it on the page`,
                      `${linesMap.size} បន្ទាត់ • ចុចលើពាក្យណាមួយដើម្បីមើលទីតាំង`
                    )}
                  </p>
                </div>

                {pageData.words.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const fullText = Array.from(linesMap.values())
                        .map((ws) => ws.map((w) => w.recognized_text).join(' '))
                        .join('\n');
                      void navigator.clipboard.writeText(fullText);
                      setCopiedPage(true);
                      window.setTimeout(() => setCopiedPage(false), 1800);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer shrink-0"
                  >
                    {copiedPage ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-cyan-600" />
                        <span>{t('Copied', 'បានចម្លង')}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{t('Copy Text', 'ចម្លងអត្ថបទ')}</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {linesMap.size === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  {t('No extracted words stored for this page yet.', 'មិនទាន់មានពាក្យដែលបានស្រង់សម្រាប់ទំព័រនេះទេ។')}
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto divide-y divide-slate-100 p-4 space-y-2">
                  {Array.from(linesMap.entries()).map(([lineNum, lineWords]) => {
                    const isTargetLine = targetLine === lineNum;
                    return (
                      <div
                        key={lineNum}
                        ref={isTargetLine ? matchedLineRef : undefined}
                        className={`rounded-xl p-3 transition-colors ${
                          isTargetLine
                            ? 'bg-amber-50/90 border border-amber-300'
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <span className="text-[11px] font-semibold text-slate-400 w-7 shrink-0 pt-1">
                            L{lineNum}
                          </span>
                          <p className="text-sm sm:text-base text-slate-900 leading-relaxed flex-1">
                            {lineWords.map((w, idx) => {
                              const isWordSelected = selectedWordId === w.id;
                              return (
                                <span key={w.id}>
                                  <span
                                    onClick={() => setSelectedWordId(w.id)}
                                    className={`cursor-pointer rounded px-0.5 transition-colors ${
                                      isWordSelected
                                        ? 'bg-yellow-300 text-slate-950 font-semibold ring-1 ring-amber-500'
                                        : 'hover:bg-sky-100'
                                    }`}
                                  >
                                    {w.recognized_text}
                                  </span>
                                  {idx < lineWords.length - 1 ? ' ' : ''}
                                </span>
                              );
                            })}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )
      )}
    </div>
  );
}
