import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Cpu,
  Database,
  FileSearch,
  FileText,
  HelpCircle,
  Leaf,
  MapPin,
  Search,
  Upload,
  Zap,
} from 'lucide-react';
import { useLanguage } from '../context/useLanguage';

export default function HomePage() {
  const { t } = useLanguage();

  const benefits = [
    {
      icon: Cpu,
      title: t('AI-Powered Khmer Recognition', 'ការទទួលស្គាល់អក្សរខ្មែរដោយ AI'),
      description: t(
        'Choose from four trained detection models paired with Khmer CRNN word recognition to extract text from scanned and digital PDFs.',
        'ជ្រើសរើសពីម៉ូដែល AI ចំនួនបួន រួមជាមួយប្រព័ន្ធទទួលស្គាល់ពាក្យខ្មែរ ដើម្បីស្រង់អក្សរចេញពីឯកសារ PDF។'
      ),
    },
    {
      icon: Zap,
      title: t('Fast Document Processing', 'ដំណើរការឯកសារលឿន'),
      description: t(
        'Background processing extracts pages, detects word regions, groups lines, and indexes every word without blocking your browser.',
        'ដំណើរការនៅផ្ទៃខាងក្រោយ ស្រង់ទំព័រ រកទីតាំងពាក្យ និងរៀបចំតាមបន្ទាត់ដោយស្វ័យប្រវត្តិ។'
      ),
    },
    {
      icon: Search,
      title: t('Searchable Khmer Documents', 'ឯកសារខ្មែរដែលអាចស្វែងរកបាន'),
      description: t(
        'Search Khmer words and phrases across all stored documents instantly—without re-processing the original PDF.',
        'ស្វែងរកពាក្យ ឬឃ្លាខ្មែរទូទាំងឯកសារដែលបានរក្សាទុកភ្លាមៗ ដោយមិនចាំបាច់ដំណើរការ PDF ឡើងវិញ។'
      ),
    },
    {
      icon: MapPin,
      title: t('Accurate Page and Line Navigation', 'បង្ហាញទំព័រ និងបន្ទាត់យ៉ាងច្បាស់'),
      description: t(
        'Click any search result to jump directly to the exact PDF page, line number, surrounding text, and highlighted word box.',
        'ចុចលើលទ្ធផលស្វែងរក ដើម្បីបើកទៅកាន់ទំព័រ បន្ទាត់ និងទីតាំងពាក្យពិតប្រាកដក្នុង PDF។'
      ),
    },
  ];

  const steps = [
    {
      num: '01',
      icon: Upload,
      title: t('Upload Khmer PDF', 'ផ្ទុកឡើងឯកសារ PDF ខ្មែរ'),
      desc: t(
        'Drag and drop your Khmer PDF document and select one of the four trained AI detection models.',
        'ទម្លាក់ឯកសារ PDF របស់អ្នក ហើយជ្រើសរើសម៉ូដែល AI មួយក្នុងចំណោមបួន។'
      ),
    },
    {
      num: '02',
      icon: Cpu,
      title: t('AI Detects and Recognizes Text', 'AI រកទីតាំង និងទទួលស្គាល់អក្សរ'),
      desc: t(
        'The backend extracts pages, detects word boxes, recognizes Khmer Unicode text, and saves line and coordinate data.',
        'ប្រព័ន្ធស្រង់ទំព័រ រកប្រអប់ពាក្យ ទទួលស្គាល់អក្សរខ្មែរ និងរក្សាទុកក្នុងមូលដ្ឋានទិន្នន័យ។'
      ),
    },
    {
      num: '03',
      icon: FileSearch,
      title: t('Search and Find Exact Locations', 'ស្វែងរក និងបើកទៅទីតាំងពិតប្រាកដ'),
      desc: t(
        'Search any Khmer word to see its document, page, line, and surrounding sentence, then open it in the PDF viewer.',
        'ស្វែងរកពាក្យខ្មែរដើម្បីមើលឈ្មោះឯកសារ ទំព័រ បន្ទាត់ និងបើកមើលទីតាំងក្នុង PDF។'
      ),
    },
  ];

  const faqs = [
    {
      q: t('Do I need to re-upload a PDF every time I search?', 'តើខ្ញុំត្រូវផ្ទុកឡើង PDF ឡើងវិញរាល់ពេលស្វែងរកឬ?'),
      a: t(
        'No. Upload Once, Recognize Once, Search Anytime. Once a PDF is processed, all extracted words, line numbers, and coordinates are stored in the database for instant search.',
        'ទេ។ ផ្ទុកឡើងម្តង ទទួលស្គាល់ម្តង ហើយអាចស្វែងរកបានគ្រប់ពេលពីមូលដ្ឋានទិន្នន័យ។'
      ),
    },
    {
      q: t('Why are there four detection models?', 'ហេតុអ្វីបានជាមានម៉ូដែល AI ចំនួនបួន?'),
      a: t(
        'The platform provides four trained YOLO word-detection models from the project so you can choose the model that best fits your document layout.',
        'ប្រព័ន្ធផ្តល់ជូនម៉ូដែល YOLO ចំនួនបួនដែលបានបណ្តុះបណ្តាលរួច ដើម្បីជ្រើសរើសប្រើប្រាស់តាមប្រភេទឯកសារ។'
      ),
    },
    {
      q: t('Can I leave the page while a large PDF is processing?', 'តើខ្ញុំអាចចាកចេញពីទំព័រពេលឯកសារកំពុងដំណើរការបានទេ?'),
      a: t(
        'Yes. Processing runs as a background job on the server. You can return to My Documents anytime to check progress or open completed documents.',
        'បាន។ ដំណើរការរត់នៅផ្ទៃខាងក្រោយលើម៉ាស៊ីនមេ ហើយអ្នកអាចត្រឡប់ទៅ ឯកសាររបស់ខ្ញុំ ដើម្បីពិនិត្យស្ថានភាពបានគ្រប់ពេល។'
      ),
    },
  ];

  return (
    <div>
      {/* Hero Section */}
      <section className="bg-gradient-to-b from-sky-50/80 via-white to-slate-50 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-100 text-sky-950 text-xs font-semibold border border-sky-200">
                <Leaf className="w-3.5 h-3.5 text-cyan-600" />
                <span>{t('Khmer PDF Recognition & Search Platform', 'វេទិកាទទួលស្គាល់ និងស្វែងរក PDF ខ្មែរ')}</span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-bold text-slate-900 leading-snug">
                {t('Make Khmer Documents Searchable with AI.', 'ធ្វើឱ្យឯកសារខ្មែររបស់អ្នកអាចស្វែងរកបានដោយ AI')}
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                {t(
                  'Upload your Khmer PDF documents, let AI recognize and extract the text, and instantly search for words across your documents. Find exactly where a word appears, including its page and line number.',
                  'ផ្ទុកឡើងឯកសារ PDF ខ្មែររបស់អ្នក ឱ្យ AI ទទួលស្គាល់ និងស្រង់អក្សរ រួចស្វែងរកពាក្យភ្លាមៗដោយបង្ហាញទំព័រ និងលេខបន្ទាត់យ៉ាងច្បាស់។'
                )}
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                <Link
                  to="/upload"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-sky-900 hover:bg-sky-950 text-white text-sm font-semibold shadow-sm transition-colors"
                >
                  <Upload className="w-4 h-4" />
                  <span>{t('Upload Document', 'ផ្ទុកឡើងឯកសារ')}</span>
                </Link>

                <Link
                  to="/search"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white hover:bg-sky-50 text-sky-950 border border-sky-200 text-sm font-semibold transition-colors"
                >
                  <Search className="w-4 h-4" />
                  <span>{t('Search Documents', 'ស្វែងរកឯកសារ')}</span>
                </Link>
              </div>

              <div className="pt-3 flex flex-wrap gap-5 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-cyan-600" />
                  {t('Upload Once. Search Anytime.', 'ផ្ទុកឡើងម្តង ស្វែងរកគ្រប់ពេល')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-cyan-600" />
                  {t('Page, Line & Word Coordinates', 'ទំព័រ បន្ទាត់ និងទីតាំងពាក្យ')}
                </span>
              </div>
            </div>

            {/* Right Visual: Khmer Document Recognition Mockup */}
            <div className="lg:col-span-6">
              <div className="bg-white rounded-2xl border border-slate-200 shadow-lg p-6 space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-sky-100 text-sky-900 flex items-center justify-center">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-900">Khmer_Document.pdf</p>
                      <p className="text-[11px] text-slate-500">
                        {t(
                          'Page 1 • Line 2 • Word Highlighted',
                          'ទំព័រ ១ • បន្ទាត់ ២ • បន្លិចពាក្យ'
                        )}
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-sky-50 text-sky-900 border border-sky-200 text-[11px] font-semibold">
                    {t('Indexed', 'បានរក្សាទុក')}
                  </span>
                </div>

                <div className="bg-slate-50 rounded-xl border border-slate-200 p-5 sm:p-6 space-y-3 text-base text-slate-800 leading-relaxed">
                  <p className="text-center text-base sm:text-lg font-bold text-slate-900">
                    ព្រះរាជាណាចក្រកម្ពុជា
                  </p>
                  <p className="text-center text-sm text-slate-500">
                    ជាតិ សាសនា ព្រះមហាក្សត្រ
                  </p>
                  <div className="pt-2 space-y-2.5 text-sm sm:text-base leading-loose">
                    <p>
                      {t('Line 1:', 'បន្ទាត់ ១៖')} ក្រសួងអប់រំ យុវជន និងកីឡា • វិទ្យាស្ថានបច្ចេកវិទ្យាកម្ពុជា
                    </p>
                    <p>
                      {t('Line 2:', 'បន្ទាត់ ២៖')} ការរៀបចំ{' '}
                      <span className="px-2 py-0.5 rounded bg-sky-200/80 border border-cyan-500 font-semibold text-sky-950">
                        ប្រព័ន្ធស្វែងរកពាក្យខ្មែរ
                      </span>{' '}
                      ដោយស្វ័យប្រវត្តិ
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-xl bg-sky-50 border border-sky-100 p-3">
                    <Database className="w-4 h-4 text-sky-900 mx-auto mb-1" />
                    <p className="text-[11px] font-semibold text-sky-950">
                      {t('DB Indexed', 'រក្សាទុកក្នុង DB')}
                    </p>
                  </div>
                  <div className="rounded-xl bg-sky-50 border border-sky-100 p-3">
                    <Search className="w-4 h-4 text-sky-900 mx-auto mb-1" />
                    <p className="text-[11px] font-semibold text-sky-950">
                      {t('Khmer Search', 'ស្វែងរកពាក្យខ្មែរ')}
                    </p>
                  </div>
                  <div className="rounded-xl bg-sky-50 border border-sky-100 p-3">
                    <MapPin className="w-4 h-4 text-sky-900 mx-auto mb-1" />
                    <p className="text-[11px] font-semibold text-sky-950">
                      {t('Exact Location', 'ទីតាំងពិតប្រាកដ')}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Benefits Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="text-center max-w-2xl mx-auto mb-12 space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-sky-900">
            {t('Features & Benefits', 'លក្ខណៈពិសេស')}
          </span>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
            {t('Built for Searchable Khmer PDFs', 'បង្កើតឡើងសម្រាប់ការស្វែងរកឯកសារ PDF ខ្មែរ')}
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {benefits.map((b) => {
            const Icon = b.icon;
            return (
              <div
                key={b.title}
                className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs hover:shadow-md hover:border-sky-200 transition-all"
              >
                <div className="w-11 h-11 rounded-xl bg-sky-50 text-sky-900 border border-sky-100 flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-slate-900 mb-2">{b.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{b.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* How It Works Section */}
      <section className="bg-white border-y border-slate-200 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12 space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-sky-900">
              {t('How It Works', 'របៀបដំណើរការ')}
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
              {t('Three Simple Steps', 'បីជំហានងាយៗ')}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {steps.map((s) => {
              const Icon = s.icon;
              return (
                <div
                  key={s.num}
                  className="rounded-2xl bg-slate-50 border border-slate-200 p-6 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="w-11 h-11 rounded-xl bg-sky-900 text-white flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-2xl font-extrabold text-sky-200">{s.num}</span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{s.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{s.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-6">
        <div className="text-center space-y-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-900">
            <HelpCircle className="w-4 h-4" />
            {t('FAQ', 'សំណួរញឹកញាប់')}
          </span>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
            {t('Frequently Asked Questions', 'សំណួរដែលសួរញឹកញាប់')}
          </h2>
        </div>

        <div className="space-y-4">
          {faqs.map((item) => (
            <div
              key={item.q}
              className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-2"
            >
              <h3 className="text-sm sm:text-base font-bold text-slate-900">{item.q}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{item.a}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
