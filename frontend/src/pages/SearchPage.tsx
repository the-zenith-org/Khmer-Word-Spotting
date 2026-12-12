import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  FileText,
  Loader2,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/useLanguage';
import { fetchDocuments, searchKhmerWords } from '../services/documentService';
import type { DocumentItem, SearchResultItem } from '../types/type';

function HighlightedContext({ text, keyword }: { text: string; keyword: string }) {
  const trimmed = keyword.trim();
  if (!trimmed) return <>{text}</>;
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return (
    <>
      {parts.map((part, idx) =>
        part.toLowerCase() === trimmed.toLowerCase() ? (
          <mark
            key={idx}
            className="bg-sky-200/80 text-sky-950 font-semibold px-1 rounded"
          >
            {part}
          </mark>
        ) : (
          <span key={idx}>{part}</span>
        )
      )}
    </>
  );
}

export default function SearchPage() {
  const [searchParams] = useSearchParams();
  const { t } = useLanguage();

  const initialDocId = searchParams.get('docId');
  const initialQuery = searchParams.get('q') || '';

  const [query, setQuery] = useState(initialQuery);
  const [selectedDocId, setSelectedDocId] = useState<string>(initialDocId || '');
  const [exactMatch, setExactMatch] = useState(false);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let active = true;
    fetchDocuments()
      .then((docs) => {
        if (active) setDocuments(docs.filter((d) => d.status === 'completed'));
      })
      .catch(() => {
        // Search still works across all documents if list fails
      });
    return () => {
      active = false;
    };
  }, []);

  const runSearch = async (searchText: string, docFilter: string, exact: boolean) => {
    const trimmed = searchText.trim();
    if (!trimmed) return;
    setLoading(true);
    setErrorMessage('');
    setHasSearched(true);
    try {
      const data = await searchKhmerWords({
        q: trimmed,
        documentId: docFilter ? Number(docFilter) : null,
        exact,
      });
      setResults(data);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Search failed. Please try again.'
      );
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  // Real-time debounced search whenever query, document filter, or exact match changes
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) return;

    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setErrorMessage('');
      setHasSearched(true);
      searchKhmerWords({
        q: trimmed,
        documentId: selectedDocId ? Number(selectedDocId) : null,
        exact: exactMatch,
      })
        .then((data) => {
          if (!active) return;
          setResults(data);
        })
        .catch((err: unknown) => {
          if (!active) return;
          setErrorMessage(
            err instanceof Error ? err.message : 'Search failed. Please try again.'
          );
          setResults([]);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query, selectedDocId, exactMatch]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(query, selectedDocId, exactMatch);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-8">
      <div className="text-center max-w-2xl mx-auto space-y-2">
        <span className="inline-block px-3 py-1 rounded-full bg-sky-50 text-sky-900 border border-sky-200 text-xs font-semibold">
          {t('Database-Backed Search Engine', 'ម៉ាស៊ីនស្វែងរកក្នុងមូលដ្ឋានទិន្នន័យ')}
        </span>
        <h1 className="text-3xl font-bold text-slate-900">
          {t('Search Khmer Words & Phrases', 'ស្វែងរកពាក្យ និងឃ្លាខ្មែរ')}
        </h1>
        <p className="text-sm sm:text-base text-slate-600">
          {t(
            'Search across all processed Khmer PDFs and jump directly to the exact page, line, and word location.',
            'ស្វែងរកទូទាំងឯកសារ PDF ខ្មែរដែលបានដំណើរការរួច ហើយចុចបើកទៅទំព័រ និងបន្ទាត់ពិតប្រាកដ។'
          )}
        </p>
      </div>

      {/* Search Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs space-y-4"
      >
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1 relative">
            <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                const val = e.target.value;
                setQuery(val);
                if (!val.trim()) {
                  setHasSearched(false);
                  setResults([]);
                  setErrorMessage('');
                }
              }}
              placeholder="ស្វែងរកពាក្យខ្មែរ..."
              className="w-full pl-12 pr-10 py-3.5 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-cyan-600"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setHasSearched(false);
                  setResults([]);
                  setErrorMessage('');
                }}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-sky-900 hover:bg-sky-950 disabled:bg-slate-300 text-white text-sm font-semibold shadow-xs transition-colors cursor-pointer"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Search className="w-4 h-4" />
            )}
            <span>{t('Search', 'ស្វែងរក')}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-2">
            <label htmlFor="doc-filter" className="font-medium text-slate-600">
              {t('Scope:', 'វិសាលភាព៖')}
            </label>
            <select
              id="doc-filter"
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-cyan-500"
            >
              <option value="">{t('All Documents', 'គ្រប់ឯកសារទាំងអស់')}</option>
              {documents.map((doc) => (
                <option key={doc.id} value={String(doc.id)}>
                  {doc.filename}
                </option>
              ))}
            </select>
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700">
            <input
              type="checkbox"
              checked={exactMatch}
              onChange={(e) => setExactMatch(e.target.checked)}
              className="rounded accent-sky-900"
            />
            <span>{t('Exact word match', 'ស្វែងរកពាក្យដូចគ្នាទាំងស្រុង')}</span>
          </label>
        </div>
      </form>

      {errorMessage && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3 text-sm text-red-800">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Pre-Search Guide */}
      {!hasSearched && !loading && (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
          <Search className="w-10 h-10 text-cyan-600 mx-auto" />
          <h2 className="text-base font-bold text-slate-900">
            {documents.length > 0
              ? t(
                  `${documents.length} processed ${documents.length === 1 ? 'document is' : 'documents are'} ready to search`,
                  `មានឯកសារចំនួន ${documents.length} រួចរាល់សម្រាប់ស្វែងរក`
                )
              : t('No processed documents indexed yet', 'មិនទាន់មានឯកសារដែលបានដំណើរការនៅឡើយទេ')}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
            {documents.length > 0
              ? t(
                  'Enter any Khmer word or phrase above to find its exact document, page number, line number, and highlighted position.',
                  'វាយបញ្ចូលពាក្យ ឬឃ្លាខ្មែរខាងលើ ដើម្បីស្វែងរកឯកសារ ទំព័រ បន្ទាត់ និងទីតាំងពិតប្រាកដ។'
                )
              : t(
                  'Upload a Khmer PDF and run recognition first so its words are indexed in the database.',
                  'សូមផ្ទុកឡើង PDF ខ្មែរ និងដំណើរការទទួលស្គាល់អក្សរជាមុនសិន។'
                )}
          </p>
          {documents.length === 0 && (
            <Link
              to="/upload"
              className="inline-flex items-center px-5 py-2.5 rounded-xl bg-sky-900 hover:bg-sky-950 text-white text-xs font-semibold"
            >
              {t('Upload Khmer PDF', 'ផ្ទុកឡើង PDF ខ្មែរ')}
            </Link>
          )}
        </div>
      )}

      {/* Loading Skeleton during Search */}
      {loading && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start animate-pulse">
          <div className="lg:col-span-6 space-y-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3"
              >
                <div className="flex items-center gap-2">
                  <div className="h-4 bg-slate-200 rounded w-36" />
                  <div className="h-5 bg-slate-200 rounded-full w-16" />
                  <div className="h-5 bg-slate-200 rounded-full w-16" />
                </div>
                <div className="h-12 bg-slate-100 rounded-xl w-full" />
              </div>
            ))}
          </div>
          <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
            <div className="h-8 bg-slate-100 rounded-lg w-full" />
            <div className="h-[380px] bg-slate-100 rounded-xl w-full" />
          </div>
        </div>
      )}

      {/* Search Results */}
      {hasSearched && !loading && (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-sm text-slate-600">
            <span>
              {t(
                `Found ${results.length} matching ${results.length === 1 ? 'occurrence' : 'occurrences'}`,
                `រកឃើញលទ្ធផលត្រូវគ្នាចំនួន ${results.length}`
              )}
            </span>
          </div>

          {results.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
              <Search className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-base font-semibold text-slate-900">
                {t('No matching Khmer words found', 'រកមិនឃើញពាក្យខ្មែរដែលត្រូវគ្នាទេ')}
              </p>
              <p className="text-xs text-slate-500">
                {t(
                  'Try another Khmer keyword, disable exact match, or ensure your PDF has finished processing.',
                  'សូមសាកល្បងពាក្យខ្មែរផ្សេងទៀត ឬពិនិត្យថា PDF របស់អ្នកបានដំណើរការរួចរាល់ហើយ។'
                )}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {results.map((item, idx) => (
                <div
                  key={`${item.document_id}-${item.page_number}-${item.line_number}-${item.word_id ?? idx}`}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs hover:border-cyan-300 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                        <FileText className="w-4 h-4 text-cyan-600" />
                        {item.filename}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-950 border border-sky-200 font-semibold">
                        {t('Page', 'ទំព័រ')} {item.page_number}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-semibold">
                        {t('Line', 'បន្ទាត់')} {item.line_number}
                      </span>
                    </div>

                    {item.surrounding_text ? (
                      <p className="text-sm sm:text-base text-slate-800 bg-slate-50 rounded-xl px-4 py-3 border border-slate-100 leading-relaxed">
                        <HighlightedContext text={item.surrounding_text} keyword={query} />
                      </p>
                    ) : (
                      <p className="text-sm font-bold text-sky-950">
                        {item.recognized_text}
                      </p>
                    )}
                  </div>

                  <Link
                    to={`/viewer/${item.document_id}?page=${item.page_number}&line=${item.line_number}${
                      item.word_id ? `&wordId=${item.word_id}` : ''
                    }&q=${encodeURIComponent(query)}`}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-sky-900 hover:bg-sky-950 text-white text-xs sm:text-sm font-semibold shrink-0 transition-colors"
                  >
                    <MapPin className="w-4 h-4" />
                    <span>{t('Open at This Spot', 'បើកនៅត្រង់នេះ')}</span>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
