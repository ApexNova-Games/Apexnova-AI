import React, { useEffect, useState } from 'react';
import {
  Bell,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  HardDrive,
  Loader2,
  MapPin,
  Mic,
  ShieldCheck,
  Smartphone,
  Sun,
  X,
} from 'lucide-react';
import {
  inspectDevicePermissions,
  markPermissionsPromptSeen,
  requestDevicePermission,
  sendApexNotification,
  type DevicePermissionKey,
  type DevicePermissionSnapshot,
  type PermissionStatusState,
} from '../lib/devicePermissions';

interface PermissionsHubModalProps {
  open: boolean;
  onClose: () => void;
  onPermissionsChanged?: (snapshot: DevicePermissionSnapshot) => void;
}

const PERMISSION_ITEMS: Array<{
  key: DevicePermissionKey;
  title: string;
  description: string;
  recommended: boolean;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    key: 'notifications',
    title: 'Notifications & Build Alerts',
    description:
      'Get notified immediately when long AI answers, Website Studio builds, videos, or research reports finish — even while playing in the Waiting Arcade or browsing another tab.',
    recommended: true,
    icon: Bell,
  },
  {
    key: 'microphone',
    title: 'Microphone (Dictation & Live Voice)',
    description:
      'Speak directly into the Chat Composer using browser speech dictation or hold natural two-way voice conversations in Live Voice.',
    recommended: true,
    icon: Mic,
  },
  {
    key: 'geolocation',
    title: 'Location (Google Maps & Regional Pricing)',
    description:
      'Improve nearby recommendations in Google Maps Explorer and tailor local currency & regional context.',
    recommended: true,
    icon: MapPin,
  },
  {
    key: 'camera',
    title: 'Camera (Visual Capture)',
    description:
      'Allow instant camera access on phones, tablets, and laptops to snap photos directly into AI analysis or image editing.',
    recommended: false,
    icon: Camera,
  },
  {
    key: 'clipboard',
    title: 'Clipboard Quick Copy & Paste',
    description:
      'Enable 1-tap code copying, prompt pasting, and smooth cross-device text sharing inside Chat and Studio.',
    recommended: true,
    icon: ClipboardCheck,
  },
  {
    key: 'storage',
    title: 'Persistent Offline Storage',
    description:
      'Ask your browser to protect local chats, Studio checkpoints, and high scores from automatic cache cleanup.',
    recommended: true,
    icon: HardDrive,
  },
  {
    key: 'wakeLock',
    title: 'Keep Screen Awake During Builds',
    description:
      'Prevent phones and tablets from dimming or sleeping while rendering videos, building apps, or talking in Live Voice.',
    recommended: false,
    icon: Sun,
  },
];

function statusLabel(state: PermissionStatusState): { text: string; tone: string } {
  if (state === 'granted') {
    return { text: 'Allowed', tone: 'text-emerald-600 dark:text-emerald-400' };
  }
  if (state === 'denied') {
    return { text: 'Blocked in Browser', tone: 'text-red-600 dark:text-red-400' };
  }
  if (state === 'unsupported') {
    return { text: 'Not Supported on Device', tone: 'text-slate-400 dark:text-[#6B7D9E]' };
  }
  return { text: 'Not Yet Allowed', tone: 'text-amber-600 dark:text-amber-400' };
}

export const PermissionsHubModal: React.FC<PermissionsHubModalProps> = ({
  open,
  onClose,
  onPermissionsChanged,
}) => {
  const [snapshot, setSnapshot] = useState<DevicePermissionSnapshot | null>(null);
  const [busyKey, setBusyKey] = useState<DevicePermissionKey | 'all' | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const refresh = async () => {
    const next = await inspectDevicePermissions();
    setSnapshot(next);
    onPermissionsChanged?.(next);
  };

  useEffect(() => {
    if (!open) return;
    markPermissionsPromptSeen();
    setFeedback(null);
    void refresh();
  }, [open]);

  if (!open) return null;

  const handleRequestOne = async (key: DevicePermissionKey) => {
    setBusyKey(key);
    setFeedback(null);
    try {
      const res = await requestDevicePermission(key);
      setFeedback(res.message);
      await refresh();
    } finally {
      setBusyKey(null);
    }
  };

  const handleRequestRecommended = async () => {
    setBusyKey('all');
    setFeedback(null);
    try {
      const targets: DevicePermissionKey[] = ['notifications', 'microphone', 'geolocation', 'storage'];
      let grantedCount = 0;
      for (const k of targets) {
        if (snapshot && (snapshot[k] === 'granted' || snapshot[k] === 'unsupported')) {
          if (snapshot[k] === 'granted') grantedCount += 1;
          continue;
        }
        const res = await requestDevicePermission(k);
        if (res.status === 'granted') grantedCount += 1;
      }
      await refresh();
      setFeedback(
        `Device setup finished — ${grantedCount} of ${targets.length} recommended permissions are active.`
      );
    } finally {
      setBusyKey(null);
    }
  };

  const grantedTotal = snapshot
    ? Object.values(snapshot).filter((v) => v === 'granted').length
    : 0;

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-2xl max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1C2742] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#2E7BFF]/15 text-[#2E7BFF] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold font-display truncate">
                Notifications &amp; Device Access
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#8E9FBE] truncate">
                Grant browser access for build alerts, voice dictation, camera, maps &amp; offline protection
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141E36]"
            aria-label="Close Device Access"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 pb-safe">
          {/* Top Summary + One-Tap Recommended Setup */}
          <div className="rounded-2xl border border-[#2E7BFF]/30 bg-[#2E7BFF]/8 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-sm font-bold font-display text-slate-950 dark:text-white">
                Unlock the full cross-device experience ({grantedTotal} / {PERMISSION_ITEMS.length} active)
              </div>
              <p className="text-xs text-slate-600 dark:text-[#A5B4CF]">
                Allowing Notifications, Microphone, Location, and Storage lets APEXNOVA alert you when builds finish and respond to your voice on phones, tablets, and desktops.
              </p>
            </div>
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => void handleRequestRecommended()}
              className="min-h-[44px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              {busyKey === 'all' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Requesting...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Allow Recommended</span>
                </>
              )}
            </button>
          </div>

          {feedback && (
            <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D152B] px-3.5 py-2.5 text-xs text-slate-700 dark:text-[#D1DCF0]">
              {feedback}
            </div>
          )}

          {/* Individual Permission Rows */}
          <div className="space-y-2.5">
            {PERMISSION_ITEMS.map((item) => {
              const Icon = item.icon;
              const state: PermissionStatusState = snapshot?.[item.key] ?? 'prompt';
              const meta = statusLabel(state);
              const isBusy = busyKey === item.key;

              return (
                <div
                  key={item.key}
                  className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0D1426] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#131D35] text-[#2E7BFF] flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="w-4.5 h-4.5" />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                        <span>{item.title}</span>
                        <span className={`text-xs font-medium ${meta.tone}`}>· {meta.text}</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-[#9EB0CE] leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    {item.key === 'notifications' && state === 'granted' && (
                      <button
                        type="button"
                        onClick={() => {
                          const ok = sendApexNotification(
                            'ApexNova AI Test Alert',
                            'Your build alerts and completion notifications are working!'
                          );
                          setFeedback(
                            ok
                              ? 'Test notification sent!'
                              : 'Browser muted notifications — check your OS Do Not Disturb settings.'
                          );
                        }}
                        className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-[#243459] text-xs font-semibold hover:border-[#2E7BFF] whitespace-nowrap"
                      >
                        Test Alert
                      </button>
                    )}

                    {state === 'granted' ? (
                      <span className="min-h-[40px] px-3 rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Active</span>
                      </span>
                    ) : state === 'unsupported' ? (
                      <span className="text-xs text-slate-400 whitespace-nowrap px-2">
                        Unavailable
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() => void handleRequestOne(item.key)}
                        className="min-h-[40px] px-4 rounded-xl bg-slate-900 dark:bg-[#1A2746] hover:bg-[#2E7BFF] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                        <span>{state === 'denied' ? 'Retry Access' : 'Allow'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
