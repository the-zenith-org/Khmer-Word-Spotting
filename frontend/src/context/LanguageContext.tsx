import { useEffect, useState, type ReactNode } from 'react';
import { LanguageContext, type Lang } from './useLanguage';

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = window.localStorage.getItem('sastraspot_lang');
    return saved === 'en' || saved === 'km' ? saved : 'km';
  });

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = (next: Lang) => {
    setLangState(next);
    window.localStorage.setItem('sastraspot_lang', next);
  };

  const t = (en: string, km: string) => (lang === 'km' ? km : en);

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}
