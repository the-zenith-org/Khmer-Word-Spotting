import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Cpu,
  Eye,
  FolderOpen,
  Loader2,
  Search,
  Upload,
  XCircle,
} from 'lucide-react';
import WorkflowStepper from '../components/WorkflowStepper';
import { useLanguage } from '../context/useLanguage';
import { cancelProcessingJob, fetchJobStatus } from '../services/documentService';
import type { ProcessingJob } from '../types/type';

const STAGES = [
  { key: 'PDF Upload', en: 'PDF Upload', km: 'ផ្ទុកឡើង PDF' },
  { key: 'PDF Page Extraction', en: 'PDF Page Extraction', km: 'ស្រង់ទំព័រ PDF' },
  { key: 'Khmer Text Detection', en: 'Khmer Text Detection', km: 'រកទីតាំងអក្សរខ្មែរ' },
  { key: 'Khmer Text Recognition', en: 'Khmer Text Recognition', km: 'ទទួលស្គាល់អក្សរខ្មែរ' },
  { key: 'Word and Line Extraction', en: 'Word and Line Extraction', km: 'ស្រង់ពាក្យ និងបន្ទាត់' },
  { key: 'Database Storage', en: 'Database Storage', km: 'រក្សាទុកក្នុងមូលដ្ឋានទិន្នន័យ' },
  { key: 'Processing Completed', en: 'Processing Completed', km: 'ដំណើរការបានបញ្ចប់' },
];

export default function ProcessingPage() {
  const { jobId } = useParams<{ jobId: string }>();
  const location = useLocation();
  const { t } = useLanguage();

  const initialJob = (location.state as { job?: ProcessingJob } | null)?.job || null;
  const [job, setJob] = useState<ProcessingJob | null>(initialJob);
  const [cancelling, setCancelling] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleCancel = async () => {
    if (!job || cancelling) return;
    setCancelling(true);
    setErrorMessage('');
    try {
      const updated = await cancelProcessingJob(job.id);
      setJob(updated);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to cancel processing.'
      );
    } finally {
      setCancelling(false);
    }
  };

  useEffect(() => {
    const id = Number(jobId);
    if (!id) return;

    let active = true;
    let timer: number | undefined;

    const poll = async () => {
      try {
        const latest = await fetchJobStatus(id);
        if (!active) return;
        setJob(latest);
        if (latest.job_status === 'queued' || latest.job_status === 'processing') {
          timer = window.setTimeout(() => void poll(), 1200);
        }
      } catch (err: unknown) {
        if (active) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Unable to fetch job status.'
          );
        }
      }
    };

    void poll();
    return () => {
      active = false;
      if (timer) window.clearTimeout(timer);
    };
  }, [jobId]);

  const currentStageIndex = job
    ? Math.max(0, STAGES.findIndex((s) => s.key === job.processing_stage))
    : 0;
  const activeStageLabel =
    STAGES[currentStageIndex]
      ? t(STAGES[currentStageIndex].en, STAGES[currentStageIndex].km)
      : job?.processing_stage || '';

  const completedViewerPath =
    job?.job_status === 'completed' ? `/viewer/${job.document_id}` : null;
  if (completedViewerPath) {
    return <Navigate to={completedViewerPath} replace />;
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8">
      <WorkflowStepper currentStep={3} />
      <div className="text-center space-y-2">
        <span className="inline-block px-3 py-1 rounded-full bg-sky-50 text-sky-900 border border-sky-200 text-xs font-semibold">
          {t('Background Processing Job', 'ដំណើរការនៅផ្ទៃខាងក្រោយ')}
        </span>
        <h1 className="text-3xl font-bold text-slate-900">
          {t('Document Processing Dashboard', 'ផ្ទាំងតាមដានដំណើរការឯកសារ')}
        </h1>
        <p className="text-sm text-slate-600">
          {t(
            'You can safely leave this page and check status later in My Documents.',
            'អ្នកអាចចាកចេញពីទំព័រនេះ ហើយពិនិត្យស្ថានភាពពេលក្រោយនៅក្នុង My Documents។'
          )}
        </p>
      </div>

      {errorMessage && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3 text-sm text-red-800">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {job && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-6">
          {/* Job Metadata */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-6 border-b border-slate-100">
            <div>
              <p className="text-xs text-slate-500">{t('Document', 'ឯកសារ')}</p>
              <p className="text-sm font-bold text-slate-900 truncate mt-0.5">
                {job.document_name || `#${job.document_id}`}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">{t('Selected Model', 'ម៉ូដែលដែលបានជ្រើស')}</p>
              <p className="text-sm font-bold text-slate-900 truncate mt-0.5">
                {job.model_id}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">{t('Pages', 'ទំព័រ')}</p>
              <p className="text-sm font-bold text-slate-900 mt-0.5">
                {job.current_page} / {job.total_pages}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">{t('Status', 'ស្ថានភាព')}</p>
              <p
                className={`text-sm font-bold capitalize mt-0.5 ${
                  job.job_status === 'completed'
                    ? 'text-sky-900'
                    : job.job_status === 'failed'
                    ? 'text-red-700'
                    : 'text-amber-700'
                }`}
              >
                {job.job_status === 'completed'
                  ? t('Completed', 'បានបញ្ចប់')
                  : job.job_status === 'failed'
                  ? t('Failed', 'បរាជ័យ')
                  : job.job_status === 'cancelled'
                  ? t('Cancelled', 'បានបោះបង់')
                  : t('Processing', 'កំពុងដំណើរការ')}
              </p>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">
                {t('Stage:', 'ដំណាក់កាល៖')} {activeStageLabel}
              </span>
              <span className="font-bold text-sky-900">{job.progress}%</span>
            </div>
            <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                style={{ width: `${job.progress}%` }}
                className={`h-full transition-all duration-300 ${
                  job.job_status === 'failed' ? 'bg-red-600' : 'bg-cyan-600'
                }`}
              />
            </div>
            <p className="text-[11px] text-slate-400">
              {t('Started:', 'ចាប់ផ្តើម៖')} {new Date(job.started_at).toLocaleString()}
              {job.completed_at
                ? ` • ${t('Completed:', 'បញ្ចប់៖')} ${new Date(job.completed_at).toLocaleString()}`
                : ''}
            </p>
          </div>

          {/* 7 Stages Checklist */}
          <div className="space-y-3 pt-2">
            {STAGES.map((stage, idx) => {
              const isCompleted =
                job.job_status === 'completed' || currentStageIndex > idx;
              const isCurrent =
                job.job_status === 'processing' && currentStageIndex === idx;
              return (
                <div key={stage.key} className="flex items-center gap-3">
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                      isCompleted
                        ? 'bg-cyan-600 text-white'
                        : isCurrent
                        ? 'bg-sky-100 text-sky-950 ring-2 ring-cyan-500'
                        : 'bg-slate-100 text-slate-400 border border-slate-200'
                    }`}
                  >
                    {isCompleted ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                  </div>
                  <span
                    className={`text-xs sm:text-sm flex-1 ${
                      isCompleted
                        ? 'text-slate-900 font-medium'
                        : isCurrent
                        ? 'text-sky-950 font-bold'
                        : 'text-slate-400'
                    }`}
                  >
                    {t(stage.en, stage.km)}
                  </span>
                  {isCurrent && (
                    <Loader2 className="w-4 h-4 text-cyan-600 animate-spin" />
                  )}
                  {isCompleted && (
                    <CheckCircle2 className="w-4 h-4 text-cyan-600" />
                  )}
                </div>
              );
            })}
          </div>

          {/* Failure Message */}
          {job.job_status === 'failed' && job.error_message && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-xs text-red-800">
              <strong>Error:</strong> {job.error_message}
            </div>
          )}

          {/* Cancelled Banner */}
          {job.job_status === 'cancelled' && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center gap-2.5 text-xs sm:text-sm text-amber-900">
              <XCircle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                {t(
                  'Processing was cancelled. You can choose another AI model or upload a different file.',
                  'ដំណើរការត្រូវបានបោះបង់។ អ្នកអាចជ្រើសរើសម៉ូដែល AI ផ្សេង ឬផ្ទុកឡើងឯកសារថ្មី។'
                )}
              </span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/documents"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold"
            >
              <FolderOpen className="w-4 h-4" />
              <span>{t('My Documents', 'ឯកសាររបស់ខ្ញុំ')}</span>
            </Link>

            {(job.job_status === 'processing' || job.job_status === 'queued') && (
              <button
                type="button"
                disabled={cancelling}
                onClick={() => void handleCancel()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 hover:bg-red-100 text-red-700 text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                {cancelling ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <XCircle className="w-4 h-4" />
                )}
                <span>
                  {cancelling
                    ? t('Cancelling...', 'កំពុងបោះបង់...')
                    : t('Cancel Processing', 'បោះបង់ដំណើរការ')}
                </span>
              </button>
            )}

            {(job.job_status === 'cancelled' || job.job_status === 'failed') && (
              <div className="flex flex-wrap gap-2.5">
                <Link
                  to={`/models?docId=${job.document_id}`}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-900 hover:bg-sky-950 text-white text-xs sm:text-sm font-semibold"
                >
                  <Cpu className="w-4 h-4" />
                  <span>{t('Select Another Model', 'ជ្រើសរើសម៉ូដែលផ្សេង')}</span>
                </Link>
                <Link
                  to="/upload"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold"
                >
                  <Upload className="w-4 h-4" />
                  <span>{t('Upload New File', 'ផ្ទុកឡើងឯកសារថ្មី')}</span>
                </Link>
              </div>
            )}

            {job.job_status === 'completed' && (
              <div className="flex flex-wrap gap-2.5">
                <Link
                  to={`/viewer/${job.document_id}?page=1`}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-cyan-300 hover:bg-sky-50 text-sky-950 text-xs sm:text-sm font-semibold"
                >
                  <Eye className="w-4 h-4" />
                  <span>{t('View Document', 'មើលឯកសារ')}</span>
                </Link>
                <Link
                  to={`/search?docId=${job.document_id}`}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-900 hover:bg-sky-950 text-white text-xs sm:text-sm font-semibold"
                >
                  <Search className="w-4 h-4" />
                  <span>{t('Search Khmer Words', 'ស្វែងរកពាក្យខ្មែរ')}</span>
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
