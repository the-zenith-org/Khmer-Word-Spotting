import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  FileText,
  Loader2,
  Play,
  UploadCloud,
  X,
} from 'lucide-react';
import WorkflowStepper from '../components/WorkflowStepper';
import { useLanguage } from '../context/useLanguage';
import {
  deleteDocumentById,
  fetchAvailableModels,
  startDocumentProcessing,
  uploadPdfDocument,
} from '../services/documentService';
import type { DocumentItem, WeightModelInfo } from '../types/type';

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png'];

export default function UploadPage() {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string>('');
  const [uploadedDoc, setUploadedDoc] = useState<DocumentItem | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const [models, setModels] = useState<WeightModelInfo[]>([]);
  const [selectedModelId, setSelectedModelId] = useState<string>('');
  const [starting, setStarting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let active = true;
    fetchAvailableModels().then(({ models: list, backendOnline }) => {
      if (!active || !backendOnline) return;
      setModels(list);
      const def = list.find((m) => m.is_default) || list[0];
      if (def) setSelectedModelId(def.id);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (pdfPreviewUrl) {
        URL.revokeObjectURL(pdfPreviewUrl);
      }
    };
  }, [pdfPreviewUrl]);

  const handleFileSelected = async (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setErrorMessage(
        t(
          'Unsupported file format. Please upload a PDF, JPG, JPEG, or PNG file.',
          'ទម្រង់ឯកសារមិនត្រឹមត្រូវ។ សូមផ្ទុកឡើងឯកសារ PDF, JPG, JPEG, ឬ PNG។'
        )
      );
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setErrorMessage(
        t('File size exceeds the 25 MB limit.', 'ទំហំឯកសារលើសពីដែនកំណត់ 25 MB។')
      );
      return;
    }

    if (pdfPreviewUrl) {
      URL.revokeObjectURL(pdfPreviewUrl);
    }

    if (uploadedDoc) {
      void deleteDocumentById(uploadedDoc.id).catch(() => {});
    }

    setErrorMessage('');
    setSelectedFile(file);
    setPdfPreviewUrl(URL.createObjectURL(file));
    setUploadedDoc(null);
    setIsUploading(true);

    try {
      const doc = await uploadPdfDocument(file);
      setUploadedDoc(doc);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to upload PDF document.'
      );
      setUploadedDoc(null);
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemove = () => {
    if (pdfPreviewUrl) {
      URL.revokeObjectURL(pdfPreviewUrl);
    }
    if (uploadedDoc) {
      void deleteDocumentById(uploadedDoc.id).catch(() => {});
    }
    setSelectedFile(null);
    setPdfPreviewUrl('');
    setUploadedDoc(null);
    setErrorMessage('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleStartRecognition = async () => {
    if (!uploadedDoc || !selectedModelId || starting) return;
    setStarting(true);
    setErrorMessage('');
    try {
      const job = await startDocumentProcessing(uploadedDoc.id, selectedModelId, 0.25);
      navigate(`/processing/${job.id}`, { state: { job } });
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not start recognition.'
      );
      setStarting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-8">
      <WorkflowStepper currentStep={uploadedDoc ? 2 : 1} />

      <div className="text-center max-w-2xl mx-auto space-y-2">
        <h1 className="text-3xl font-bold text-slate-900">
          {t('Upload & Recognize Khmer Document', 'ផ្ទុកឡើង និងទទួលស្គាល់ឯកសារខ្មែរ')}
        </h1>
        <p className="text-sm sm:text-base text-slate-600">
          {t(
            'Drop your PDF or image below, choose an AI model, and we will extract every Khmer word so you can search it anytime.',
            'ទម្លាក់ឯកសារ PDF ឬរូបភាពខាងក្រោម ជ្រើសរើសម៉ូដែល AI ហើយប្រព័ន្ធនឹងស្រង់ពាក្យខ្មែរទាំងអស់សម្រាប់ស្វែងរក។'
          )}
        </p>
      </div>

      {/* Step 1: Upload Dropzone or Selected File Card */}
      {!selectedFile ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setIsDragOver(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragOver(false);
            if (e.dataTransfer.files?.[0]) {
              void handleFileSelected(e.dataTransfer.files[0]);
            }
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`bg-white border-2 border-dashed rounded-2xl p-12 sm:p-16 text-center cursor-pointer transition-all shadow-2xs ${
            isDragOver
              ? 'border-cyan-600 bg-sky-50'
              : 'border-slate-300 hover:border-cyan-500 hover:bg-sky-50/30'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.[0]) {
                void handleFileSelected(e.target.files[0]);
              }
            }}
          />
          <div className="w-16 h-16 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center mx-auto mb-4 text-sky-900">
            <UploadCloud className="w-8 h-8" />
          </div>
          <p className="text-base font-semibold text-slate-900">
            {t('Drag and drop your Khmer PDF or image here', 'ទម្លាក់ឯកសារ PDF ឬរូបភាពខ្មែរនៅទីនេះ')}
          </p>
          <p className="text-sm text-slate-500 mt-1">
            {t('or', 'ឬ')}{' '}
            <span className="text-sky-900 font-semibold underline">
              {t('Browse Files', 'ជ្រើសរើសឯកសារ')}
            </span>
          </p>
          <p className="text-xs text-slate-400 mt-4">
            {t(
              'Supported formats: PDF, JPG, JPEG, PNG • Maximum size: 25 MB',
              'ទម្រង់ដែលគាំទ្រ៖ PDF, JPG, JPEG, PNG • ទំហំអតិបរមា៖ 25 MB'
            )}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Uploaded PDF Summary & Preview */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-sky-100 text-sky-900 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                    {uploadedDoc ? ` • ${uploadedDoc.total_pages} ${t('pages', 'ទំព័រ')}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {uploadedDoc && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 text-sky-900 border border-sky-200 text-xs font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {t('Ready', 'រួចរាល់')}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  {t('Replace', 'ប្តូរ')}
                </button>
                <button
                  type="button"
                  onClick={handleRemove}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-white border border-slate-300 hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>{t('Remove', 'លុប')}</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      void handleFileSelected(e.target.files[0]);
                    }
                  }}
                />
              </div>
            </div>

            {isUploading && (
              <div className="flex items-center gap-2.5 text-sm text-sky-900 bg-sky-50 border border-sky-200 rounded-xl p-4">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>
                  {t('Uploading and checking file...', 'កំពុងផ្ទុកឡើង និងពិនិត្យឯកសារ...')}
                </span>
              </div>
            )}

            {pdfPreviewUrl && (
              <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-100 p-2 flex justify-center">
                {selectedFile.name.toLowerCase().endsWith('.pdf') ? (
                  <iframe
                    src={pdfPreviewUrl}
                    title={selectedFile.name}
                    className="w-full h-[240px] sm:h-[320px] bg-white rounded-lg"
                  />
                ) : (
                  <img
                    src={pdfPreviewUrl}
                    alt={selectedFile.name}
                    className="max-h-[340px] w-auto object-contain rounded-lg bg-white"
                  />
                )}
              </div>
            )}
          </div>

          {/* Step 2: Select AI Model (Appears smoothly right after PDF upload) */}
          {uploadedDoc && models.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {t('Choose AI Detection Model', 'ជ្រើសរើសម៉ូដែល AI')}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {t(
                      'Select one model to detect and extract Khmer words from your PDF.',
                      'ជ្រើសរើសម៉ូដែលមួយដើម្បីរក និងស្រង់ពាក្យខ្មែរចេញពី PDF របស់អ្នក។'
                    )}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {models.map((model, idx) => {
                  const isSelected = selectedModelId === model.id;
                  return (
                    <button
                      key={model.id}
                      type="button"
                      onClick={() => setSelectedModelId(model.id)}
                      className={`text-left rounded-xl p-4 border-2 transition-all flex flex-col justify-between gap-3 cursor-pointer ${
                        isSelected
                          ? 'border-cyan-600 bg-sky-50/70 shadow-xs ring-2 ring-sky-200'
                          : 'border-slate-200 bg-white hover:border-cyan-300'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                              isSelected
                                ? 'bg-sky-900 text-white'
                                : 'bg-sky-50 text-sky-900'
                            }`}
                          >
                            <Cpu className="w-4 h-4" />
                          </div>
                          {isSelected ? (
                            <span className="text-[11px] font-bold text-sky-900">
                              {t('Selected', 'បានជ្រើស')}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              {t(`Model ${idx + 1}`, `ម៉ូដែល ${idx + 1}`)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-bold text-slate-900 break-words">
                          {model.name}
                        </p>
                        <p className="text-[11px] text-slate-500 leading-relaxed">
                          {model.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  disabled={starting || !selectedModelId}
                  onClick={() => void handleStartRecognition()}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-xl bg-sky-900 hover:bg-sky-950 disabled:bg-slate-300 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
                >
                  {starting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{t('Starting...', 'កំពុងចាប់ផ្តើម...')}</span>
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
          )}
        </div>
      )}

      {errorMessage && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3 text-sm text-red-800">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
}
