import React, { useEffect, useState } from 'react';
import { LayoutGrid, Minus, PictureInPicture2, Settings, ShieldCheck, X } from 'lucide-react';
import { BrandIcon } from './BrandIcon';
import { useAppSettings } from '../context/AppSettingsContext';
import { useI18n } from '../i18n';

interface TitleBarProps {
  onOpenSettings: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({ onOpenSettings }) => {
  const { overlayState } = useAppSettings();
  const { t } = useI18n();
  const isMac = window.meetingApi.platform === 'darwin';
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    if (isMac) return;
    let active = true;
    void window.meetingApi.windowIsMaximized().then((m) => {
      if (active) setIsMaximized(m);
    });
    const unsub = window.meetingApi.onWindowMaximizedChanged((m) => setIsMaximized(m));
    return () => {
      active = false;
      unsub();
    };
  }, [isMac]);

  return (
    <header className="h-[42px] shrink-0 flex items-center justify-between bg-[var(--bg-secondary)] border-b border-[var(--border-subtle)] select-none titlebar-drag">
      {/* Left: traffic light safe zone on macOS + brand mark */}
      <div className={`flex items-center gap-2.5 ${isMac ? 'pl-[82px]' : 'pl-4'}`}>
        <BrandIcon size={20} className="text-[var(--accent-primary)] shrink-0" />
        <span className="text-[13.5px] font-semibold tracking-tight text-[var(--text-primary)]">
          {t('app.name')}
        </span>
        <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-[var(--accent-soft)] text-[var(--accent-primary)]">
          <ShieldCheck className="w-3 h-3" />
          {t('app.badge.local')}
        </span>
      </div>

      {/* Right: Overlay toggle, Minimize-to-Overlay, Settings, and Windows native-style controls */}
      <div className="flex items-center h-full titlebar-no-drag">
        <div className="flex items-center gap-1 pr-2">
          <button
            onClick={() => void window.meetingApi.minimizeToOverlay()}
            title={t('topbar.minimizeToOverlay')}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-row-hover)] transition-colors"
          >
            <PictureInPicture2 className="w-[16px] h-[16px]" />
          </button>

          <button
            onClick={() => void window.meetingApi.toggleOverlay()}
            title={t('topbar.overlay')}
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
              overlayState.visible
                ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-row-hover)]'
            }`}
          >
            <LayoutGrid className="w-[16px] h-[16px]" />
          </button>

          <button
            onClick={onOpenSettings}
            title={t('topbar.settings')}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-row-hover)] transition-colors"
          >
            <Settings className="w-[16px] h-[16px]" />
          </button>
        </div>

        {!isMac && (
          <div className="flex items-center h-full border-l border-[var(--border-subtle)]">
            <button
              onClick={() => void window.meetingApi.windowMinimize()}
              title={t('topbar.minimize')}
              className="w-[44px] h-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-row-hover)] transition-colors"
            >
              <Minus className="w-4 h-4" strokeWidth={1.6} />
            </button>
            <button
              onClick={() => void window.meetingApi.windowMaximize()}
              title={isMaximized ? t('topbar.restore') : t('topbar.maximize')}
              className="w-[44px] h-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-row-hover)] transition-colors"
            >
              {isMaximized ? (
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <rect x="5" y="3" width="8" height="8" rx="1" />
                  <path d="M3 5.5V11.5C3 12.05 3.45 12.5 4 12.5H10" />
                </svg>
              ) : (
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <rect x="3.5" y="3.5" width="9" height="9" rx="1" />
                </svg>
              )}
            </button>
            <button
              onClick={() => void window.meetingApi.windowClose()}
              title={t('topbar.close')}
              className="w-[44px] h-full flex items-center justify-center text-[var(--text-secondary)] hover:text-white hover:bg-rose-500 transition-colors"
            >
              <X className="w-4 h-4" strokeWidth={1.6} />
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
