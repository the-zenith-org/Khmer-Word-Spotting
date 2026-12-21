import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  FileText,
  Loader2,
  Play,
} from 'lucide-react';
import PdfPreview from '../components/PdfPreview';
import WorkflowStepper from '../components/WorkflowStepper';
import { useLanguage } from '../context/useLanguage';
import {
  API_BASE_URL,
  fetchAvailableModels,
  fetchDocumentById,
  startDocumentProcessing,
} from '../services/documentService';
import type { DocumentItem, WeightModelInfo } from '../types/type';

function getDocumentPreviewUrl(document: DocumentItem): string {
  const apiBaseUrl = API_BASE_URL.replace(/\/$/, '');
  if (document.filename.toLowerCase().endsWith('.pdf')) {
    return `${apiBaseUrl}/api/documents/${document.id}/file`;
  }

  const storedFileName = document.file_path.split(/[\\/]/).pop();
  return storedFileName
    ? `${apiBaseUrl}/uploads/${encodeURIComponent(storedFileName)}`
    : '';
}

export default function ModelSelectPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { t } = useLanguage();

  const docIdParam = Number(searchParams.get('docId') || 0);
  const stateDoc = (location.state as { document?: DocumentItem } | null)?.document;

  const [documentItem, setDocumentItem] = useState<DocumentItem | null>(stateDoc || null);
  const [models, setModels] = useState<WeightModelInfo[]>([]);
  const [selectedModelId, setSelectedModelId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const documentPreviewUrl = documentItem
    ? getDocumentPreviewUrl(documentItem)
    : '';

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [{ models: modelList, backendOnline }, doc] = await Promise.all([
          fetchAvailableModels(),
          !stateDoc && docIdParam > 0 ? fetchDocumentById(docIdParam) : Promise.resolve(stateDoc || null),
        ]);
        if (!active) return;
        if (!backendOnline) {
          setErrorMessage('Backend API is offline. Please start the backend server.');
        } else {
          setModels(modelList);
          const def = modelList.find((m) => m.is_default) || modelList[0];
          if (def) setSelectedModelId(def.id);
        }
        if (doc) setDocumentItem(doc);
      } catch (err: unknown) {
        if (active) {
          setErrorMessage(err instanceof Error ? err.message : 'Failed to load models.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [docIdParam, stateDoc]);

  const handleStartRecognition = async () => {
    if (!documentItem || !selectedModelId || starting) return;
    setStarting(true);
    setErrorMessage('');
    try {
      const job = await startDocumentProcessing(documentItem.id, selectedModelId, 0.25);
      navigate(`/processing/${job.id}`, { state: { job } });
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not start recognition.');
      setStarting(false);
    }
  };

  if (!loading && !documentItem) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
        <FileText className="w-12 h-12 text-sky-900 mx-auto" />
        <h1 className="text-2xl font-bold text-slate-900">
          {t('No Document Selected', 'មិនទាន់មានឯកសារត្រូវបានជ្រើសរើស')}
        </h1>
        <p className="text-sm text-slate-600">
          {t('Please upload a Khmer PDF document first before selecting an AI model.', 'សូមផ្ទុកឡើងឯកសារ PDF ខ្មែរជាមុនសិន។')}
        </p>
        <Link
          to="/upload"
          className="inline-flex items-center px-6 py-3 rounded-xl bg-sky-900 hover:bg-sky-950 text-white text-sm font-semibold"
        >
          {t('Upload Document', 'ផ្ទុកឡើងឯកសារ')}
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-8">
      <WorkflowStepper currentStep={2} />
      <div className="text-center max-w-2xl mx-auto space-y-2">
        <span className="inline-block px-3 py-1 rounded-full bg-sky-50 text-sky-900 border border-sky-200 text-xs font-semibold">
          {t('Step 2: Model Selection', 'ជំហានទី ២៖ ជ្រើសរើសម៉ូដែល AI')}
        </span>
        <h1 className="text-3xl font-bold text-slate-900">
          {t('Select an AI Detection Model', 'ជ្រើសរើសម៉ូដែល AI មួយ')}
        </h1>
        {documentItem && (
          <p className="text-sm text-slate-600">
            {t('Document:', 'ឯកសារ៖')}{' '}
            <strong className="text-slate-900">{documentItem.filename}</strong> (
            {documentItem.total_pages} {t('pages', 'ទំព័រ')})
          </p>
        )}
      </div>

      {documentItem && (
        documentPreviewUrl ? (
          documentItem.filename.toLowerCase().endsWith('.pdf') ? (
            <PdfPreview source={documentPreviewUrl} />
          ) : (
            <div className="flex justify-center rounded-xl border border-slate-200 bg-slate-100 p-4">
              <img
                src={documentPreviewUrl}
                alt={documentItem.filename}
                className="max-h-[80vh] max-w-full rounded-lg bg-white object-contain shadow-sm"
              />
            </div>
          )
        ) : (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {t('Unable to preview this document.', 'មិនអាចបង្ហាញឯកសារនេះបានទេ។')}
          </p>
        )
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 animate-pulse">
          {[1, 2, 3, 4].map((card) => (
            <div
              key={card}
              className="rounded-2xl p-6 border border-slate-200 bg-white space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-slate-200" />
                <div className="h-4 bg-slate-200 rounded w-14" />
              </div>
              <div className="space-y-2">
                <div className="h-4 bg-slate-200 rounded w-32" />
                <div className="h-3 bg-slate-100 rounded w-full" />
                <div className="h-3 bg-slate-100 rounded w-3/4" />
              </div>
              <div className="pt-3 border-t border-slate-100 flex justify-between">
                <div className="h-3 bg-slate-200 rounded w-14" />
                <div className="h-3 bg-slate-200 rounded w-12" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {models.map((model, idx) => {
            const isSelected = selectedModelId === model.id;
            return (
              <button
                key={model.id}
                type="button"
                onClick={() => setSelectedModelId(model.id)}
                className={`text-left rounded-2xl p-6 border-2 transition-all flex flex-col justify-between gap-5 cursor-pointer ${
                  isSelected
                    ? 'border-cyan-600 bg-sky-50/70 shadow-sm ring-2 ring-sky-200'
                    : 'border-slate-200 bg-white hover:border-cyan-300'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                        isSelected
                          ? 'bg-sky-900 text-white'
                          : 'bg-sky-50 text-sky-900 border border-sky-100'
                      }`}
                    >
                      <Cpu className="w-5 h-5" />
                    </div>
                    {isSelected ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-900 text-white text-[11px] font-semibold">
                        <CheckCircle2 className="w-3 h-3" />
                        {t('Selected', 'បានជ្រើស')}
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-slate-400">
                        {t(`Model ${idx + 1}`, `ម៉ូដែល ${idx + 1}`)}
                      </span>
                    )}
                  </div>

                  <div>
                    <h2 className="text-sm font-bold text-slate-900 break-words">
                      {model.name}
                    </h2>
                    <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                      {model.description}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200/70 flex items-center justify-between text-xs">
                  <span className="text-slate-500">{model.size_mb} MB</span>
                  <span className={isSelected ? 'font-bold text-sky-900' : 'text-slate-600'}>
                    {isSelected ? t('Active', 'កំពុងប្រើ') : t('Select', 'ជ្រើសរើស')}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {errorMessage && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3 text-sm text-red-800">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="flex justify-center pt-2">
        <button
          type="button"
          disabled={!documentItem || !selectedModelId || starting || loading}
          onClick={() => void handleStartRecognition()}
          className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl bg-sky-900 hover:bg-sky-950 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
        >
          {starting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{t('Starting Recognition...', 'កំពុងចាប់ផ្តើម...')}</span>
            </>
          ) : (
            <>
              <Play className="w-4 h-4" />
              <span>{t('Start Recognition', 'ចាប់ផ្តើមទទួលស្គាល់អក្សរ')}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
