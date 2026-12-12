import { Link } from 'react-router-dom';
import { ArrowRight, Cpu, FileSearch, Upload } from 'lucide-react';
import { useLanguage } from '../context/useLanguage';

export default function HowItWorksPage() {
  const { t } = useLanguage();

  const steps = [
    {
      step: '01',
      icon: Upload,
      title: t('Upload Khmer PDF & Choose Model', 'ផ្ទុកឡើង PDF ខ្មែរ និងជ្រើសរើសម៉ូដែល'),
      description: t(
        'Upload your Khmer PDF document and select one of the four trained AI detection models.',
        'ផ្ទុកឡើងឯកសារ PDF ខ្មែររបស់អ្នក ហើយជ្រើសរើសម៉ូដែល AI មួយក្នុងចំណោមបួន។'
      ),
    },
    {
      step: '02',
      icon: Cpu,
      title: t('AI Detects & Recognizes Text', 'AI រកទីតាំង និងទទួលស្គាល់អក្សរ'),
      description: t(
        'The backend extracts PDF pages, detects word bounding boxes, recognizes Khmer text with CRNN, and saves words with page and line numbers.',
        'ប្រព័ន្ធស្រង់ទំព័រ PDF រកប្រអប់ពាក្យ ទទួលស្គាល់អក្សរខ្មែរ និងរក្សាទុកទំព័រ និងលេខបន្ទាត់ក្នុងមូលដ្ឋានទិន្នន័យ។'
      ),
    },
    {
      step: '03',
      icon: FileSearch,
      title: t('Search & Jump to Exact Location', 'ស្វែងរក និងបើកទៅទីតាំងពិតប្រាកដ'),
      description: t(
        'Search any Khmer word or phrase across your library and click a result to open the exact PDF page, line, and highlighted word.',
        'ស្វែងរកពាក្យ ឬឃ្លាខ្មែរ រួចចុចលើលទ្ធផលដើម្បីបើកទំព័រ បន្ទាត់ និងទីតាំងពាក្យពិតប្រាកដក្នុង PDF។'
      ),
    },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16 space-y-12">
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <span className="inline-block px-3 py-1 rounded-full bg-sky-50 text-sky-900 border border-sky-200 text-xs font-semibold">
          {t('Three-Step Workflow', 'ដំណើរការបីជំហាន')}
        </span>
        <h1 className="text-3xl sm:text-4xl font-bold text-slate-900">
          {t('How KWS AI Works', 'របៀបដំណើរការរបស់ KWS AI')}
        </h1>
        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
          {t(
            'Upload Once. Recognize Once. Search Anytime. Find Every Word.',
            'ផ្ទុកឡើងម្តង ទទួលស្គាល់ម្តង ស្វែងរកបានគ្រប់ពេល និងរកឃើញគ្រប់ពាក្យ។'
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {steps.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.step}
              className="bg-white rounded-2xl border border-slate-200 p-7 shadow-2xs space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 rounded-2xl bg-sky-900 text-white flex items-center justify-center shadow-xs">
                  <Icon className="w-6 h-6" />
                </div>
                <span className="text-2xl font-extrabold text-sky-200">
                  {item.step}
                </span>
              </div>
              <h2 className="text-lg font-bold text-slate-900">{item.title}</h2>
              <p className="text-sm text-slate-600 leading-relaxed">{item.description}</p>
            </div>
          );
        })}
      </div>

      <div className="text-center">
        <Link
          to="/upload"
          className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-sky-900 hover:bg-sky-950 text-white text-sm font-semibold shadow-sm transition-colors"
        >
          <span>{t('Upload Khmer PDF', 'ផ្ទុកឡើង PDF ខ្មែរ')}</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
}
