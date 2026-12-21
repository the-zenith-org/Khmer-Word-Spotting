import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Layout from './components/Layout';
import { LanguageProvider } from './context/LanguageContext';
import HomePage from './pages/HomePage';

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname]);

  return null;
}

const UploadPage = lazy(() => import('./pages/UploadPage'));
const ModelSelectPage = lazy(() => import('./pages/ModelSelectPage'));
const ProcessingPage = lazy(() => import('./pages/ProcessingPage'));
const DocumentsPage = lazy(() => import('./pages/DocumentsPage'));
const SearchPage = lazy(() => import('./pages/SearchPage'));
const ViewerPage = lazy(() => import('./pages/ViewerPage'));
const HowItWorksPage = lazy(() => import('./pages/HowItWorksPage'));
const AboutPage = lazy(() => import('./pages/AboutPage'));

function PageFallback() {
  return (
    <div className="min-h-[50vh] flex items-center justify-center">
      <div className="w-7 h-7 rounded-full border-2 border-emerald-700 border-t-transparent animate-spin" />
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <BrowserRouter>
        <ScrollToTop />
        <Layout>
          <Suspense fallback={<PageFallback />}>
            <Routes>
              {/* Customer-Facing Website Routes */}
              <Route path="/" element={<HomePage />} />
              <Route path="/upload" element={<UploadPage />} />
              <Route path="/models" element={<ModelSelectPage />} />
              <Route path="/processing/:jobId" element={<ProcessingPage />} />
              <Route path="/documents" element={<DocumentsPage />} />
              <Route path="/search" element={<SearchPage />} />
              <Route path="/viewer/:documentId" element={<ViewerPage />} />
              <Route path="/how-it-works" element={<HowItWorksPage />} />
              <Route path="/about" element={<AboutPage />} />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </Layout>
      </BrowserRouter>
    </LanguageProvider>
  );
}
