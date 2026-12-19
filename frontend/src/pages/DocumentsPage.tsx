import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Clock,
  Eye,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useLanguage } from '../context/useLanguage';
import { deleteDocumentById, fetchDocuments } from '../services/documentService';
import type { DocumentItem } from '../types/type';

export default function DocumentsPage() {
  const { t } = useLanguage();
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    setErrorMessage('');
    try {
      const docs = await fetchDocuments();
      setDocuments(docs);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to load documents.'
      );
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetchDocuments()
      .then((docs) => {
        if (!active) return;
        setDocuments(docs);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to load documents.'
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    return documents
      .filter((doc) => {
        const matchesName = doc.filename
          .toLowerCase()
          .includes(searchQuery.trim().toLowerCase());
        const matchesStatus =
          statusFilter === 'all' || doc.status === statusFilter;
        return matchesName && matchesStatus;
      })
      .sort((a, b) => {
        const tA = new Date(a.created_at).getTime();
        const tB = new Date(b.created_at).getTime();
        return sortOrder === 'newest' ? tB - tA : tA - tB;
      });
  }, [documents, searchQuery, statusFilter, sortOrder]);

  const handleDelete = async (docId: number) => {
    setDeletingId(docId);
    setErrorMessage('');
    try {
      await deleteDocumentById(docId);
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to delete document.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">
            {t('My Documents', 'ឯកសាររបស់ខ្ញុំ')}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {t(
              'Manage uploaded Khmer PDFs, monitor processing jobs, and search extracted words.',
              'គ្រប់គ្រងឯកសារ PDF ខ្មែរ ពិនិត្យស្ថានភាពដំណើរការ និងស្វែងរកពាក្យដែលបានស្រង់។'
            )}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={refreshing}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{t('Refresh', 'ផ្ទុកឡើងវិញ')}</span>
          </button>

          <Link
            to="/upload"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-sky-900 hover:bg-sky-950 text-white text-sm font-semibold shadow-xs"
          >
            <Upload className="w-4 h-4" />
            <span>{t('Upload PDF', 'ផ្ទុកឡើង PDF')}</span>
          </Link>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-6 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('Search by document name...', 'ស្វែងរកតាមឈ្មោះឯកសារ...')}
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500"
          />
        </div>

        <div className="sm:col-span-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
          >
            <option value="all">{t('All Statuses', 'គ្រប់ស្ថានភាពទាំងអស់')}</option>
            <option value="completed">{t('Completed', 'បានបញ្ចប់')}</option>
            <option value="processing">{t('Processing', 'កំពុងដំណើរការ')}</option>
            <option value="pending">{t('Pending', 'រង់ចាំ')}</option>
            <option value="cancelled">{t('Cancelled', 'បានបោះបង់')}</option>
            <option value="failed">{t('Failed', 'បរាជ័យ')}</option>
          </select>
        </div>

        <div className="sm:col-span-3">
          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest')}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
          >
            <option value="newest">{t('Newest First', 'ថ្មីបំផុតមុន')}</option>
            <option value="oldest">{t('Oldest First', 'ចាស់បំផុតមុន')}</option>
          </select>
        </div>
      </div>

      {errorMessage && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3 text-sm text-red-800">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs p-5 space-y-4 animate-pulse">
          {[1, 2, 3, 4].map((row) => (
            <div key={row} className="flex items-center justify-between gap-4 py-2">
              <div className="flex items-center gap-3 flex-1">
                <div className="w-9 h-9 rounded-lg bg-slate-200 shrink-0" />
                <div className="h-4 bg-slate-200 rounded w-44" />
              </div>
              <div className="h-3.5 bg-slate-200 rounded w-20 hidden sm:block" />
              <div className="h-3.5 bg-slate-200 rounded w-12 hidden md:block" />
              <div className="h-6 bg-slate-200 rounded-full w-20" />
              <div className="h-8 bg-slate-200 rounded-lg w-28" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
          <FileText className="w-10 h-10 text-sky-900 mx-auto" />
          <h2 className="text-base font-bold text-slate-900">
            {t('No documents found', 'មិនមានឯកសារទេ')}
          </h2>
          <p className="text-sm text-slate-500">
            {t(
              'Upload a Khmer PDF document to start recognizing and indexing words.',
              'សូមផ្ទុកឡើងឯកសារ PDF ខ្មែរ ដើម្បីចាប់ផ្តើមទទួលស្គាល់អក្សរ។'
            )}
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Card Layout (< md) */}
          <div className="md:hidden space-y-3">
            {filtered.map((doc) => (
              <div
                key={doc.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-sky-50 text-sky-900 border border-sky-100 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {doc.filename}
                      </p>
                      <p className="text-xs text-slate-500">
                        {new Date(doc.created_at).toLocaleDateString()} • {doc.total_pages}{' '}
                        {t('pages', 'ទំព័រ')} • {doc.word_count} {t('words', 'ពាក្យ')}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                      doc.status === 'completed'
                        ? 'bg-sky-50 text-sky-900 border border-sky-200'
                        : doc.status === 'failed'
                        ? 'bg-red-50 text-red-700 border border-red-200'
                        : 'bg-amber-50 text-amber-900 border border-amber-200'
                    }`}
                  >
                    {doc.status === 'completed'
                      ? t('Completed', 'បានបញ្ចប់')
                      : doc.status === 'failed'
                      ? t('Failed', 'បរាជ័យ')
                      : doc.status === 'cancelled'
                      ? t('Cancelled', 'បានបោះបង់')
                      : doc.status === 'processing'
                      ? t('Processing', 'កំពុងដំណើរការ')
                      : t('Pending', 'រង់ចាំ')}
                  </span>
                </div>

                {doc.selected_model_id && (
                  <p className="text-xs text-slate-500">
                    {t('Model:', 'ម៉ូដែល៖')} <span className="font-medium text-slate-700">{doc.selected_model_id}</span>
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  {doc.status === 'processing' && doc.latest_job_id && (
                    <Link
                      to={`/processing/${doc.latest_job_id}`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-50 text-amber-900 text-xs font-semibold"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>{t('Status', 'ស្ថានភាព')}</span>
                    </Link>
                  )}
                  {(doc.status === 'pending' || doc.status === 'cancelled' || doc.status === 'failed') && (
                    <Link
                      to={`/models?docId=${doc.id}`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-900 text-white text-xs font-semibold"
                    >
                      <span>{t('Process', 'ដំណើរការ')}</span>
                    </Link>
                  )}
                  <Link
                    to={`/viewer/${doc.id}?page=1&mode=view`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-50 text-sky-950 text-xs font-semibold"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{t('View', 'មើល')}</span>
                  </Link>
                  {doc.status === 'completed' && (
                    <Link
                      to={`/viewer/${doc.id}?page=1&mode=search`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>{t('Search', 'ស្វែងរក')}</span>
                    </Link>
                  )}
                  <button
                    type="button"
                    disabled={deletingId === doc.id}
                    onClick={() =>
                      confirmDeleteId === doc.id
                        ? (setConfirmDeleteId(null), void handleDelete(doc.id))
                        : setConfirmDeleteId(doc.id)
                    }
                    className={`ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      confirmDeleteId === doc.id
                        ? 'bg-red-600 text-white'
                        : 'text-slate-500 hover:text-red-600 hover:bg-red-50'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      {confirmDeleteId === doc.id ? t('Confirm', 'បញ្ជាក់') : t('Delete', 'លុប')}
                    </span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop & Tablet Table Layout (md+) */}
          <div className="hidden md:block bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="py-3.5 px-5 font-semibold">{t('Document', 'ឯកសារ')}</th>
                  <th className="py-3.5 px-4 font-semibold">{t('Uploaded', 'បានផ្ទុកឡើង')}</th>
                  <th className="py-3.5 px-4 font-semibold">{t('Pages', 'ទំព័រ')}</th>
                  <th className="py-3.5 px-4 font-semibold">{t('Model', 'ម៉ូដែល')}</th>
                  <th className="py-3.5 px-4 font-semibold">{t('Words', 'ពាក្យ')}</th>
                  <th className="py-3.5 px-4 font-semibold">{t('Status', 'ស្ថានភាព')}</th>
                  <th className="py-3.5 px-5 font-semibold text-right">{t('Actions', 'សកម្មភាព')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-5 font-semibold text-slate-900">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-sky-50 text-sky-900 border border-sky-100 flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                        <span className="truncate max-w-[220px]" title={doc.filename}>
                          {doc.filename}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      {new Date(doc.created_at).toLocaleDateString()}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-700">{doc.total_pages}</td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      {doc.selected_model_id || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold text-slate-800">
                      {doc.word_count}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          doc.status === 'completed'
                            ? 'bg-sky-50 text-sky-900 border border-sky-200'
                            : doc.status === 'failed'
                            ? 'bg-red-50 text-red-700 border border-red-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {doc.status === 'completed'
                          ? t('Completed', 'បានបញ្ចប់')
                          : doc.status === 'failed'
                          ? t('Failed', 'បរាជ័យ')
                          : doc.status === 'cancelled'
                          ? t('Cancelled', 'បានបោះបង់')
                          : doc.status === 'processing'
                          ? t('Processing', 'កំពុងដំណើរការ')
                          : t('Pending', 'រង់ចាំ')}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {doc.status === 'processing' && doc.latest_job_id && (
                          <Link
                            to={`/processing/${doc.latest_job_id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-900 text-xs font-semibold hover:bg-amber-100"
                          >
                            <Clock className="w-3.5 h-3.5" />
                            <span>{t('Status', 'ស្ថានភាព')}</span>
                          </Link>
                        )}
                        {(doc.status === 'pending' || doc.status === 'cancelled' || doc.status === 'failed') && (
                          <Link
                            to={`/models?docId=${doc.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-900 text-white text-xs font-semibold hover:bg-sky-950"
                          >
                            <span>{t('Process', 'ដំណើរការ')}</span>
                          </Link>
                        )}
                        <Link
                          to={`/viewer/${doc.id}?page=1&mode=view`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 text-sky-950 text-xs font-semibold hover:bg-sky-100"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{t('View', 'មើល')}</span>
                        </Link>
                        {doc.status === 'completed' && (
                          <Link
                            to={`/viewer/${doc.id}?page=1&mode=search`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-100"
                          >
                            <Search className="w-3.5 h-3.5" />
                            <span>{t('Search', 'ស្វែងរក')}</span>
                          </Link>
                        )}
                        {confirmDeleteId === doc.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={deletingId === doc.id}
                              onClick={() => {
                                setConfirmDeleteId(null);
                                void handleDelete(doc.id);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                            >
                              {deletingId === doc.id && (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              )}
                              <span>{t('Confirm', 'បញ្ជាក់')}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium cursor-pointer"
                            >
                              {t('Cancel', 'បោះបង់')}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={deletingId === doc.id}
                            onClick={() => setConfirmDeleteId(doc.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            title="Delete document"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        </>
      )}
    </div>
  );
}
