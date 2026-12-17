import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  Camera,
  Check,
  CheckCircle2,
  Clipboard,
  Clock,
  Compass,
  Crown,
  Download,
  Gamepad2,
  History,
  Loader2,
  Lock,
  Monitor,
  OctagonAlert,
  Play,
  Power,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Swords,
  Target,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  actOnGamePilotAutomationPlan,
  analyzeWithGamePilot,
  connectGamePilot,
  createGamePilotAutomationPlan,
  disconnectGamePilot,
  fetchGamePilotCatalog,
  fetchGamePilotSession,
  pushGamePilotTelemetry,
  recordGamePilotPractice,
  type GamePilotAccessInfo,
  type GamePilotCatalogEntry,
  type GamePilotGameId,
  type GamePilotIntegrationMethod,
  type GamePilotModeDef,
  type GamePilotModeId,
  type GamePilotSessionRecord,
} from '../lib/aiClient';
import { MarkdownRenderer } from './MarkdownRenderer';

interface GamePilotModalProps {
  open: boolean;
  isDark: boolean;
  onClose: () => void;
  user: User | null;
  idToken: string | null;
  onOpenShop: (tab?: 'store' | 'compare' | 'plan') => void;
  onRequestSignIn: () => void;
  onRefreshSubscription: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const CHESS_PRESETS: Array<{ label: string; fen: string }> = [
  {
    label: 'Italian Game (Mainline)',
    fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3',
  },
  {
    label: 'Sicilian Najdorf',
    fen: 'rnbqkb1r/1p2pppp/p2p1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R w KQkq - 0 6',
  },
  {
    label: 'Lucena Endgame',
    fen: '1K1k4/1P6/8/8/8/8/r7/4R3 w - - 0 1',
  },
];

export const GamePilotModal: React.FC<GamePilotModalProps> = ({
  open,
  isDark,
  onClose,
  user,
  idToken,
  onOpenShop,
  onRequestSignIn,
  onRefreshSubscription,
  onNotify,
}) => {
  const [loading, setLoading] = useState(true);
  const [refreshingSub, setRefreshingSub] = useState(false);
  const [catalog, setCatalog] = useState<GamePilotCatalogEntry[]>([]);
  const [modes, setModes] = useState<GamePilotModeDef[]>([]);
  const [access, setAccess] = useState<GamePilotAccessInfo | null>(null);
  const [session, setSession] = useState<GamePilotSessionRecord | null>(null);

  const [selectedGameId, setSelectedGameId] = useState<GamePilotGameId>('chess');
  const [selectedMethod, setSelectedMethod] = useState<GamePilotIntegrationMethod>('official_api');
  const [selectedMode, setSelectedMode] = useState<GamePilotModeId>('victory_coach');
  const [connecting, setConnecting] = useState(false);

  // Live telemetry inputs
  const [telemetryJsonText, setTelemetryJsonText] = useState('');
  const [submittingTelemetry, setSubmittingTelemetry] = useState(false);
  const [probingLolLocal, setProbingLolLocal] = useState(false);

  // Consented browser screen capture
  const [screenActive, setScreenActive] = useState(false);
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const videoElemRef = useRef<HTMLVideoElement | null>(null);
  const lastCaptureAtRef = useRef(0);

  // AI Coach prompt & output
  const [promptInput, setPromptInput] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [coachError, setCoachError] = useState<string | null>(null);

  // Mode D — Practice & Training
  const [drillTopic, setDrillTopic] = useState('Objective Timing & Map Awareness');
  const [drillScore, setDrillScore] = useState(82);
  const [drillStrengths, setDrillStrengths] = useState('Strong economy and lane priority');
  const [drillFocus, setDrillFocus] = useState('Track vision wards 45s before objective spawn');
  const [savingPractice, setSavingPractice] = useState(false);

  // Mode E — Permitted Automation
  const [autoGoal, setAutoGoal] = useState('Review tactical line & archive position study');
  const [autoBusy, setAutoBusy] = useState(false);

  // Live Historical Log of Match Insights & Strategy Recommendations
  const [logModeFilter, setLogModeFilter] = useState<'all' | GamePilotModeId>('all');
  const [logOnlyCurrentGame, setLogOnlyCurrentGame] = useState(false);
  const [logSearch, setLogSearch] = useState('');
  const [copiedAdviceId, setCopiedAdviceId] = useState<string | null>(null);

  const activeGame = useMemo(
    () => catalog.find((g) => g.id === selectedGameId) || catalog[0] || null,
    [catalog, selectedGameId]
  );

  const filteredAdviceLog = useMemo(() => {
    const items = session?.recentAdvice || [];
    const q = logSearch.trim().toLowerCase();
    return items.filter((adv) => {
      if (logOnlyCurrentGame && adv.gameId !== selectedGameId) return false;
      if (logModeFilter !== 'all' && adv.mode !== logModeFilter) return false;
      if (q) {
        const haystack =
          `${adv.gameId} ${adv.mode} ${adv.prompt} ${adv.response} ${adv.modelUsed}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [session?.recentAdvice, logOnlyCurrentGame, selectedGameId, logModeFilter, logSearch]);

  const stopScreenCapture = useCallback(() => {
    if (screenStreamRef.current) {
      for (const track of screenStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      screenStreamRef.current = null;
    }
    if (videoElemRef.current) {
      videoElemRef.current.srcObject = null;
    }
    setScreenActive(false);
  }, []);

  const loadGamePilotState = useCallback(async () => {
    setLoading(true);
    setCoachError(null);
    try {
      let token = idToken;
      if (!token && user) {
        token = await user.getIdToken().catch(() => null);
      }
      const cat = await fetchGamePilotCatalog(token);
      setCatalog(cat.catalog);
      setModes(cat.modes);
      setAccess(cat.access);

      if (cat.access.entitled && token) {
        const sessRes = await fetchGamePilotSession(token);
        setSession(sessRes.session);
        setSelectedGameId(sessRes.session.gameId);
        setSelectedMethod(sessRes.session.integrationMethod);
        setSelectedMode(sessRes.session.mode);
      } else {
        setSession(null);
      }
    } catch (err) {
      setCoachError(err instanceof Error ? err.message : 'Unable to load ApexNova GamePilot.');
    } finally {
      setLoading(false);
    }
  }, [idToken, user]);

  useEffect(() => {
    if (open) {
      void loadGamePilotState();
    } else {
      stopScreenCapture();
    }
  }, [open, loadGamePilotState, stopScreenCapture]);

  useEffect(() => {
    if (activeGame && !telemetryJsonText) {
      setTelemetryJsonText(activeGame.sampleTelemetryHint);
    }
  }, [activeGame, telemetryJsonText]);

  const getFreshToken = useCallback(async () => {
    if (idToken) return idToken;
    if (user) return user.getIdToken();
    return null;
  }, [idToken, user]);

  const handleSelectGame = (game: GamePilotCatalogEntry) => {
    setSelectedGameId(game.id);
    setSelectedMethod(game.integrations[0]?.method || 'official_api');
    setTelemetryJsonText(game.sampleTelemetryHint);
    setCoachError(null);
  };

  const handleToggleConnect = async () => {
    const token = await getFreshToken();
    if (!token) {
      onRequestSignIn();
      return;
    }
    setConnecting(true);
    setCoachError(null);
    try {
      if (session?.connected && session.gameId === selectedGameId) {
        const res = await disconnectGamePilot(token);
        setSession(res.session);
        onNotify('GamePilot adapter disconnected.');
      } else {
        const res = await connectGamePilot(token, {
          gameId: selectedGameId,
          integrationMethod: selectedMethod,
          mode: selectedMode,
        });
        setSession(res.session);
        onNotify(`Connected ${activeGame?.name || selectedGameId} cleanly!`);
      }
    } catch (err) {
      setCoachError(err instanceof Error ? err.message : 'Connection update failed.');
    } finally {
      setConnecting(false);
    }
  };

  const handlePushTelemetry = async (overridePayload?: Record<string, unknown>, label?: string) => {
    const token = await getFreshToken();
    if (!token) {
      onRequestSignIn();
      return;
    }
    setSubmittingTelemetry(true);
    setCoachError(null);
    try {
      const payload = overridePayload || (JSON.parse(telemetryJsonText) as Record<string, unknown>);
      const res = await pushGamePilotTelemetry(token, {
        gameId: selectedGameId,
        payload,
        sourceLabel: label || 'Submitted Telemetry',
      });
      setSession((prev) => (prev ? { ...prev, lastTelemetry: res.telemetry } : prev));
      onNotify(`Telemetry synced for ${activeGame?.name || selectedGameId}.`);
    } catch (err) {
      setCoachError(err instanceof Error ? err.message : 'Invalid telemetry JSON.');
    } finally {
      setSubmittingTelemetry(false);
    }
  };

  const handleProbeLocalLolClient = async () => {
    setProbingLolLocal(true);
    setCoachError(null);
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 2200);
      const res = await fetch('https://127.0.0.1:2999/liveclientdata/allgamedata', {
        signal: controller.signal,
      }).finally(() => window.clearTimeout(timer));
      if (!res.ok) {
        throw new Error(`Local Riot client returned HTTP ${res.status}`);
      }
      const data = (await res.json()) as Record<string, unknown>;
      setTelemetryJsonText(JSON.stringify(data, null, 2));
      await handlePushTelemetry(data, 'Riot Live Client API (127.0.0.1:2999)');
    } catch {
      setCoachError(
        'No local League of Legends match detected on 127.0.0.1:2999 (or blocked by browser localhost TLS/CORS while playing). You can paste/upload an exported JSON snapshot below.'
      );
    } finally {
      setProbingLolLocal(false);
    }
  };

  const handleStartScreenCapture = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setCoachError('Browser screen capture (getDisplayMedia) is not supported on this device.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 5 },
        audio: false,
      });
      screenStreamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      if (track) {
        track.onended = () => {
          stopScreenCapture();
        };
      }
      if (videoElemRef.current) {
        videoElemRef.current.srcObject = stream;
        await videoElemRef.current.play().catch(() => {});
      }
      setScreenActive(true);
      onNotify('Consented screen capture active — click "Capture & Analyze" whenever ready.');
    } catch {
      setCoachError('Screen capture permission was cancelled.');
    }
  };

  const captureFrameDataUrl = (): string | undefined => {
    if (!screenActive || !videoElemRef.current) return undefined;
    const now = Date.now();
    if (now - lastCaptureAtRef.current < 2500 && capturedPreview) {
      return capturedPreview;
    }
    const v = videoElemRef.current;
    if (!v.videoWidth || !v.videoHeight) return undefined;
    const maxW = 960;
    const scale = Math.min(1, maxW / v.videoWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(v.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(v.videoHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    lastCaptureAtRef.current = now;
    setCapturedPreview(dataUrl);
    return dataUrl;
  };

  const handleAnalyze = async (includeScreenFrame = false, promptOverride?: string) => {
    const token = await getFreshToken();
    if (!token) {
      onRequestSignIn();
      return;
    }
    setAnalyzing(true);
    setCoachError(null);
    try {
      const frameDataUrl = includeScreenFrame || screenActive ? captureFrameDataUrl() : undefined;
      const res = await analyzeWithGamePilot(token, {
        gameId: selectedGameId,
        mode: selectedMode,
        prompt:
          (promptOverride && promptOverride.trim()) ||
          promptInput.trim() ||
          `Analyze current state in ${activeGame?.name || selectedGameId} and recommend optimal next plays.`,
        screenshotBase64: frameDataUrl,
        screenshotMime: 'image/jpeg',
      });
      setSession(res.session);
      if (!promptOverride) setPromptInput('');
    } catch (err) {
      setCoachError(err instanceof Error ? err.message : 'GamePilot AI analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSavePractice = async () => {
    const token = await getFreshToken();
    if (!token) return;
    setSavingPractice(true);
    try {
      const res = await recordGamePilotPractice(token, {
        gameId: selectedGameId,
        drillTopic,
        score: drillScore,
        strengths: drillStrengths,
        focusNext: drillFocus,
      });
      setSession((prev) =>
        prev ? { ...prev, practiceHistory: res.practiceHistory } : prev
      );
      onNotify('Practice & Training drill saved.');
    } catch (err) {
      setCoachError(err instanceof Error ? err.message : 'Unable to save practice drill.');
    } finally {
      setSavingPractice(false);
    }
  };

  const handleCreateAutomation = async () => {
    const token = await getFreshToken();
    if (!token) return;
    setAutoBusy(true);
    setCoachError(null);
    try {
      const res = await createGamePilotAutomationPlan(token, {
        gameId: selectedGameId,
        goal: autoGoal,
      });
      setSession((prev) => (prev ? { ...prev, automationPlan: res.plan } : prev));
    } catch (err) {
      setCoachError(err instanceof Error ? err.message : 'Unable to prepare automation steps.');
    } finally {
      setAutoBusy(false);
    }
  };

  const handleAutomationAction = async (
    action: 'approve_step' | 'approve_all' | 'emergency_stop',
    stepIndex?: number
  ) => {
    const token = await getFreshToken();
    if (!token) return;
    setAutoBusy(true);
    try {
      const res = await actOnGamePilotAutomationPlan(token, { action, stepIndex });
      setSession((prev) => (prev ? { ...prev, automationPlan: res.plan } : prev));
      if (action === 'emergency_stop') {
        onNotify('EMERGENCY STOP engaged — all permitted automation steps halted.');
      }
    } catch (err) {
      setCoachError(err instanceof Error ? err.message : 'Automation action failed.');
    } finally {
      setAutoBusy(false);
    }
  };

  const handleRestorePurchases = async () => {
    setRefreshingSub(true);
    try {
      await onRefreshSubscription();
      await loadGamePilotState();
      onNotify('Subscription entitlement checked.');
    } finally {
      setRefreshingSub(false);
    }
  };

  const handleCopyAdvice = async (advId: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedAdviceId(advId);
      window.setTimeout(() => setCopiedAdviceId((prev) => (prev === advId ? null : prev)), 1800);
      onNotify('Match insight copied to clipboard.');
    } catch {
      onNotify('Unable to copy insight.');
    }
  };

  const handleExportAdviceLog = () => {
    if (!filteredAdviceLog.length) return;
    const lines: string[] = [
      '# ApexNova GamePilot — Live Match Insights & Strategy Log',
      `Exported: ${new Date().toLocaleString()}`,
      `Entries: ${filteredAdviceLog.length}`,
      '',
    ];
    for (const adv of filteredAdviceLog) {
      const ts = adv.createdAt ? new Date(adv.createdAt).toLocaleString() : 'Live';
      lines.push(`## ${adv.gameId.toUpperCase()} · ${adv.mode.replace(/_/g, ' ')} (${ts})`);
      lines.push(`- Model: ${adv.modelUsed}`);
      lines.push(`- Prompt: ${adv.prompt}`);
      lines.push('');
      lines.push(adv.response);
      lines.push('\n---\n');
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gamepilot-match-insights-${Date.now()}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onNotify(`Exported ${filteredAdviceLog.length} match insight(s) as Markdown.`);
  };

  if (!open) return null;

  const isEntitled = Boolean(access?.entitled);
  const avgPracticeScore =
    session && session.practiceHistory.length > 0
      ? Math.round(
          session.practiceHistory.reduce((acc, item) => acc + item.score, 0) /
            session.practiceHistory.length
        )
      : null;

  const dotaGsiConfigSnippet =
    session && typeof window !== 'undefined'
      ? `"ApexNova GamePilot GSI"\n{\n  "uri" "${window.location.origin}/api/gamepilot/telemetry/gsi"\n  "timeout" "5.0"\n  "buffer" "0.1"\n  "throttle" "1.0"\n  "auth"\n  {\n    "uid" "${session.uid}"\n    "token" "${session.telemetryToken}"\n  }\n  "data"\n  {\n    "map" "1"\n    "player" "1"\n    "hero" "1"\n  }\n}`
      : '';

  return (
    <div className="fixed inset-0 z-[72] bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-6xl max-h-[94dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#1E2E54] bg-white dark:bg-[#070D1D] text-slate-900 dark:text-white shadow-2xl overflow-hidden">
        {/* Top Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-[#162242] bg-gradient-to-r from-[#2E7BFF]/10 via-indigo-500/8 to-emerald-500/8 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#2E7BFF] to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md">
              <Gamepad2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold font-display truncate">
                  ApexNova GamePilot
                </h2>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30">
                  Premium AI Coach
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                  <ShieldCheck className="w-3 h-3" />
                  Fair-Play Safe
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-[#8DA2C8] truncate">
                Your AI. Your Game. Your Winning Strategy.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {session?.automationPlan && (
              <button
                type="button"
                onClick={() => void handleAutomationAction('emergency_stop')}
                className="min-h-[36px] px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
                title="Immediately stop all GamePilot automation steps"
              >
                <OctagonAlert className="w-4 h-4" />
                <span className="hidden sm:inline">Emergency Stop</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#131F3D]"
              aria-label="Close GamePilot"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto apex-scroll p-4 sm:p-6">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-[#8EA2C8]">
              <Loader2 className="w-7 h-7 animate-spin text-[#2E7BFF]" />
              <p className="text-sm font-medium">Verifying subscription entitlement &amp; adapters…</p>
            </div>
          ) : !isEntitled ? (
            /* Premium Upgrade Gate */
            <div className="max-w-3xl mx-auto space-y-6 py-4">
              <div className="rounded-2xl border border-amber-500/35 bg-gradient-to-br from-amber-500/10 via-[#2E7BFF]/8 to-indigo-500/10 p-6 text-center space-y-4">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
                  <Lock className="w-7 h-7 text-amber-500" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-xl font-bold font-display">
                    Unlock ApexNova GamePilot with a Paid Plan
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-[#A5B7D6] max-w-xl mx-auto leading-relaxed">
                    {access?.reason ||
                      'GamePilot is an exclusive premium feature verified on our backend. Upgrade to Starter (from ₹50/mo) or any higher plan with a 30-day free trial.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                  {!user && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onRequestSignIn();
                      }}
                      className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-[#293A63] bg-white dark:bg-[#0D162E] text-xs font-semibold hover:border-[#2E7BFF]"
                    >
                      Sign In First
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenShop('store');
                    }}
                    className="min-h-[42px] px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-bold inline-flex items-center gap-2 shadow-md"
                  >
                    <Crown className="w-4 h-4" />
                    <span>Upgrade in ApexNova Shop</span>
                  </button>
                  <button
                    type="button"
                    disabled={refreshingSub}
                    onClick={() => void handleRestorePurchases()}
                    className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-[#293A63] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-[#121D3A] disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshingSub ? 'animate-spin' : ''}`} />
                    <span>Restore / Refresh Plan</span>
                  </button>
                </div>
              </div>

              {/* Honest Preview of Supported Integrations */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#869AC0]">
                  Supported Official Game Adapters ({catalog.length})
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {catalog.map((g) => (
                    <div
                      key={g.id}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-[#192647] bg-slate-50/70 dark:bg-[#0B1328]/70 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold">{g.name}</span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-200 dark:bg-[#162344] text-slate-600 dark:text-[#9CB2D8]">
                          {g.genre}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-[#8DA2C8]">{g.tagline}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            /* Full Premium GamePilot Dashboard */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left Column: Supported Games & Connection Controls */}
              <div className="lg:col-span-4 space-y-4">
                <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-[#192647] bg-slate-50/80 dark:bg-[#0B1328]/90 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#869AC0]">
                      1. Select Supported Game
                    </span>
                    <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      Tier: {access?.tier.toUpperCase()}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {catalog.map((game) => {
                      const isSel = game.id === selectedGameId;
                      const isLiveConnected = session?.connected && session.gameId === game.id;
                      return (
                        <button
                          key={game.id}
                          type="button"
                          onClick={() => handleSelectGame(game)}
                          className={`w-full text-left p-3 rounded-xl border transition-all ${
                            isSel
                              ? 'border-[#2E7BFF] bg-[#2E7BFF]/10 shadow-sm'
                              : 'border-slate-200 dark:border-[#1B284B] bg-white dark:bg-[#0E1730] hover:border-[#2E7BFF]/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold truncate">{game.name}</span>
                            {isLiveConnected ? (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 shrink-0">
                                Connected
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400 shrink-0">
                                {game.genre}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-[#8DA2C8] mt-1 line-clamp-2">
                            {game.tagline}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {activeGame && (
                    <div className="pt-2 border-t border-slate-200 dark:border-[#1A274A] space-y-2.5">
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#9CB2D8]">
                        Integration Channel
                        <select
                          value={selectedMethod}
                          onChange={(e) =>
                            setSelectedMethod(e.target.value as GamePilotIntegrationMethod)
                          }
                          className="mt-1 w-full h-9 px-2.5 rounded-xl border border-slate-200 dark:border-[#1E2E54] bg-white dark:bg-[#081022] text-xs"
                        >
                          {activeGame.integrations.map((intg) => (
                            <option key={intg.method} value={intg.method}>
                              {intg.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <button
                        type="button"
                        disabled={connecting}
                        onClick={() => void handleToggleConnect()}
                        className={`w-full min-h-[40px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors ${
                          session?.connected && session.gameId === selectedGameId
                            ? 'bg-slate-200 dark:bg-[#19284D] text-slate-900 dark:text-white hover:bg-red-500/15 hover:text-red-500'
                            : 'bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white'
                        }`}
                      >
                        {connecting ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Power className="w-4 h-4" />
                        )}
                        <span>
                          {session?.connected && session.gameId === selectedGameId
                            ? `Disconnect ${activeGame.name}`
                            : `Connect ${activeGame.name}`}
                        </span>
                      </button>

                      <div className="text-[11px] text-slate-500 dark:text-[#8599BE] leading-snug">
                        <strong>Capabilities:</strong> {activeGame.capabilities.join(' · ')}
                      </div>
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-300/90 bg-emerald-500/8 border border-emerald-500/20 rounded-lg p-2">
                        {activeGame.automationScopeNote}
                      </div>
                    </div>
                  )}
                </div>

                {/* Consented Browser Screen Capture */}
                <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-[#192647] bg-slate-50/80 dark:bg-[#0B1328]/90 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <Monitor className="w-4 h-4 text-[#2E7BFF]" />
                      Consented Screen Vision
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        screenActive
                          ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                          : 'bg-slate-200 dark:bg-[#162344] text-slate-500'
                      }`}
                    >
                      {screenActive ? 'Sharing' : 'Off'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-[#869AC0]">
                    Share a game window via browser permission so Vision AI sees your minimap, board, or HUD.
                  </p>
                  <video ref={videoElemRef} muted playsInline className="hidden" />
                  {capturedPreview && (
                    <img
                      src={capturedPreview}
                      alt="Captured Game Frame"
                      className="w-full h-24 object-cover rounded-lg border border-slate-200 dark:border-[#1D2D52]"
                    />
                  )}
                  <div className="flex items-center gap-2">
                    {!screenActive ? (
                      <button
                        type="button"
                        onClick={() => void handleStartScreenCapture()}
                        className="flex-1 min-h-[36px] px-3 rounded-xl border border-[#2E7BFF]/45 bg-[#2E7BFF]/10 hover:bg-[#2E7BFF]/20 text-[#1D64E8] dark:text-[#86B6FF] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>Share Game Screen</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={analyzing}
                          onClick={() => void handleAnalyze(true)}
                          className="flex-1 min-h-[36px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                        >
                          <Zap className="w-3.5 h-3.5" />
                          <span>Capture &amp; Coach</span>
                        </button>
                        <button
                          type="button"
                          onClick={stopScreenCapture}
                          className="min-h-[36px] px-2.5 rounded-xl bg-red-500/15 text-red-600 dark:text-red-300 hover:bg-red-500/25 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Square className="w-3.5 h-3.5" />
                          <span>Stop</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Column: 5 Modes + Telemetry + AI Advice Stream */}
              <div className="lg:col-span-8 space-y-4">
                {/* 5 AI Gaming Modes */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {modes.map((m) => {
                    const active = selectedMode === m.id;
                    const Icon =
                      m.id === 'victory_coach'
                        ? Trophy
                        : m.id === 'live_assistant'
                        ? Activity
                        : m.id === 'strategy_planner'
                        ? Compass
                        : m.id === 'practice_training'
                        ? Target
                        : Bot;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedMode(m.id)}
                        className={`p-2.5 rounded-xl border text-left transition-all ${
                          active
                            ? 'border-[#2E7BFF] bg-[#2E7BFF]/14 text-slate-950 dark:text-white shadow-sm'
                            : 'border-slate-200 dark:border-[#1A274A] bg-white dark:bg-[#0B1328] text-slate-600 dark:text-[#96AACD] hover:border-[#2E7BFF]/45'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <Icon className={`w-4 h-4 ${active ? 'text-[#2E7BFF]' : ''}`} />
                          <span className="text-[10px] font-bold uppercase opacity-75">{m.code}</span>
                        </div>
                        <div className="text-xs font-bold mt-1 leading-tight">{m.name}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Live Game Connection Status Banner */}
                <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-[#1A294E] bg-gradient-to-r from-[#2E7BFF]/8 via-white dark:via-[#0B1328] to-emerald-500/8 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        session?.connected && session.gameId === selectedGameId
                          ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.85)]'
                          : 'bg-amber-500'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                        <span>
                          {session?.connected && session.gameId === selectedGameId
                            ? `Connected Live · ${activeGame?.name || selectedGameId}`
                            : `Standby · ${activeGame?.name || selectedGameId} Not Connected`}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-200/80 dark:bg-[#162344] text-[10px] font-semibold text-slate-700 dark:text-[#9CB2D8]">
                          Channel: {selectedMethod.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-[#869AC0] truncate">
                        {session?.lastTelemetry && session.lastTelemetry.gameId === selectedGameId
                          ? `Telemetry active (${session.lastTelemetry.sourceLabel})`
                          : 'Connect game adapter or sync live telemetry for real-time callouts'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={connecting}
                      onClick={() => void handleToggleConnect()}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                        session?.connected && session.gameId === selectedGameId
                          ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white'
                      }`}
                    >
                      {session?.connected && session.gameId === selectedGameId ? 'Live Active' : 'Connect Now'}
                    </button>
                    <button
                      type="button"
                      disabled={analyzing}
                      onClick={() => void handleAnalyze(screenActive)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#253763] bg-white dark:bg-[#0D162E] hover:border-[#2E7BFF] text-[11px] font-bold"
                    >
                      Run Coach
                    </button>
                  </div>
                </div>

                {coachError && (
                  <div className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
                    <span>{coachError}</span>
                  </div>
                )}

                {/* Mode A — Victory Coach Panel */}
                {selectedMode === 'victory_coach' && (
                  <div className="p-4 rounded-2xl border border-amber-500/35 bg-gradient-to-br from-amber-500/8 via-transparent to-[#2E7BFF]/8 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold flex items-center gap-1.5 text-amber-600 dark:text-amber-300">
                        <Trophy className="w-4 h-4" />
                        Victory Coach Mode — Win-Condition &amp; Advantage Execution
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-[#8DA2C8]">
                        Focus: Convert leads into clean wins
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {[
                        {
                          label: 'Identify Win Condition',
                          desc: `Pinpoint the fastest winning path for ${activeGame?.name || 'this match'}`,
                          prompt: `Victory Coach: Identify our highest-probability win condition right now in ${activeGame?.name || selectedGameId} and the exact 3 steps to convert it.`,
                        },
                        {
                          label: 'Mistake & Blunder Guard',
                          desc: 'Detect risky overextensions, traps, or throw conditions',
                          prompt: `Victory Coach: Audit our current state in ${activeGame?.name || selectedGameId} for the biggest potential throws, traps, or tactical mistakes to avoid.`,
                        },
                        {
                          label: 'Closing Sequence',
                          desc: 'Exact endgame / high-ground / checkmate finishing plan',
                          prompt: `Victory Coach: Give a step-by-step closing sequence to cleanly finish the game from the current state in ${activeGame?.name || selectedGameId}.`,
                        },
                      ].map((action) => (
                        <button
                          key={action.label}
                          type="button"
                          disabled={analyzing}
                          onClick={() => void handleAnalyze(screenActive, action.prompt)}
                          className="p-3 rounded-xl border border-amber-500/25 bg-white dark:bg-[#091228] hover:border-amber-500 text-left transition-colors"
                        >
                          <div className="text-xs font-bold text-slate-900 dark:text-white">{action.label}</div>
                          <div className="text-[11px] text-slate-500 dark:text-[#8DA2C8] mt-1">{action.desc}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Mode B — Live Assistant Panel */}
                {selectedMode === 'live_assistant' && (
                  <div className="p-4 rounded-2xl border border-emerald-500/35 bg-gradient-to-br from-emerald-500/8 via-transparent to-cyan-500/8 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold flex items-center gap-1.5 text-emerald-600 dark:text-emerald-300">
                        <Activity className="w-4 h-4" />
                        Live Assistant Panel — Real-Time Tactical Callouts
                      </span>
                      <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        {screenActive ? 'Screen Vision Live' : session?.connected ? 'Adapter Connected' : 'Ready for Sync'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {[
                        {
                          label: 'Next Best Play Now',
                          prompt: `Live Assistant: Give the immediate single highest-EV action to take in the next 10 seconds for ${activeGame?.name || selectedGameId}.`,
                        },
                        {
                          label: 'Threat & Danger Radar',
                          prompt: `Live Assistant: What are the top 2 immediate threats or enemy plays I must respect right now in ${activeGame?.name || selectedGameId}?`,
                        },
                        {
                          label: 'Resource & Tempo Read',
                          prompt: `Live Assistant: Read my current tempo, economy/cooldown state, and whether to press or reset in ${activeGame?.name || selectedGameId}.`,
                        },
                      ].map((q) => (
                        <button
                          key={q.label}
                          type="button"
                          disabled={analyzing}
                          onClick={() => void handleAnalyze(screenActive, q.prompt)}
                          className="px-3 py-2.5 rounded-xl border border-emerald-500/25 bg-white dark:bg-[#091228] hover:border-emerald-500 text-left text-xs font-bold text-slate-900 dark:text-white transition-colors"
                        >
                          ⚡ {q.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Mode C — Strategy Planner Recommendations */}
                {selectedMode === 'strategy_planner' && (
                  <div className="p-4 rounded-2xl border border-[#2E7BFF]/35 bg-gradient-to-br from-[#2E7BFF]/8 via-transparent to-violet-500/8 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold flex items-center gap-1.5 text-[#2E7BFF]">
                        <Compass className="w-4 h-4" />
                        Strategy Planner Recommendations — {activeGame?.name || 'Active Game'}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-[#8DA2C8]">
                        Click any recommendation to generate tailored tactical lines
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      {(selectedGameId === 'chess'
                        ? [
                            {
                              phase: 'Phase 1 · Opening Tempo',
                              title: 'Center Control & King Safety',
                              detail: 'Prioritize rapid minor-piece development, castle early, and contest central squares before flank pawn breaks.',
                            },
                            {
                              phase: 'Phase 2 · Middlegame Plan',
                              title: 'Weak-Square & File Pressure',
                              detail: 'Identify pawn-structure targets, double rooks on half-open files, and avoid unprovoked weakening moves.',
                            },
                            {
                              phase: 'Phase 3 · Endgame Conversion',
                              title: 'King Activation & Passed Pawn',
                              detail: 'Centralize the king immediately in simplified positions and calculate opposition or rook-behind-passed-pawn lines.',
                            },
                          ]
                        : selectedGameId === 'lol'
                        ? [
                            {
                              phase: 'Phase 1 · Laning & Wave State',
                              title: 'Level-2 Priority & Crash Timing',
                              detail: 'Manage slow-push waves to crash cannon waves before backing and protect river vision against 3:15 jungle timers.',
                            },
                            {
                              phase: 'Phase 2 · Midgame Macro',
                              title: 'Cross-Map Objective Trading',
                              detail: 'Shadow sidelanes 45s prior to Dragon/Atakhan spawns and convert picks into tier-2 turret gold or Baron control.',
                            },
                            {
                              phase: 'Phase 3 · Closing Teamfights',
                              title: 'Coordinated Engage & Reset',
                              detail: 'Stack deep wards around Baron/Elder pit, peel carries or flank priority targets with stopwatch/flash tracking.',
                            },
                          ]
                        : selectedGameId === 'dota2'
                        ? [
                            {
                              phase: 'Phase 1 · Lane Equilibrium',
                              title: 'Lotus & Wisdom Shrine Timers',
                              detail: 'Contest 3:00/6:00 healing lotuses and 7:00 Wisdom Shrines while securing ranged creep denies.',
                            },
                            {
                              phase: 'Phase 2 · Smoke & Map Shrink',
                              title: 'Tormentor & Roshan Timing',
                              detail: 'Group with core item spikes (BKB/Blink) under Smoke of Deceit to take outer towers and claim 20-min Tormentor/Roshan.',
                            },
                            {
                              phase: 'Phase 3 · Highground Siege',
                              title: 'Aegis Patience & Buyback Math',
                              detail: 'Force enemy buybacks cleanly before committing deep inside T3/T4 choke points.',
                            },
                          ]
                        : [
                            {
                              phase: 'Phase 1 · Early Resource Loop',
                              title: 'Iron/Diamond & Shield Benchmark',
                              detail: 'Secure shield, food farm, and iron/diamond gear cleanly before risky cave or Nether expeditions.',
                            },
                            {
                              phase: 'Phase 2 · Progression & Buffs',
                              title: 'Enchanting & Potion Prep',
                              detail: 'Establish villager trading hall / enchanting setup plus Fire Resistance and Golden Apples before Boss fights.',
                            },
                            {
                              phase: 'Phase 3 · Endgame Optimization',
                              title: 'Automated Farms & End Raid',
                              detail: 'Build sustainable storage/redstone loops and bring slow-falling/beds or bow power upgrades for clean clears.',
                            },
                          ]
                      ).map((rec) => (
                        <button
                          key={rec.phase}
                          type="button"
                          disabled={analyzing}
                          onClick={() =>
                            void handleAnalyze(
                              screenActive,
                              `Strategy Planner (${rec.phase} — ${rec.title}): Create a tailored action checklist for our current state in ${activeGame?.name || selectedGameId}. Context: ${rec.detail}`
                            )
                          }
                          className="p-3 rounded-xl border border-[#2E7BFF]/25 bg-white dark:bg-[#091228] hover:border-[#2E7BFF] text-left transition-colors flex flex-col justify-between gap-2"
                        >
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-[#2E7BFF]">
                              {rec.phase}
                            </div>
                            <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5">
                              {rec.title}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-[#8DA2C8] mt-1 leading-snug">
                              {rec.detail}
                            </div>
                          </div>
                          <span className="text-[11px] font-bold text-[#2E7BFF]">
                            Deep-Dive This Plan →
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Game-Specific Real Telemetry Panel */}
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#192647] bg-slate-50/75 dark:bg-[#0B1328]/85 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <Swords className="w-4 h-4 text-[#2E7BFF]" />
                      Live Game State &amp; Telemetry ({activeGame?.name})
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {selectedGameId === 'chess' &&
                        CHESS_PRESETS.map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => {
                              const nextPayload = { fen: preset.fen };
                              setTelemetryJsonText(JSON.stringify(nextPayload));
                              void handlePushTelemetry(nextPayload, preset.label);
                            }}
                            className="px-2 py-1 rounded-lg border border-slate-200 dark:border-[#1F315A] bg-white dark:bg-[#0E1832] text-[11px] font-medium hover:border-[#2E7BFF]"
                          >
                            {preset.label}
                          </button>
                        ))}
                      {selectedGameId === 'lol' && (
                        <button
                          type="button"
                          disabled={probingLolLocal}
                          onClick={() => void handleProbeLocalLolClient()}
                          className="px-2.5 py-1 rounded-lg bg-[#2E7BFF]/15 text-[#1D64E8] dark:text-[#86B6FF] text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          {probingLolLocal && <Loader2 className="w-3 h-3 animate-spin" />}
                          <span>Read Local Riot API (127.0.0.1:2999)</span>
                        </button>
                      )}
                      {selectedGameId === 'dota2' && dotaGsiConfigSnippet && (
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(dotaGsiConfigSnippet);
                            onNotify('Copied Valve Dota 2 GSI config file to clipboard!');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          <Clipboard className="w-3 h-3" />
                          <span>Copy Valve GSI Config</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <textarea
                      rows={2}
                      value={telemetryJsonText}
                      onChange={(e) => setTelemetryJsonText(e.target.value)}
                      placeholder="Paste live game JSON, Chess FEN, or HUD state..."
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E2E54] bg-white dark:bg-[#081022] text-xs font-mono focus:outline-none focus:border-[#2E7BFF]"
                    />
                    <button
                      type="button"
                      disabled={submittingTelemetry}
                      onClick={() => void handlePushTelemetry()}
                      className="sm:w-36 min-h-[42px] px-3 rounded-xl bg-slate-900 dark:bg-[#19284D] hover:bg-[#2E7BFF] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0"
                    >
                      {submittingTelemetry ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Activity className="w-3.5 h-3.5" />
                      )}
                      <span>Sync Telemetry</span>
                    </button>
                  </div>

                  {session?.lastTelemetry && session.lastTelemetry.gameId === selectedGameId && (
                    <div className="p-2.5 rounded-xl bg-white dark:bg-[#081022] border border-emerald-500/30 space-y-1">
                      <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                        Verified Telemetry ({session.lastTelemetry.sourceLabel})
                      </div>
                      {session.lastTelemetry.summaryLines.map((line, i) => (
                        <div key={i} className="text-xs text-slate-700 dark:text-[#DCE6F8]">
                          • {line}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Mode D — Practice & Training */}
                {selectedMode === 'practice_training' && (
                  <div className="p-4 rounded-2xl border border-indigo-500/30 bg-indigo-500/5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold flex items-center gap-1.5">
                        <Target className="w-4 h-4 text-indigo-500" />
                        Practice &amp; Training Progress
                      </span>
                      {avgPracticeScore !== null && (
                        <span className="text-xs font-bold px-2.5 py-0.5 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                          Avg Score: {avgPracticeScore}/100 ({session?.practiceHistory.length} drills)
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={drillTopic}
                        onChange={(e) => setDrillTopic(e.target.value)}
                        placeholder="Drill focus topic"
                        className="sm:col-span-2 h-9 px-3 rounded-xl border border-slate-200 dark:border-[#1E2E54] bg-white dark:bg-[#081022] text-xs"
                      />
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={drillScore}
                        onChange={(e) => setDrillScore(Number(e.target.value))}
                        placeholder="Score (0-100)"
                        className="h-9 px-3 rounded-xl border border-slate-200 dark:border-[#1E2E54] bg-white dark:bg-[#081022] text-xs"
                      />
                      <input
                        type="text"
                        value={drillStrengths}
                        onChange={(e) => setDrillStrengths(e.target.value)}
                        placeholder="Strength observed"
                        className="sm:col-span-1 h-9 px-3 rounded-xl border border-slate-200 dark:border-[#1E2E54] bg-white dark:bg-[#081022] text-xs"
                      />
                      <input
                        type="text"
                        value={drillFocus}
                        onChange={(e) => setDrillFocus(e.target.value)}
                        placeholder="Next improvement target"
                        className="sm:col-span-1 h-9 px-3 rounded-xl border border-slate-200 dark:border-[#1E2E54] bg-white dark:bg-[#081022] text-xs"
                      />
                      <button
                        type="button"
                        disabled={savingPractice}
                        onClick={() => void handleSavePractice()}
                        className="h-9 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                      >
                        {savingPractice ? 'Saving…' : 'Log Practice Drill'}
                      </button>
                    </div>
                    {session && session.practiceHistory.length > 0 && (
                      <div className="space-y-1.5 max-h-36 overflow-y-auto apex-scroll">
                        {session.practiceHistory.slice(0, 5).map((item) => (
                          <div
                            key={item.id}
                            className="p-2 rounded-lg bg-white dark:bg-[#081022] border border-slate-200 dark:border-[#192647] flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-semibold">{item.drillTopic}</span>
                              <span className="text-slate-500 dark:text-[#869AC0] ml-2">
                                Next: {item.focusNext}
                              </span>
                            </div>
                            <span className="font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                              {item.score}/100
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Mode E — Permitted Automation */}
                {selectedMode === 'automation' && (
                  <div className="p-4 rounded-2xl border border-amber-500/35 bg-amber-500/5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold flex items-center gap-1.5">
                        <Bot className="w-4 h-4 text-amber-500" />
                        Permitted Automation (Explicit Approval + Emergency Stop)
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-[#8DA2C8]">
                        {activeGame?.supportsAutomation ? 'Supported for local workflows' : 'Blocked on ranked titles'}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={autoGoal}
                        onChange={(e) => setAutoGoal(e.target.value)}
                        placeholder="Describe permitted local workflow goal..."
                        className="flex-1 h-9 px-3 rounded-xl border border-slate-200 dark:border-[#1E2E54] bg-white dark:bg-[#081022] text-xs"
                      />
                      <button
                        type="button"
                        disabled={autoBusy || !activeGame?.supportsAutomation}
                        onClick={() => void handleCreateAutomation()}
                        className="h-9 px-3.5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-xs font-bold shrink-0"
                      >
                        Prepare Steps
                      </button>
                    </div>
                    {session?.automationPlan && (
                      <div className="space-y-2 p-3 rounded-xl bg-white dark:bg-[#081022] border border-slate-200 dark:border-[#1C2C52]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold">{session.automationPlan.title}</span>
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                              session.automationPlan.status === 'emergency_stopped'
                                ? 'bg-red-500/20 text-red-500'
                                : session.automationPlan.status === 'approved'
                                ? 'bg-emerald-500/20 text-emerald-500'
                                : 'bg-amber-500/20 text-amber-500'
                            }`}
                          >
                            {session.automationPlan.status.replace('_', ' ')}
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {session.automationPlan.steps.map((st) => (
                            <div
                              key={st.index}
                              className="flex items-center justify-between gap-2 p-2 rounded-lg border border-slate-200 dark:border-[#182544] text-xs"
                            >
                              <div className="min-w-0">
                                <div className="font-medium">
                                  {st.index}. {st.action}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-[#869AC0]">
                                  Guardrail: {st.safetyCheck}
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={
                                  autoBusy ||
                                  st.approved ||
                                  session.automationPlan?.status === 'emergency_stopped'
                                }
                                onClick={() =>
                                  void handleAutomationAction('approve_step', st.index)
                                }
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                                  st.approved
                                    ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                                    : 'bg-[#2E7BFF] text-white'
                                }`}
                              >
                                {st.approved ? (
                                  <span className="inline-flex items-center gap-1">
                                    <Check className="w-3 h-3" /> Approved
                                  </span>
                                ) : (
                                  'Approve'
                                )}
                              </button>
                            </div>
                          ))}
                        </div>
                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            disabled={
                              autoBusy ||
                              session.automationPlan.status !== 'awaiting_approval'
                            }
                            onClick={() => void handleAutomationAction('approve_all')}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve All</span>
                          </button>
                          <button
                            type="button"
                            disabled={autoBusy}
                            onClick={() => void handleAutomationAction('emergency_stop')}
                            className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1"
                          >
                            <OctagonAlert className="w-3.5 h-3.5" />
                            <span>Emergency Stop</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Ask GamePilot AI Coach */}
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#192647] bg-white dark:bg-[#0B1328] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-[#2E7BFF]" />
                      Ask GamePilot ({modes.find((m) => m.id === selectedMode)?.name})
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Grounded in telemetry &amp; screen capture
                    </span>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={promptInput}
                      onChange={(e) => setPromptInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !analyzing) void handleAnalyze();
                      }}
                      placeholder={`Ask for your next winning play in ${activeGame?.name || 'this game'}...`}
                      className="flex-1 h-10 px-3.5 rounded-xl border border-slate-200 dark:border-[#1E2E54] bg-slate-50 dark:bg-[#081022] text-xs focus:outline-none focus:border-[#2E7BFF]"
                    />
                    <button
                      type="button"
                      disabled={analyzing}
                      onClick={() => void handleAnalyze()}
                      className="h-10 px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
                    >
                      {analyzing ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <Send className="w-3.5 h-3.5" />
                        </>
                      )}
                      <span>Coach Me</span>
                    </button>
                  </div>

                  {/* Live Historical Log of Match Insights & Strategy Recommendations */}
                  <div className="pt-2 border-t border-slate-200 dark:border-[#192647] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <History className="w-4 h-4 text-[#2E7BFF]" />
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          Live Match Insights &amp; Strategy History Log
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          Live ({filteredAdviceLog.length}/{session?.recentAdvice.length || 0})
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={filteredAdviceLog.length === 0}
                        onClick={handleExportAdviceLog}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#21335C] text-[11px] font-semibold inline-flex items-center gap-1 hover:border-[#2E7BFF] disabled:opacity-45"
                      >
                        <Download className="w-3 h-3" />
                        <span>Export Log (.md)</span>
                      </button>
                    </div>

                    {/* Filter Pills & Keyword Search */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'all', label: 'All Modes' },
                          { id: 'victory_coach', label: 'Victory Coach' },
                          { id: 'live_assistant', label: 'Live Assistant' },
                          { id: 'strategy_planner', label: 'Strategy Planner' },
                          { id: 'practice_training', label: 'Practice' },
                        ] as const
                      ).map((pill) => (
                        <button
                          key={pill.id}
                          type="button"
                          onClick={() => setLogModeFilter(pill.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                            logModeFilter === pill.id
                              ? 'border-[#2E7BFF] bg-[#2E7BFF]/15 text-[#2E7BFF]'
                              : 'border-slate-200 dark:border-[#1E2E54] text-slate-600 dark:text-[#8FA4CA] hover:border-[#2E7BFF]/50'
                          }`}
                        >
                          {pill.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setLogOnlyCurrentGame((v) => !v)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                          logOnlyCurrentGame
                            ? 'border-indigo-500 bg-indigo-500/15 text-indigo-500 dark:text-indigo-300'
                            : 'border-slate-200 dark:border-[#1E2E54] text-slate-600 dark:text-[#8FA4CA] hover:border-indigo-500/50'
                        }`}
                      >
                        {activeGame?.name || selectedGameId} Only
                      </button>
                      <div className="relative flex-1 min-w-[150px]">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={logSearch}
                          onChange={(e) => setLogSearch(e.target.value)}
                          placeholder="Filter log insights..."
                          className="w-full h-7 pl-7 pr-2.5 rounded-lg border border-slate-200 dark:border-[#1E2E54] bg-slate-50 dark:bg-[#081022] text-[11px] focus:outline-none focus:border-[#2E7BFF]"
                        />
                      </div>
                    </div>

                    <div className="space-y-3 max-h-80 overflow-y-auto apex-scroll pr-1">
                      {session && session.recentAdvice.length > 0 ? (
                        filteredAdviceLog.length > 0 ? (
                          filteredAdviceLog.map((adv, idx) => {
                            const tsLabel = adv.createdAt
                              ? new Date(adv.createdAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  second: '2-digit',
                                })
                              : 'Live';
                            return (
                              <div
                                key={adv.id}
                                className="p-3.5 rounded-xl border border-slate-200 dark:border-[#1B294B] bg-slate-50/75 dark:bg-[#081022] space-y-2"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-[#869AC0]">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    {idx === 0 && logModeFilter === 'all' && !logSearch && (
                                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-bold text-[10px]">
                                        LATEST
                                      </span>
                                    )}
                                    <span className="font-bold text-[#2E7BFF]">
                                      {adv.gameId.toUpperCase()} · {adv.mode.replace(/_/g, ' ')}
                                    </span>
                                    <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                                      <Clock className="w-3 h-3" />
                                      {tsLabel}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <span className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-[#13203E] text-[10px] font-medium">
                                      {adv.modelUsed}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => void handleCopyAdvice(adv.id, adv.response)}
                                      className="px-2 py-0.5 rounded border border-slate-200 dark:border-[#22335C] hover:border-[#2E7BFF] text-[10px] font-semibold inline-flex items-center gap-1"
                                      title="Copy recommendation"
                                    >
                                      {copiedAdviceId === adv.id ? (
                                        <>
                                          <Check className="w-2.5 h-2.5 text-emerald-500" />
                                          <span>Copied</span>
                                        </>
                                      ) : (
                                        <>
                                          <Clipboard className="w-2.5 h-2.5" />
                                          <span>Copy</span>
                                        </>
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={analyzing}
                                      onClick={() => void handleAnalyze(false, adv.prompt)}
                                      className="px-2 py-0.5 rounded border border-[#2E7BFF]/40 text-[#2E7BFF] hover:bg-[#2E7BFF]/10 disabled:opacity-50 text-[10px] font-semibold inline-flex items-center gap-1"
                                      title="Re-run this coaching query with latest match state"
                                    >
                                      <RefreshCw className="w-2.5 h-2.5" />
                                      <span>Re-run</span>
                                    </button>
                                  </div>
                                </div>
                                <div className="text-xs font-semibold text-slate-700 dark:text-[#C5D4EE]">
                                  Q: {adv.prompt}
                                </div>
                                <div className="text-xs leading-relaxed">
                                  <MarkdownRenderer content={adv.response} isDark={isDark} />
                                </div>
                              </div>
                            );
                          })
                        ) : (
                          <div className="py-6 text-center text-xs text-slate-500 dark:text-[#7E92B8]">
                            No match insights match the active log filter.{' '}
                            <button
                              type="button"
                              onClick={() => {
                                setLogModeFilter('all');
                                setLogOnlyCurrentGame(false);
                                setLogSearch('');
                              }}
                              className="text-[#2E7BFF] font-semibold hover:underline"
                            >
                              Reset filters
                            </button>
                          </div>
                        )
                      ) : (
                        <div className="py-8 text-center text-xs text-slate-500 dark:text-[#7E92B8]">
                          Sync live telemetry, share your game window, or click <strong>Coach Me</strong> to build your live match insights history log.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
