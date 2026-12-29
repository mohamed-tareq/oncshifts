import { RefreshCw } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';

interface UpdateBannerProps {
  onReload: () => void;
  onLater: () => void;
}

export function UpdateBanner({ onReload, onLater }: UpdateBannerProps) {
  const { t } = useI18n();
  return (
    <div className="fixed inset-x-3 top-14 z-[60] mx-auto flex max-w-md items-center justify-between gap-2 rounded-2xl border border-teal-500 bg-teal-900 px-3.5 py-2.5 text-xs font-semibold text-white shadow-xl">
      <div className="flex items-center gap-2">
        <RefreshCw className="h-4 w-4 shrink-0 text-teal-300" />
        <span>{t('pwa.updateReady')}</span>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          onClick={onLater}
          className="rounded-lg px-2.5 py-1 text-[11px] font-semibold text-teal-200 hover:bg-white/10"
        >
          {t('pwa.later')}
        </button>
        <button
          onClick={onReload}
          className="rounded-lg bg-teal-400 px-2.5 py-1 text-[11px] font-bold text-teal-950 hover:bg-teal-300"
        >
          {t('pwa.reload')}
        </button>
      </div>
    </div>
  );
}
