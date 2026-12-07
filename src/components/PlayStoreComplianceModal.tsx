import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Flag,
  Image as ImageIcon,
  Lock,
  ShieldCheck,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import {
  openAdPrivacyChoices,
  openManageGooglePlaySubscriptions,
} from '../lib/playBillingAndAds';

interface PlayStoreComplianceModalProps {
  isOpen: boolean;
  onClose: () => void;
  userEmail?: string | null;
  onDeleteAllUserData: () => Promise<void>;
  onNotify?: (msg: string) => void;
}

type PlayTab = 'checklist' | 'billing_ads' | 'assets' | 'privacy' | 'deletion' | 'safety';

const PLAY_CONSOLE_SKUS = [
  { id: 'apexnova_starter_sub', type: 'SUBS', tier: 'Starter (Ad-Free)' },
  { id: 'apexnova_plus_sub', type: 'SUBS', tier: 'Plus (Ad-Free)' },
  { id: 'apexnova_pro_sub', type: 'SUBS', tier: 'Pro (Ad-Free)' },
  { id: 'apexnova_ultra_sub', type: 'SUBS', tier: 'Ultra (Ad-Free)' },
  { id: 'apexnova_sovereign_sub', type: 'SUBS', tier: 'Sovereign Max (Ad-Free)' },
  { id: 'apexnova_founder_annual', type: 'SUBS', tier: 'Founder Annual VIP (Ad-Free)' },
  { id: 'apexnova_studio_pro_unlock', type: 'INAPP', tier: 'Studio Pro Permanent Unlock (Lifetime Ad-Free)' },
  { id: 'apexnova_pass_7d', type: 'INAPP', tier: '7-Day Pro Access Pass' },
  { id: 'apexnova_credits_pack', type: 'INAPP', tier: 'Visual & Research Credits Pack (Consumable)' },
];

const STORE_SHORT_DESC =
  'AI chat, verified research, game studio, voice & coding in one workspace.';

const STORE_RELEASE_NOTES = `Welcome to ApexNova AI v1.0.0 for Android!
• Complete AI workspace: Genius Reasoning, FactCheck Research, GameForge Studio, Creator Lab, Command Center, and Voice Mode.
• Native Android 16 (API 36) experience with edge-to-edge layout, predictive back navigation, and dark/light themes.
• New Discover Hub with daily curated workflows and on-device personalization.
• Export conversations to structured PDF, review cached history offline, and manage privacy/data deletion in one tap.`;

export const PlayStoreComplianceModal: React.FC<PlayStoreComplianceModalProps> = ({
  isOpen,
  onClose,
  userEmail,
  onDeleteAllUserData,
  onNotify,
}) => {
  const [tab, setTab] = useState<PlayTab>('checklist');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copiedUrlKey, setCopiedUrlKey] = useState<string | null>(null);

  if (!isOpen) return null;

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://your-domain.com';

  const handleCopyPlayUrl = async (key: string, value: string, label?: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedUrlKey(key);
      onNotify?.(label ? `Copied ${label}` : `Copied ${value}`);
      window.setTimeout(() => setCopiedUrlKey(null), 1800);
    } catch {
      onNotify?.('Unable to copy automatically.');
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onDeleteAllUserData();
      setConfirmDelete(false);
      onNotify?.('All local & synced ApexNova AI data has been permanently erased.');
      onClose();
    } catch {
      onNotify?.('Could not finish deleting all data. Try again or email apexnovagames.offic@gmail.com.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Google Play Store Launch & Policy Center"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-3 backdrop-blur-md sm:p-5"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border-subtle bg-bg-secondary shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-border-subtle px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-text-primary">
                Google Play &amp; Privacy Center
              </h2>
              <p className="text-xs text-text-muted">
                Android 16 (API 36) Native Shell · Store Listing Assets · Privacy &amp; Account Deletion
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Google Play Center"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-text-muted hover:bg-bg-elevated hover:text-text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-border-subtle px-5 py-2.5">
          {[
            { id: 'checklist' as PlayTab, label: 'Play Store Launch', icon: Smartphone },
            { id: 'billing_ads' as PlayTab, label: 'Billing & Ads', icon: CreditCard },
            { id: 'assets' as PlayTab, label: 'Store Assets & Copy', icon: ImageIcon },
            { id: 'privacy' as PlayTab, label: 'Privacy & Data Safety', icon: Lock },
            { id: 'deletion' as PlayTab, label: 'Delete Account & Data', icon: Trash2 },
            { id: 'safety' as PlayTab, label: 'AI Content Safety', icon: Flag },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  tab === item.id
                    ? 'bg-apex-blue text-white'
                    : 'bg-bg-primary/60 text-text-secondary hover:bg-bg-elevated'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs text-text-secondary">
          {tab === 'checklist' && (
            <>
              <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/8 p-4">
                <p className="mb-2 text-sm font-bold text-text-primary">
                  Built-In Google Play (Android 16 / API 36) Readiness
                </p>
                <ul className="space-y-1.5">
                  {[
                    'Native Android Gradle project configured in /android targeting Android 16 (compileSdk 36, targetSdk 36)',
                    'Edge-to-Edge WindowInsets, Predictive Back gesture bridge, 16 KB page-size alignment & Android 12+ SplashScreen API',
                    'Adaptive vector launcher icons + 192×192, 512×512 & safe-zone Maskable 512×512 PNG icons',
                    'HTTPS-only network_security_config.xml, Workbox offline caching & in-app Offline Indicator',
                    'Live Google Play policy URLs: /privacy, /delete-account, /.well-known/assetlinks.json, /app-ads.txt',
                    'Google Play Billing Library v7.1.1 (SUBS + INAPP) with server-side Play Developer API v3 verification & Restore Purchases',
                    'Google AdMob 23.6.0 + UMP GDPR/CCPA Consent SDK 3.1.0 with keyboard-safe adaptive banner & 100% ad-free paid/owner bypass',
                    'Mandatory AI-Generated Content Report / Flag button on every AI response + instant in-app data wipe',
                  ].map((item, i) => (
                    <li key={i} className="flex items-start gap-2 text-text-primary">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-border-subtle bg-bg-primary/70 p-4 space-y-2.5">
                <p className="text-sm font-bold text-text-primary">
                  How to Build &amp; Sign Your Play Store Release Bundle (.aab)
                </p>
                <ol className="list-decimal space-y-1.5 pl-4">
                  <li>
                    On a machine with <strong className="text-text-primary">JDK 17+</strong> and{' '}
                    <strong className="text-text-primary">Android Studio / Android SDK 36</strong>, generate your private upload keystore and save credentials in gitignored{' '}
                    <code>android/keystore.properties</code> (template in <code>android/keystore.properties.example</code>).
                  </li>
                  <li>
                    Run the 1-command release builder:
                    <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg bg-bg-secondary px-2.5 py-2 font-mono text-[11px] text-sky-300">
                      <span className="truncate">bash scripts/build-android-release.sh</span>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyPlayUrl(
                            'build-cmd',
                            'bash scripts/build-android-release.sh',
                            'build command'
                          )
                        }
                        className="shrink-0 inline-flex items-center gap-1 rounded-md border border-border-subtle px-2 py-0.5 font-sans text-[10px] font-semibold text-text-primary hover:border-apex-blue"
                      >
                        {copiedUrlKey === 'build-cmd' ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-400" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  </li>
                  <li>
                    Upload <code>android/app/build/outputs/bundle/release/app-release.aab</code> to Google Play Console → Closed testing, then copy your{' '}
                    <strong className="text-text-primary">Play App Signing SHA-256 fingerprint</strong> into{' '}
                    <code>/public/.well-known/assetlinks.json</code>.
                  </li>
                  <li>
                    Paste these live URLs into Google Play Console:
                    <div className="mt-1.5 space-y-1.5 rounded-lg bg-bg-secondary p-2.5 font-mono text-[11px] text-sky-300">
                      {[
                        { key: 'privacy', label: 'Privacy Policy', url: `${origin}/privacy` },
                        { key: 'delete', label: 'Account Deletion', url: `${origin}/delete-account` },
                        { key: 'assetlinks', label: 'Asset Links', url: `${origin}/.well-known/assetlinks.json` },
                        { key: 'app-ads', label: 'AdMob app-ads.txt', url: `${origin}/app-ads.txt` },
                      ].map((row) => (
                        <div key={row.key} className="flex items-center justify-between gap-2">
                          <span className="truncate">
                            <span className="text-text-muted">{row.label}: </span>
                            {row.url}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopyPlayUrl(row.key, row.url)}
                            className="shrink-0 inline-flex items-center gap-1 rounded-md border border-border-subtle px-2 py-0.5 font-sans text-[10px] font-semibold text-text-primary hover:border-apex-blue"
                          >
                            {copiedUrlKey === row.key ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-400" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  </li>
                  <li>
                    <strong className="text-emerald-400">Google Play Billing &amp; AdMob Ready:</strong> Open the{' '}
                    <button
                      type="button"
                      onClick={() => setTab('billing_ads')}
                      className="underline font-semibold text-apex-blue"
                    >
                      Billing &amp; Ads tab
                    </button>{' '}
                    to copy all 8 Play Console product SKUs and verify your live <code>/app-ads.txt</code> file.
                  </li>
                </ol>
              </div>
            </>
          )}

          {tab === 'billing_ads' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/8 p-4 space-y-2">
                <p className="text-sm font-bold text-text-primary">
                  Google Play Billing v7.1.1 &amp; AdMob + UMP Consent SDK Integrated
                </p>
                <ul className="space-y-1.5">
                  {[
                    'Android app routes all digital subscriptions, passes, and packs exclusively through Google Play BillingClient v7.1.1 (no external payment links inside Android app).',
                    'Server-side verification endpoint (/api/play/billing/verify) authenticates Firebase ID tokens, enforces SKU allowlist + replay protection, and verifies receipts against Google Play Developer API v3.',
                    'Google UMP Consent SDK (3.1.0) collects GDPR/CCPA consent before AdMob (23.6.0) initializes; AD_ID permission declared in AndroidManifest.xml.',
                    'Adaptive banner sits in a dedicated native container outside the WebView, auto-hides whenever the keyboard opens, and is 100% disabled for all paid subscribers & owner accounts.',
                  ].map((line, i) => (
                    <li key={i} className="flex items-start gap-2 text-text-primary">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Live app-ads.txt & Quick Policy Actions */}
              <div className="rounded-xl border border-border-subtle bg-bg-primary/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-text-primary">Live AdMob Seller File (/app-ads.txt)</p>
                    <p className="font-mono text-[11px] text-sky-300">{origin}/app-ads.txt</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyPlayUrl('app-ads-tab', `${origin}/app-ads.txt`, 'app-ads.txt URL')}
                      className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-border-subtle px-3 py-1 text-[11px] font-semibold text-text-primary hover:border-apex-blue"
                    >
                      {copiedUrlKey === 'app-ads-tab' ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Copy URL</span>
                        </>
                      )}
                    </button>
                    <a
                      href="/app-ads.txt"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-apex-blue/35 bg-apex-blue/10 px-3 py-1 text-[11px] font-semibold text-apex-blue hover:bg-apex-blue/20"
                    >
                      <span>Open</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border-subtle">
                  <button
                    type="button"
                    onClick={() => {
                      const opened = openAdPrivacyChoices();
                      if (!opened) {
                        onNotify?.('Ad privacy form opens automatically inside the Android app via Google UMP.');
                      }
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl border border-border-subtle bg-bg-secondary text-xs font-semibold text-text-primary hover:border-apex-blue"
                  >
                    Ad Privacy Choices (UMP)
                  </button>
                  <button
                    type="button"
                    onClick={openManageGooglePlaySubscriptions}
                    className="min-h-[40px] px-3.5 rounded-xl bg-apex-blue text-white text-xs font-semibold hover:opacity-95 inline-flex items-center gap-1.5"
                  >
                    <span>Manage Google Play Subscriptions</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Google Play Console SKU Table */}
              <div className="rounded-xl border border-border-subtle bg-bg-primary/70 p-4 space-y-2.5">
                <p className="text-xs font-bold text-text-primary">
                  Play Console Product IDs (Copy into Google Play Console → Monetize)
                </p>
                <div className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-bg-secondary">
                  {PLAY_CONSOLE_SKUS.map((sku) => (
                    <div key={sku.id} className="flex items-center justify-between gap-2 px-3 py-2">
                      <div className="min-w-0">
                        <div className="font-mono text-[11px] font-semibold text-sky-300 truncate">
                          {sku.id}
                        </div>
                        <div className="text-[11px] text-text-muted">
                          {sku.type} · {sku.tier}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyPlayUrl(`sku-${sku.id}`, sku.id, sku.id)}
                        className="shrink-0 min-h-[32px] inline-flex items-center gap-1 rounded-md border border-border-subtle px-2.5 py-1 text-[11px] font-semibold text-text-primary hover:border-apex-blue"
                      >
                        {copiedUrlKey === `sku-${sku.id}` ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-400" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-text-muted leading-relaxed">
                  Before production release, set your real <code>ADMOB_APP_ID</code>, <code>ADMOB_BANNER_ID</code>,{' '}
                  <code>ADMOB_REWARDED_ID</code>, and <code>ADMOB_INTERSTITIAL_ID</code> in{' '}
                  <code>android/gradle.properties</code>, and add <code>GOOGLE_PLAY_SERVICE_ACCOUNT_JSON</code> +{' '}
                  <code>ADMOB_PUBLISHER_ID</code> to your server environment.
                </p>
              </div>
            </div>
          )}

          {tab === 'assets' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-border-subtle bg-bg-primary/70 p-3 space-y-2">
                  <p className="text-xs font-bold text-text-primary">Play Store Feature Graphic (16:9)</p>
                  <div className="aspect-video w-full overflow-hidden rounded-lg bg-[#060913] border border-border-subtle">
                    <img
                      src="/src/assets/images/play_store_feature_graphic_1795509559091.jpg"
                      alt="ApexNova AI Google Play Feature Graphic"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <p className="text-[11px] text-text-muted">
                    Resize/crop to 1024×500 PNG or JPG when uploading to Play Console Store Listing.
                  </p>
                </div>

                <div className="rounded-xl border border-border-subtle bg-bg-primary/70 p-3 space-y-2">
                  <p className="text-xs font-bold text-text-primary">Social Launch Visual (16:9)</p>
                  <div className="aspect-video w-full overflow-hidden rounded-lg bg-[#060913] border border-border-subtle">
                    <img
                      src="/src/assets/images/play_store_social_launch_1795509559849.jpg"
                      alt="ApexNova AI Social Launch Announcement Visual"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <p className="text-[11px] text-text-muted">
                    Ready for X, LinkedIn, YouTube &amp; launch announcements (copy in /play-store/SOCIAL_LAUNCH_KIT.md).
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 rounded-xl border border-border-subtle bg-bg-primary/70 p-3.5">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-[#060913] border border-border-subtle">
                  <img
                    src="/src/assets/images/play_store_app_icon_1795509559203.jpg"
                    alt="ApexNova AI High-Resolution App Icon"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="space-y-1 min-w-0">
                  <p className="text-xs font-bold text-text-primary">
                    App Icon Showcase &amp; Android Adaptive Launcher Vectors
                  </p>
                  <p className="text-[11px] text-text-muted leading-relaxed">
                    Application ID <code className="text-sky-300">ai.apexnova.app</code> · Package includes 512×512 PNG icons in <code>/public/</code> and safe-zone adaptive vector icons in <code>/android/app/src/main/res/mipmap-anydpi-v26/</code>.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-border-subtle bg-bg-primary/70 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-text-primary">
                    Play Console Short Description ({STORE_SHORT_DESC.length}/80 chars)
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyPlayUrl('short-desc', STORE_SHORT_DESC, 'Short Description')
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-border-subtle px-2.5 py-1 text-[11px] font-semibold text-text-primary hover:border-apex-blue"
                  >
                    {copiedUrlKey === 'short-desc' ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="rounded-lg bg-bg-secondary px-3 py-2 text-xs text-text-primary">
                  {STORE_SHORT_DESC}
                </p>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <p className="text-xs font-bold text-text-primary">
                    v1.0.0 Release Notes ({STORE_RELEASE_NOTES.length}/500 chars)
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyPlayUrl('release-notes', STORE_RELEASE_NOTES, 'Release Notes')
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-border-subtle px-2.5 py-1 text-[11px] font-semibold text-text-primary hover:border-apex-blue"
                  >
                    {copiedUrlKey === 'release-notes' ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="whitespace-pre-wrap rounded-lg bg-bg-secondary px-3 py-2 font-sans text-xs text-text-primary leading-relaxed">
                  {STORE_RELEASE_NOTES}
                </pre>
                <p className="text-[11px] text-text-muted">
                  Full 4,000-char store description, IARC rating guide, and Data Safety form answers are ready in{' '}
                  <code>/play-store/STORE_LISTING.md</code> and <code>/play-store/PLAY_CONSOLE_DECLARATIONS.md</code>.
                </p>
              </div>
            </div>
          )}

          {tab === 'privacy' && (
            <div className="space-y-3">
              <div className="rounded-xl border border-border-subtle bg-bg-primary/70 p-4 space-y-2">
                <p className="text-sm font-bold text-text-primary">Google Play Data Safety Summary</p>
                <ul className="space-y-1.5">
                  <li>
                    <strong className="text-text-primary">Data encrypted in transit?</strong> Yes (HTTPS / TLS for web &amp; API requests).
                  </li>
                  <li>
                    <strong className="text-text-primary">User can request data deletion?</strong> Yes — local/workspace controls in-app, plus full account &amp; server-side deletion via <code>/delete-account</code> or <code>apexnovagames.offic@gmail.com</code>.
                  </li>
                  <li>
                    <strong className="text-text-primary">Personal info processed (optional login &amp; features):</strong> Google account info (Name, Email, Firebase User ID), optional @username/profile, synced chats/projects/memories/prompts/planner tasks, and optional social, creator, community, payment, and push records when those features are used.
                  </li>
                  <li>
                    <strong className="text-text-primary">Advertising &amp; UMP Consent (Android Free Tier):</strong> The Android build integrates Google AdMob + Google UMP Consent SDK for free-tier users (<code>AD_ID</code> declared in manifest, <code>/app-ads.txt</code> live). Paid subscribers &amp; owner accounts are ad-free.
                  </li>
                  <li>
                    <strong className="text-text-primary">In-App Purchases &amp; Subscriptions:</strong> Android digital purchases use Google Play Billing Library v7.1.1 with server-side receipt verification; web shop supports direct UPI and Web3 crypto records.
                  </li>
                  <li>
                    <strong className="text-text-primary">Audio / Camera / Location / Notifications:</strong> Optional permissions requested only when you activate voice/calls, visual capture, Maps Explorer, or push alerts.
                  </li>
                </ul>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href="/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-apex-blue/35 bg-apex-blue/10 px-4 py-2 font-semibold text-apex-blue hover:bg-apex-blue/20"
                >
                  <span>Open Public Privacy Policy Page (/privacy)</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <a
                  href="/terms"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-bg-primary px-4 py-2 font-semibold text-text-primary hover:border-apex-blue"
                >
                  <span>Terms of Service (/terms)</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          )}

          {tab === 'deletion' && (
            <div className="space-y-3">
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/8 p-4 space-y-2">
                <p className="text-sm font-bold text-rose-200">
                  Workspace &amp; Account Data Deletion
                </p>
                <p className="text-xs text-text-secondary">
                  {userEmail
                    ? `Signed in as ${userEmail}. Clicking below deletes your currently synced Firestore conversations, projects, memories, saved prompts, planner tasks, and local workspace data on this device. To also delete your Firebase Authentication account, saved server API keys, or backend social/creator/billing records, email apexnovagames.offic@gmail.com.`
                    : 'Clicking below permanently wipes all your local ApexNova AI conversations, saved prompts, and preferences on this device.'}
                </p>

                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete Workspace Data</span>
                  </button>
                ) : (
                  <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-rose-500/40 bg-bg-primary p-3">
                    <span className="text-xs font-semibold text-rose-200">
                      Are you sure? This cannot be undone.
                    </span>
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => void handleDelete()}
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-50"
                    >
                      {deleting ? 'Deleting…' : 'Yes, Delete Permanently'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-lg border border-border-subtle px-3 py-1.5 text-xs text-text-secondary hover:bg-bg-elevated"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>

              <a
                href="/delete-account"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-apex-blue hover:underline"
              >
                <span>Open Public Account Deletion URL (/delete-account)</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          )}

          {tab === 'safety' && (
            <div className="rounded-xl border border-border-subtle bg-bg-primary/70 p-4 space-y-2.5">
              <p className="text-sm font-bold text-text-primary">
                Google Play AI-Generated Content Policy Compliance
              </p>
              <p>
                Every AI-generated message in ApexNova AI includes a 1-tap{' '}
                <strong className="text-text-primary">Report / Flag</strong> control right beneath the response.
                Users can flag inaccurate, harmful, offensive, or privacy-concerning outputs in one tap without sharing personal data.
              </p>
              <p className="text-text-muted">
                All reports are logged anonymously as aggregate category counts to continuously improve safety prompts and filters.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
