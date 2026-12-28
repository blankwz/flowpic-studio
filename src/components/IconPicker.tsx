import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { AVAILABLE_ICONS, FlowIcon } from './BrandIcons';
import { useI18n } from '../i18n';

interface IconPickerGridProps {
  value?: string;
  onSelect: (iconName: string) => void;
  onClose?: () => void;
  compact?: boolean;
}

export const IconPickerGrid: React.FC<IconPickerGridProps> = ({
  value,
  onSelect,
  onClose,
  compact = false,
}) => {
  const { t } = useI18n();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return AVAILABLE_ICONS;
    return AVAILABLE_ICONS.filter((ic) => ic.toLowerCase().includes(q));
  }, [query]);

  return (
    <div className="rounded-xl border border-white/12 bg-[#0b0b0f] p-2 flex flex-col gap-2">
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Search size={11} className="absolute left-2 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('搜索图标，如 server / bot / db...', 'Search icons, e.g. server / bot / db...')}
            className="w-full rounded-md border border-white/10 bg-[#09090b] pl-6 pr-2 py-1 text-[11px] text-zinc-100 placeholder-zinc-500 outline-none focus:border-sky-400/70"
          />
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X size={12} />
          </button>
        )}
      </div>

      <div
        className={`grid grid-cols-6 gap-1 overflow-y-auto pr-0.5 ${
          compact ? 'max-h-32' : 'max-h-36'
        }`}
      >
        {filtered.map((ic) => {
          const active = value === ic;
          return (
            <button
              key={ic}
              type="button"
              title={ic}
              onClick={() => onSelect(ic)}
              className={`h-7 rounded-md border flex items-center justify-center cursor-pointer transition-colors ${
                active
                  ? 'border-sky-400 bg-sky-500/20 text-white'
                  : 'border-white/8 bg-[#111116] text-zinc-400 hover:bg-white/8 hover:text-zinc-100'
              }`}
            >
              <FlowIcon name={ic} size={14} />
            </button>
          );
        })}
        {filtered.length === 0 && (
          <div className="col-span-6 py-3 text-center text-[10.5px] text-zinc-500">{t('未找到匹配图标', 'No matching icons')}</div>
        )}
      </div>
    </div>
  );
};
