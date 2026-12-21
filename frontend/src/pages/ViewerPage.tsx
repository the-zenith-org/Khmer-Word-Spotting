import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowDown, ArrowLeft, ArrowUp, Loader2, Search, X } from 'lucide-react';
import PdfPreview from '../components/PdfPreview';
import { useLanguage } from '../context/useLanguage';
import {
  API_BASE_URL,
  fetchDocumentById,
  searchKhmerWords,
} from '../services/documentService';
import type { DocumentItem, SearchResultItem } from '../types/type';

interface SearchTarget {
  wordId: number;
  page: number;
  line: number;
}

export default function ViewerPage() {
  const { documentId } = useParams<{ documentId: string }>();
  const [searchParams] = useSearchParams();
  const { t } = useLanguage();

  const docId = Number(documentId);
  const initialQuery = searchParams.get('q') || '';
  const targetWordId = Number(searchParams.get('wordId') || 0);
  const targetPage = Number(searchParams.get('page') || 0);
  const targetLine = Number(searchParams.get('line') || 0);
  const [showSearchPanel, setShowSearchPanel] = useState(
    () => searchParams.get('mode') !== 'view'
  );

  const [document, setDocument] = useState<DocumentItem | null>(null);
  const [documentLoading, setDocumentLoading] = useState(true);
  const [documentError, setDocumentError] = useState('');
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [activeResultIndex, setActiveResultIndex] = useState(-1);
  const [hasSearched, setHasSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const searchRequestRef = useRef(0);
  const initialSearchKeyRef = useRef('');
  const matchListRef = useRef<HTMLDivElement>(null);
  const matchItemRefs = useRef(new Map<number, HTMLButtonElement>());

  useEffect(() => {
    let active = true;
    setDocument(null);
    setDocumentLoading(true);
    setDocumentError('');
    setResults([]);
    setActiveResultIndex(-1);
    setHasSearched(false);

    if (!Number.isInteger(docId) || docId < 1) {
      setDocumentError(t('Invalid document ID.', 'លេខសម្គាល់ឯកសារមិនត្រឹមត្រូវ។'));
      setDocumentLoading(false);
      return () => {
        active = false;
      };
    }

    fetchDocumentById(docId)
      .then((loadedDocument) => {
        if (active) setDocument(loadedDocument);
      })
      .catch((error: unknown) => {
        if (active) {
          setDocumentError(
            error instanceof Error
              ? error.message
              : t('Unable to load this document.', 'មិនអាចផ្ទុកឯកសារនេះបានទេ។')
          );
        }
      })
      .finally(() => {
        if (active) setDocumentLoading(false);
      });

    return () => {
      active = false;
    };
  }, [docId, t]);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  const performSearch = useCallback(
    async (searchText: string, target?: SearchTarget) => {
      const trimmedQuery = searchText.trim();
      if (!trimmedQuery) {
        setSearchError(t('Enter a word to search for.', 'បញ្ចូលពាក្យដែលត្រូវស្វែងរក។'));
        return;
      }

      const requestId = ++searchRequestRef.current;
      setSearching(true);
      setSearchError('');
      setHasSearched(true);

      try {
        const foundResults = await searchKhmerWords({
          q: trimmedQuery,
          documentId: docId,
        });
        if (requestId !== searchRequestRef.current) return;

        setResults(foundResults);
        const matchingTargetIndex = foundResults.findIndex((result) => {
          if (target?.wordId && result.word_id === target.wordId) return true;
          return (
            !target?.wordId &&
            target?.page === result.page_number &&
            target?.line === result.line_number
          );
        });
        setActiveResultIndex(
          foundResults.length === 0
            ? -1
            : matchingTargetIndex >= 0
              ? matchingTargetIndex
              : 0
        );
      } catch (error: unknown) {
        if (requestId !== searchRequestRef.current) return;
        setResults([]);
        setActiveResultIndex(-1);
        setSearchError(
          error instanceof Error
            ? error.message
            : t('Search failed. Please try again.', 'ការស្វែងរកបរាជ័យ។ សូមព្យាយាមម្ដងទៀត។')
        );
      } finally {
        if (requestId === searchRequestRef.current) setSearching(false);
      }
    },
    [docId, t]
  );

  useEffect(() => {
    if (!document || !initialQuery.trim()) return;

    const searchKey = `${document.id}:${initialQuery}:${targetWordId}:${targetPage}:${targetLine}`;
    if (initialSearchKeyRef.current === searchKey) return;
    initialSearchKeyRef.current = searchKey;
    void performSearch(initialQuery, {
      wordId: targetWordId,
      page: targetPage,
      line: targetLine,
    });
  }, [
    document,
    initialQuery,
    performSearch,
    targetLine,
    targetPage,
    targetWordId,
  ]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void performSearch(query);
  };

  const activeResult =
    activeResultIndex >= 0 ? results[activeResultIndex] ?? null : null;
  const pdfUrl = `${API_BASE_URL.replace(/\/$/, '')}/api/documents/${docId}/file`;

  useEffect(() => {
    if (activeResultIndex < 0) return;
    const container = matchListRef.current;
    const item = matchItemRefs.current.get(activeResultIndex);
    if (!container || !item) return;

    const containerRect = container.getBoundingClientRect();
    const itemRect = item.getBoundingClientRect();
    if (itemRect.top < containerRect.top || itemRect.bottom > containerRect.bottom) {
      const targetTop =
        container.scrollTop +
        itemRect.top -
        containerRect.top -
        container.clientHeight / 2 +
        itemRect.height / 2;
      container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
    }
  }, [activeResultIndex]);

  const goToMatch = (direction: -1 | 1) => {
    setActiveResultIndex((current) => {
      const next = current + direction;
      return Math.max(0, Math.min(results.length - 1, next));
    });
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-4 sm:px-6 lg:min-h-0 lg:flex-1 lg:overflow-hidden lg:px-8">
      <div className="flex shrink-0 flex-wrap items-end justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <Link
            to={initialQuery ? `/search?q=${encodeURIComponent(initialQuery)}` : '/documents'}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-900 hover:text-sky-950"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>
              {initialQuery
                ? t('Back to Search Results', 'ត្រឡប់ទៅលទ្ធផលស្វែងរក')
                : t('Back to My Documents', 'ត្រឡប់ទៅឯកសាររបស់ខ្ញុំ')}
            </span>
          </Link>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl break-words">
            {document?.filename || `${t('Document', 'ឯកសារ')} #${documentId}`}
          </h1>
        </div>

        {!showSearchPanel && document?.status === 'completed' && (
          <button
            type="button"
            onClick={() => setShowSearchPanel(true)}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-sky-900 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-sky-950 cursor-pointer"
          >
            <Search className="h-4 w-4" />
            <span>{t('Search this document', 'ស្វែងរកក្នុងឯកសារនេះ')}</span>
          </button>
        )}
      </div>

      {documentError && (
        <div
          role="alert"
          className="flex shrink-0 items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          <span>{documentError}</span>
        </div>
      )}

      {searchError && (
        <div
          role="alert"
          className="flex shrink-0 items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          <span>{searchError}</span>
        </div>
      )}

      <div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-12 lg:items-stretch">
        <div
          className={`order-2 flex min-w-0 flex-col lg:order-1 lg:min-h-0 ${
            showSearchPanel ? 'lg:col-span-8' : 'lg:col-span-12'
          }`}
        >
          {documentLoading ? (
            <div className="flex h-[480px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-500 lg:h-full lg:flex-1">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>{t('Loading document...', 'កំពុងផ្ទុកឯកសារ...')}</span>
            </div>
          ) : document ? (
            <PdfPreview
              source={pdfUrl}
              fillContainer
              highlights={results}
              activeHighlight={activeResult}
              onSelectHighlight={(selected) => {
                const idx = results.indexOf(selected);
                if (idx >= 0) setActiveResultIndex(idx);
              }}
            />
          ) : null}
        </div>

        {showSearchPanel && (
          <aside className="order-1 flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:order-2 lg:col-span-4 lg:min-h-0 lg:overflow-hidden">
            <div className="flex shrink-0 items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {t('Search this document', 'ស្វែងរកក្នុងឯកសារនេះ')}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {t(
                    'Search for a word to highlight each occurrence in the PDF.',
                    'ស្វែងរកពាក្យ ដើម្បីបន្លិចទីតាំងដែលពាក្យនោះបង្ហាញក្នុង PDF។'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSearchPanel(false)}
                aria-label={t('Hide search panel', 'លាក់ផ្ទាំងស្វែងរក')}
                title={t('Hide search panel', 'លាក់ផ្ទាំងស្វែងរក')}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="shrink-0 space-y-2">
              <label htmlFor="document-search" className="sr-only">
                {t('Search word', 'ស្វែងរកពាក្យ')}
              </label>
              <div className="flex gap-2">
                <input
                  id="document-search"
                  type="search"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setSearchError('');
                    setResults([]);
                    setActiveResultIndex(-1);
                    setHasSearched(false);
                    searchRequestRef.current += 1;
                    setSearching(false);
                  }}
                  placeholder={t('Enter a word...', 'បញ្ចូលពាក្យ...')}
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100"
                />
                <button
                  type="submit"
                  disabled={searching || documentLoading || !document}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-sky-900 px-3 py-2 text-sm font-semibold text-white hover:bg-sky-950 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {searching ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Search className="h-4 w-4" />
                  )}
                  <span>{t('Search', 'ស្វែងរក')}</span>
                </button>
              </div>
            </form>

            {hasSearched && (
              <section
                aria-live="polite"
                className="flex min-h-0 flex-1 flex-col gap-3 border-t border-slate-100 pt-4"
              >
                <div className="flex shrink-0 items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-slate-800">
                    {t(`${results.length} matches`, `${results.length} លទ្ធផល`)}
                  </p>
                  <div className="flex items-center gap-1">
                    <span className="min-w-16 text-center text-xs tabular-nums text-slate-600">
                      {results.length > 0
                        ? `${activeResultIndex + 1} / ${results.length}`
                        : '0 / 0'}
                    </span>
                    <button
                      type="button"
                      onClick={() => goToMatch(-1)}
                      disabled={activeResultIndex <= 0}
                      aria-label={t('Previous match', 'លទ្ធផលមុន')}
                      title={t('Previous match', 'លទ្ធផលមុន')}
                      className="rounded-md border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => goToMatch(1)}
                      disabled={activeResultIndex < 0 || activeResultIndex >= results.length - 1}
                      aria-label={t('Next match', 'លទ្ធផលបន្ទាប់')}
                      title={t('Next match', 'លទ្ធផលបន្ទាប់')}
                      className="rounded-md border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {results.length > 0 ? (
                  <div
                    ref={matchListRef}
                    className="max-h-[38vh] space-y-2 overflow-y-auto pr-1 lg:min-h-0 lg:flex-1 lg:max-h-none"
                  >
                    {results.map((item, idx) => {
                      const isActive = idx === activeResultIndex;
                      return (
                        <button
                          key={`${item.word_id ?? idx}-${item.page_number}-${item.line_number}`}
                          ref={(el) => {
                            if (el) {
                              matchItemRefs.current.set(idx, el);
                            } else {
                              matchItemRefs.current.delete(idx);
                            }
                          }}
                          type="button"
                          onClick={() => setActiveResultIndex(idx)}
                          aria-pressed={isActive}
                          className={`w-full rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                            isActive
                              ? 'border-yellow-300 bg-yellow-100'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-bold text-slate-900 truncate">
                              {item.recognized_text}
                            </p>
                            <span className="shrink-0 text-[11px] font-medium tabular-nums text-slate-500">
                              #{idx + 1}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-600">
                            {t('Page', 'ទំព័រ')} {item.page_number}
                            {' · '}
                            {t('Line', 'បន្ទាត់')} {item.line_number}
                          </p>
                          {item.surrounding_text && (
                            <p className="mt-1.5 text-xs leading-relaxed text-slate-700 line-clamp-2">
                              {item.surrounding_text}
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
                    {t(
                      'No matches found in this document.',
                      'រកមិនឃើញពាក្យនេះក្នុងឯកសារទេ។'
                    )}
                  </p>
                )}
              </section>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
