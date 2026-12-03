import React from 'react';
import { Language } from '../utils/i18n';

interface LanguageToggleProps {
  lang: Language;
  onChange: (lang: Language) => void;
}

export const LanguageToggle: React.FC<LanguageToggleProps> = ({
  lang,
  onChange,
}) => {
  return (
    <div
      className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-100 p-0.5"
      role="group"
      aria-label="Language switcher"
    >
      <button
        type="button"
        onClick={() => onChange('en')}
        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
          lang === 'en'
            ? 'bg-white text-slate-900 shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => onChange('km')}
        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
          lang === 'km'
            ? 'bg-white text-slate-900 shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        ខ្មែរ
      </button>
    </div>
  );
};
