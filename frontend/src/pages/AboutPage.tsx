import { Link } from 'react-router-dom';
import { ArrowRight, Cpu, Database, Leaf, Search } from 'lucide-react';
import { useLanguage } from '../context/useLanguage';

export default function AboutPage() {
  const { t } = useLanguage();

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16 space-y-12">
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 text-sky-900 border border-sky-200 text-xs font-semibold">
          <Leaf className="w-3.5 h-3.5" />
          {t('About the System', 'អំពីប្រព័ន្ធ')}
        </span>
        <h1 className="text-3xl sm:text-4xl font-bold text-slate-900">
          {t('About KWS AI', 'អំពី KWS AI')}
        </h1>
        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
          {t(
            'A Khmer PDF recognition, word extraction, and searchable document platform.',
            'វេទិកាទទួលស្គាល់ PDF ខ្មែរ ស្រង់ពាក្យ និងស្វែងរកទីតាំងពាក្យក្នុងឯកសារ។'
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-7 shadow-2xs space-y-3">
          <div className="flex items-center gap-2 text-sky-900">
            <Cpu className="w-5 h-5" />
            <h2 className="text-lg font-bold text-slate-900">
              {t('Four Detection Models + CRNN Recognition', 'ម៉ូដែលរកទីតាំង ៤ និងការទទួលស្គាល់ CRNN')}
            </h2>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            {t(
              'The backend provides four trained YOLO word-detection models paired with a trained Khmer CRNN recognizer to convert detected word crops into Khmer Unicode text.',
              'ម៉ាស៊ីនមេផ្តល់ជូនម៉ូដែល YOLO ចំនួន ៤ រួមជាមួយម៉ូដែល CRNN ដើម្បីបម្លែងរូបភាពពាក្យទៅជាអក្សរខ្មែរយូនីកូដ។'
            )}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-7 shadow-2xs space-y-3">
          <div className="flex items-center gap-2 text-sky-900">
            <Database className="w-5 h-5" />
            <h2 className="text-lg font-bold text-slate-900">
              {t('Structured Database Indexing', 'ការរក្សាទុកក្នុងមូលដ្ឋានទិន្នន័យ')}
            </h2>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            {t(
              'Every extracted word is stored along with its document ID, page number, line number, bounding-box coordinates, confidence score, and normalized Khmer Unicode text.',
              'ពាក្យនីមួយៗត្រូវបានរក្សាទុកជាមួយលេខសម្គាល់ឯកសារ ទំព័រ បន្ទាត់ កូអរដោណេទីតាំង និងអក្សរខ្មែរយូនីកូដ។'
            )}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-7 shadow-2xs space-y-3 md:col-span-2">
          <div className="flex items-center gap-2 text-sky-900">
            <Search className="w-5 h-5" />
            <h2 className="text-lg font-bold text-slate-900">
              {t('Instant Search & Exact PDF Navigation', 'ការស្វែងរកភ្លាមៗ និងបើកទីតាំងពិតប្រាកដ')}
            </h2>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            {t(
              'Customers search directly against the database without re-processing PDFs, review surrounding line context, and jump straight to the matching page and highlighted word coordinates in the integrated viewer.',
              'អ្នកប្រើប្រាស់អាចស្វែងរកផ្ទាល់ពីមូលដ្ឋានទិន្នន័យដោយមិនចាំបាច់ដំណើរការ PDF ឡើងវិញ មើលបរិបទបន្ទាត់ជុំវិញ និងបើកទៅទំព័រជាមួយពាក្យបន្លិចពិតប្រាកដ។'
            )}
          </p>
        </div>
      </div>

      <div className="bg-sky-50 border border-sky-200 rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <p className="text-sm font-bold text-slate-900">
            {t('Ready to make your Khmer PDF searchable?', 'ត្រៀមរួចរាល់ក្នុងការធ្វើឱ្យ PDF ខ្មែរអាចស្វែងរកបានហើយឬនៅ?')}
          </p>
          <p className="text-xs text-slate-600 mt-0.5">
            {t(
              'Upload a PDF, select a model, and start searching extracted Khmer words.',
              'ផ្ទុកឡើងឯកសារ PDF ជ្រើសរើសម៉ូដែល ហើយចាប់ផ្តើមស្វែងរកពាក្យខ្មែរ។'
            )}
          </p>
        </div>
        <Link
          to="/upload"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-900 hover:bg-sky-950 text-white text-sm font-semibold transition-colors shrink-0"
        >
          <span>{t('Upload Document', 'ផ្ទុកឡើងឯកសារ')}</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
}
