import React, { useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X, CheckCircle2 } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  onNotify?: (msg: string) => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false, onNotify }) => {
  const { canPromptNative, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Never clutter standalone / installed TWA or PWA mode
  if (isInstalled) return null;

  const handleClick = async () => {
    if (canPromptNative) {
      const outcome = await promptInstall();
      if (outcome === 'accepted') {
        onNotify?.('APEXNOVA AI installed on your device!');
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Install APEXNOVA AI App"
        className={
          compact
            ? 'inline-flex items-center gap-1.5 rounded-lg border border-apex-blue/30 bg-apex-blue/12 px-2.5 py-1.5 text-xs font-semibold text-apex-blue transition hover:bg-apex-blue/20 active:scale-[0.98]'
            : 'flex w-full items-center justify-between gap-2 rounded-xl border border-apex-blue/25 bg-apex-blue/10 px-3 py-2 text-xs font-semibold text-apex-blue transition hover:bg-apex-blue/18 active:scale-[0.99]'
        }
      >
        <span className="flex items-center gap-1.5 truncate">
          <Download className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{compact ? 'Install App' : 'Install APEXNOVA App'}</span>
        </span>
        {!compact && (
          <span className="rounded bg-apex-blue/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide">
            PWA
          </span>
        )}
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border-subtle bg-bg-secondary p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-apex-blue/15 text-apex-blue">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-text-primary">Install APEXNOVA AI</h3>
                  <p className="text-xs text-text-muted">Launch full-screen with instant offline access</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg p-1.5 text-text-muted hover:bg-bg-elevated hover:text-text-primary"
                aria-label="Close install instructions"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 rounded-xl border border-border-subtle bg-bg-primary/60 p-3.5 text-xs text-text-secondary">
                <li className="flex items-start gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-apex-blue/20 font-bold text-apex-blue">
                    1
                  </span>
                  <span>
                    Tap the <strong className="text-text-primary">Share</strong> icon{' '}
                    <Share className="inline h-3.5 w-3.5 text-apex-blue" /> at the bottom of Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-apex-blue/20 font-bold text-apex-blue">
                    2
                  </span>
                  <span>
                    Scroll down and tap <strong className="text-text-primary">Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-apex-blue/20 font-bold text-apex-blue">
                    3
                  </span>
                  <span>
                    Tap <strong className="text-text-primary">Add</strong> in the top-right corner to install APEXNOVA AI.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2.5 rounded-xl border border-border-subtle bg-bg-primary/60 p-3.5 text-xs text-text-secondary">
                <li className="flex items-start gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-apex-blue/20 font-bold text-apex-blue">
                    1
                  </span>
                  <span>
                    Open your browser menu (<strong className="text-text-primary">⋮</strong> in Chrome / Edge) or tap the install icon in the address bar.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-apex-blue/20 font-bold text-apex-blue">
                    2
                  </span>
                  <span>
                    Select <strong className="text-text-primary">Install app</strong> or{' '}
                    <strong className="text-text-primary">Add to Home screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <span>Works full-screen on Android, Windows, macOS, and Chromebook.</span>
                </li>
              </ol>
            )}

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-xl bg-apex-blue px-4 py-2 text-xs font-semibold text-white hover:bg-apex-blue/90"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-3 left-1/2 z-[75] flex -translate-x-1/2 max-w-[calc(100vw-24px)] items-center gap-2 rounded-xl border border-amber-400/35 bg-amber-950/95 px-3.5 py-2 text-xs font-medium text-amber-100 shadow-lg backdrop-blur-md"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-300" />
      <span className="break-words">
        No internet connection. Please check and try again. (Offline Edge AI active locally)
      </span>
    </div>
  );
};
