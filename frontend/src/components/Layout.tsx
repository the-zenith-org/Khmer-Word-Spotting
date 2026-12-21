import { useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Globe, Menu, Upload, X } from 'lucide-react';
import { useLanguage } from '../context/useLanguage';

interface LayoutProps {
  children: ReactNode;
}

const CURRENT_YEAR = new Date().getFullYear();

export default function Layout({ children }: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { lang, setLang, t } = useLanguage();
  const { pathname } = useLocation();
  const isViewerRoute = pathname.startsWith('/viewer/');

  const navItems = [
    { label: t('Home', 'ទំព័រដើម'), to: '/' },
    { label: t('How It Works', 'របៀបដំណើរការ'), to: '/how-it-works' },
    { label: t('My Documents', 'ឯកសាររបស់ខ្ញុំ'), to: '/documents' },
    { label: t('Search', 'ស្វែងរក'), to: '/search' },
    { label: t('About', 'អំពីប្រព័ន្ធ'), to: '/about' },
  ];

  return (
    <div
      className={`flex flex-col bg-slate-50 text-slate-900 ${
        isViewerRoute ? 'min-h-screen lg:h-screen lg:overflow-hidden' : 'min-h-screen'
      }`}
    >
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 shrink-0 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2.5 group shrink-0">
            <img
              src="/kws-logo.png"
              alt="KWS AI"
              className="h-7 sm:h-8 w-auto object-contain transition-opacity group-hover:opacity-90"
            />
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-1">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-sky-50 text-sky-950'
                      : 'text-slate-600 hover:text-sky-950 hover:bg-slate-100'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Actions: Language Switcher + Upload CTA */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'km' : 'en')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              title="Switch language"
            >
              <Globe className="w-3.5 h-3.5 text-cyan-600" />
              <span>{lang === 'en' ? 'ខ្មែរ' : 'EN'}</span>
            </button>

            <Link
              to="/upload"
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-900 hover:bg-sky-950 text-white text-sm font-medium shadow-xs transition-colors"
            >
              <Upload className="w-4 h-4" />
              <span>{t('Upload Document', 'ផ្ទុកឡើងឯកសារ')}</span>
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `block px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-sky-50 text-sky-950'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-sky-950'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            <Link
              to="/upload"
              onClick={() => setMobileMenuOpen(false)}
              className="mt-2 flex items-center justify-center gap-1.5 w-full px-4 py-2.5 rounded-lg bg-sky-900 hover:bg-sky-950 text-white text-sm font-medium transition-colors"
            >
              <Upload className="w-4 h-4" />
              <span>{t('Upload Document', 'ផ្ទុកឡើងឯកសារ')}</span>
            </Link>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className={`flex-1 ${isViewerRoute ? 'flex flex-col min-h-0' : ''}`}>
        {children}
      </main>

      {/* Footer with Contact Info */}
      <footer
        className={`bg-white border-t border-slate-200 ${
          isViewerRoute ? 'mt-8 lg:hidden' : 'mt-16'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="space-y-2">
              <Link to="/" className="inline-flex items-center">
                <img
                  src="/kws-logo.png"
                  alt="KWS AI"
                  className="h-6 w-auto object-contain"
                />
              </Link>
              <p className="text-xs text-slate-500 leading-relaxed max-w-xs">
                {t(
                  'Upload Once. Recognize Once. Search Anytime. Find Every Word across your Khmer PDF documents.',
                  'ផ្ទុកឡើងម្តង ទទួលស្គាល់ម្តង ស្វែងរកបានគ្រប់ពេល និងរកឃើញទីតាំងពាក្យយ៉ាងច្បាស់។'
                )}
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                {t('Platform', 'វេទិកា')}
              </p>
              <div className="flex flex-col gap-1.5 text-xs text-slate-600">
                <Link to="/upload" className="hover:text-sky-900">{t('Upload PDF', 'ផ្ទុកឡើង PDF')}</Link>
                <Link to="/documents" className="hover:text-sky-900">{t('My Documents', 'ឯកសាររបស់ខ្ញុំ')}</Link>
                <Link to="/search" className="hover:text-sky-900">{t('Khmer Word Search', 'ស្វែងរកពាក្យខ្មែរ')}</Link>
                <Link to="/how-it-works" className="hover:text-sky-900">{t('How It Works', 'របៀបដំណើរការ')}</Link>
                <Link to="/about" className="hover:text-sky-900">{t('About the System', 'អំពីប្រព័ន្ធ')}</Link>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                {t('Contact', 'ទំនាក់ទំនង')}
              </p>
              <p className="text-xs text-slate-600">
                Department of GIC • Institute of Technology of Cambodia
              </p>
              <p className="text-xs text-slate-500">
                Russian Federation Blvd, Phnom Penh, Cambodia
              </p>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-100 text-xs text-slate-400 flex flex-col sm:flex-row items-center justify-between gap-2">
            <span>
              &copy; {CURRENT_YEAR} KWS AI.{' '}
              {t('All rights reserved.', 'រក្សាសិទ្ធិគ្រប់យ៉ាង។')}
            </span>
            <span>
              {t(
                'Khmer PDF Recognition & Search Platform',
                'វេទិកាទទួលស្គាល់ និងស្វែងរក PDF ខ្មែរ'
              )}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
