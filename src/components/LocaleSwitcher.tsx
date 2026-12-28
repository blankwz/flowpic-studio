import React from 'react';
import { Languages } from 'lucide-react';
import { LOCALE_OPTIONS, useI18n } from '../i18n';

interface LocaleSwitcherProps {
  compact?: boolean;
}

export const LocaleSwitcher: React.FC<LocaleSwitcherProps> = ({ compact = false }) => {
  const { locale, setLocale, t } = useI18n();

  return (
    <div
      title={t('切换界面语言（中文 / 英文 / 中英双语）', 'Switch UI language (Chinese / English / Bilingual)')}
      className="inline-flex items-center rounded-lg border border-white/10 bg-white/[0.04] p-0.5 gap-0.5 shrink-0"
    >
      {!compact && <Languages size={12} className="text-zinc-400 ml-1.5 mr-0.5 shrink-0" />}
      {LOCALE_OPTIONS.map((opt) => {
        const active = locale === opt.key;
        return (
          <button
            key={opt.key}
            type="button"
            onClick={() => setLocale(opt.key)}
            title={opt.label}
            className={`px-1.5 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
              active
                ? 'bg-white/16 text-white'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.05]'
            }`}
          >
            {opt.short}
          </button>
        );
      })}
    </div>
  );
};
