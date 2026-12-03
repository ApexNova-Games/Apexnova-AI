import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowUpRight,
  Bookmark,
  Bot,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  Download,
  FileText,
  Flag,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Play,
  Plus,
  Power,
  Puzzle,
  RefreshCw,
  Search,
  Send,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import {
  PLUGIN_API_VERSION,
  type AssistantKnowledgeFile,
  type AssistantResponseStyle,
  type AssistantVisibility,
  type CommunityAdminOverview,
  type CommunityCatalogResponse,
  type CommunityPlugin,
  type CommunityReport,
  type CustomAssistant,
  type ManifestValidationResult,
  type PluginCategory,
  type PluginExecutionResult,
  type PluginPermission,
  type PluginRuntimeType,
} from '../types/community';
import {
  applyAdminModerationApi,
  createCustomAssistantApi,
  deleteOwnedAssistantApi,
  deleteOwnedPluginApi,
  deletePluginCredentialApi,
  executePluginApi,
  fetchAdminModerationOverviewApi,
  installPluginApi,
  savePluginCredentialApi,
  submitAssistantReviewApi,
  submitCommunityPluginApi,
  submitCommunityReportApi,
  submitPluginReviewApi,
  toggleSaveAssistantApi,
  uninstallPluginApi,
  updatePluginInstallStateApi,
  validatePluginManifestApi,
} from '../lib/communityClient';

interface CommunityHubModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  isOwnerAdmin: boolean;
  catalog: CommunityCatalogResponse | null;
  onRefreshCatalog: () => Promise<void>;
  activeAssistantId: string | null;
  onActivateAssistant: (assistant: CustomAssistant | null) => void;
  onSendToolOutputToChat: (plugin: CommunityPlugin, input: string, output: string) => void;
  onRequestSignIn: () => void;
  onNotify: (msg: string) => void;
  initialTab?: HubTab;
}

export type HubTab = 'plugins' | 'assistants' | 'studio' | 'docs' | 'admin';

const CATEGORIES: Array<{ id: 'all' | PluginCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'research', label: 'Research' },
  { id: 'productivity', label: 'Productivity' },
  { id: 'coding', label: 'Coding' },
  { id: 'learning', label: 'Learning' },
  { id: 'creative', label: 'Creative' },
  { id: 'utilities', label: 'Utilities' },
  { id: 'external', label: 'External Services' },
];

const PERMISSION_META: Record<PluginPermission, { label: string; scope: string }> = {
  'ai:prompt': { label: 'ai:prompt', scope: 'Run bounded AI prompt templates with user-supplied input only' },
  'text:transform': { label: 'text:transform', scope: 'Deterministic text, JSON, CSV, and stats processing' },
  'math:compute': { label: 'math:compute', scope: 'Safe mathematical expression & unit computation (no eval)' },
  'web:fetch_json': { label: 'web:fetch_json', scope: 'SSRF-guarded HTTPS JSON calls to declared public hosts only' },
  'workspace:tasks': { label: 'workspace:tasks', scope: 'Format actionable task checklists for your workspace' },
};

const EXAMPLE_MANIFEST_JSON = JSON.stringify(
  {
    apiVersion: PLUGIN_API_VERSION,
    name: 'SQL Schema Reviewer',
    version: '1.0.0',
    category: 'coding',
    description: 'Audits SQL CREATE TABLE statements for missing indexes, nullable keys, and safety issues.',
    documentation: 'Paste one or more SQL CREATE TABLE definitions. Returns prioritized index and integrity recommendations.',
    permissions: ['ai:prompt'],
    dataAccessNotice: 'Only the SQL snippet you paste is processed. No database credentials or workspace files are accessed.',
    runtime: {
      type: 'prompt_tool',
      promptTemplate: 'Review the following SQL schema for primary keys, foreign keys, indexing, and normalization issues:\n\n{{input}}',
      inputPlaceholder: 'CREATE TABLE orders (id INT, user_id INT, total DECIMAL);',
    },
    supportedWorkflows: ['chat', 'command'],
  },
  null,
  2
);

export const CommunityHubModal: React.FC<CommunityHubModalProps> = ({
  open,
  onClose,
  user,
  isOwnerAdmin,
  catalog,
  onRefreshCatalog,
  activeAssistantId,
  onActivateAssistant,
  onSendToolOutputToChat,
  onRequestSignIn,
  onNotify,
  initialTab = 'plugins',
}) => {
  const [tab, setTab] = useState<HubTab>(initialTab);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'all' | PluginCategory>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Selected plugin runner / details drawer
  const [selectedPlugin, setSelectedPlugin] = useState<CommunityPlugin | null>(null);
  const [runnerInput, setRunnerInput] = useState('');
  const [runningPlugin, setRunningPlugin] = useState(false);
  const [runnerResult, setRunnerResult] = useState<PluginExecutionResult | null>(null);
  const [credentialDraft, setCredentialDraft] = useState('');
  const [savingCred, setSavingCred] = useState(false);

  // Selected assistant detail
  const [selectedAssistant, setSelectedAssistant] = useState<CustomAssistant | null>(null);

  // Reviews
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Report modal state
  const [reportTarget, setReportTarget] = useState<{
    targetType: 'plugin' | 'assistant';
    targetId: string;
    name: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState<CommunityReport['reason']>('broken');
  const [reportDetails, setReportDetails] = useState('');

  // Creator Studio sub-tab
  const [studioMode, setStudioMode] = useState<'plugin' | 'assistant' | 'mine'>('plugin');

  // Plugin builder form
  const [pName, setPName] = useState('');
  const [pVersion, setPVersion] = useState('1.0.0');
  const [pCategory, setPCategory] = useState<PluginCategory>('productivity');
  const [pDesc, setPDesc] = useState('');
  const [pDocs, setPDocs] = useState('');
  const [pRuntimeType, setPRuntimeType] = useState<PluginRuntimeType>('prompt_tool');
  const [pPromptTemplate, setPPromptTemplate] = useState(
    'Analyze the following input clearly and provide structured recommendations:\n\n{{input}}'
  );
  const [pTransformOp, setPTransformOp] = useState<
    'math_eval' | 'unit_convert' | 'json_format' | 'csv_to_markdown' | 'word_stats'
  >('word_stats');
  const [pWebhookUrl, setPWebhookUrl] = useState('');
  const [pWebhookMethod, setPWebhookMethod] = useState<'GET' | 'POST'>('GET');
  const [pAllowedHosts, setPAllowedHosts] = useState('');
  const [pAuthHeaderName, setPAuthHeaderName] = useState('Authorization');
  const [pAuthHeaderPrefix, setPAuthHeaderPrefix] = useState('Bearer ');
  const [pRequiresKey, setPRequiresKey] = useState(false);
  const [pIsPaid, setPIsPaid] = useState(false);
  const [pPricingNotice, setPPricingNotice] = useState('');
  const [pExternalNotice, setPExternalNotice] = useState('');
  const [pDataNotice, setPDataNotice] = useState(
    'Processes only the text you explicitly send when invoking this tool.'
  );
  const [pInputPlaceholder, setPInputPlaceholder] = useState('');
  const [pReleaseNotes, setPReleaseNotes] = useState('Initial community submission.');
  const [validationResult, setValidationResult] = useState<ManifestValidationResult | null>(null);
  const [submittingPlugin, setSubmittingPlugin] = useState(false);

  // Assistant builder form
  const [aName, setAName] = useState('');
  const [aCategory, setACategory] = useState<PluginCategory>('productivity');
  const [aDesc, setADesc] = useState('');
  const [aInstructions, setAInstructions] = useState('');
  const [aStyle, setAStyle] = useState<AssistantResponseStyle>('balanced');
  const [aVisibility, setAVisibility] = useState<AssistantVisibility>('private');
  const [aVersion, setAVersion] = useState('1.0.0');
  const [aUpdateNotes, setAUpdateNotes] = useState('Initial version.');
  const [aStarterPrompt, setAStarterPrompt] = useState('');
  const [aPluginIds, setAPluginIds] = useState<string[]>([]);
  const [aKnowledgeFiles, setAKnowledgeFiles] = useState<AssistantKnowledgeFile[]>([]);
  const [submittingAssistant, setSubmittingAssistant] = useState(false);

  // Admin overview
  const [adminOverview, setAdminOverview] = useState<CommunityAdminOverview | null>(null);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminNote, setAdminNote] = useState('');

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      void onRefreshCatalog();
    }
  }, [open, initialTab, onRefreshCatalog]);

  const loadAdminOverview = async () => {
    if (!user || !isOwnerAdmin) return;
    setAdminLoading(true);
    try {
      const data = await fetchAdminModerationOverviewApi(user);
      setAdminOverview(data);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load Admin Console.');
    } finally {
      setAdminLoading(false);
    }
  };

  useEffect(() => {
    if (open && tab === 'admin' && isOwnerAdmin && user) {
      void loadAdminOverview();
    }
  }, [open, tab, isOwnerAdmin, user]);

  const installedMap = useMemo(() => {
    const map = new Map<string, CommunityCatalogResponse['installedPlugins'][number]>();
    for (const rec of catalog?.installedPlugins ?? []) {
      map.set(rec.pluginId, rec);
    }
    return map;
  }, [catalog]);

  const savedAssistantSet = useMemo(
    () => new Set(catalog?.savedAssistantIds ?? []),
    [catalog]
  );

  const filteredPlugins = useMemo(() => {
    const list = catalog?.plugins ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((p) => {
      if (category !== 'all' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.creatorName.toLowerCase().includes(q)
      );
    });
  }, [catalog, search, category]);

  const filteredAssistants = useMemo(() => {
    const list = [...(catalog?.assistants ?? [])];
    // Include user's own private/unlisted assistants seamlessly in discovery
    const seen = new Set(list.map((a) => a.id));
    for (const mine of catalog?.myAssistants ?? []) {
      if (!seen.has(mine.id)) {
        list.unshift(mine);
        seen.add(mine.id);
      }
    }
    const q = search.trim().toLowerCase();
    return list.filter((a) => {
      if (category !== 'all' && a.category !== category) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.creatorName.toLowerCase().includes(q)
      );
    });
  }, [catalog, search, category]);

  if (!open) return null;

  const derivePermissionsForPluginForm = (): PluginPermission[] => {
    if (pRuntimeType === 'prompt_tool') return ['ai:prompt'];
    if (pRuntimeType === 'json_webhook') return ['web:fetch_json'];
    return pTransformOp === 'math_eval' || pTransformOp === 'unit_convert'
      ? ['math:compute']
      : ['text:transform'];
  };

  const buildPluginManifestPayload = (): Record<string, unknown> => ({
    apiVersion: PLUGIN_API_VERSION,
    name: pName.trim(),
    version: pVersion.trim(),
    category: pCategory,
    description: pDesc.trim(),
    documentation: pDocs.trim(),
    permissions: derivePermissionsForPluginForm(),
    isPaid: pIsPaid,
    pricingNotice: pIsPaid ? pPricingNotice.trim() : undefined,
    externalServiceNotice: pExternalNotice.trim() || undefined,
    dataAccessNotice: pDataNotice.trim(),
    requiresUserApiKey: pRuntimeType === 'json_webhook' && pRequiresKey,
    releaseNotes: pReleaseNotes.trim(),
    supportedWorkflows: ['chat', 'command', 'genius', 'factcheck', 'gameforge', 'creator'],
    runtime:
      pRuntimeType === 'prompt_tool'
        ? {
            type: 'prompt_tool',
            promptTemplate: pPromptTemplate.trim(),
            inputPlaceholder: pInputPlaceholder.trim() || 'Enter text to analyze...',
          }
        : pRuntimeType === 'template_transform'
          ? {
              type: 'template_transform',
              transformOperation: pTransformOp,
              inputPlaceholder: pInputPlaceholder.trim() || 'Enter input data...',
            }
          : {
              type: 'json_webhook',
              webhookUrl: pWebhookUrl.trim(),
              webhookMethod: pWebhookMethod,
              allowedHosts: pAllowedHosts
                .split(',')
                .map((h) => h.trim().toLowerCase())
                .filter(Boolean),
              authHeaderName: pRequiresKey ? pAuthHeaderName.trim() || 'Authorization' : undefined,
              authHeaderPrefix: pRequiresKey ? pAuthHeaderPrefix : undefined,
              inputPlaceholder: pInputPlaceholder.trim() || 'Query parameter value...',
            },
  });

  const handleValidateManifest = async () => {
    try {
      const res = await validatePluginManifestApi(buildPluginManifestPayload());
      setValidationResult(res);
      onNotify(
        res.valid
          ? 'Manifest passed apexnova.plugin/v1 security validation.'
          : `Manifest has ${res.errors.length} validation issue(s).`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Manifest validation failed.');
    }
  };

  const handleSubmitPlugin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequestSignIn();
      return;
    }
    setSubmittingPlugin(true);
    try {
      const payload = buildPluginManifestPayload();
      const plugin = await submitCommunityPluginApi(user, payload);
      setValidationResult({ valid: true, errors: [], warnings: [], normalizedPermissions: plugin.permissions });
      setPName('');
      setPDesc('');
      setPDocs('');
      await onRefreshCatalog();
      setStudioMode('mine');
      onNotify(
        `Submitted "${plugin.name}" v${plugin.version}. It is now in Pending Admin Review before public listing.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to submit plugin.');
    } finally {
      setSubmittingPlugin(false);
    }
  };

  const handleKnowledgeFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 180_000) {
      onNotify('Knowledge files are capped at 180 KB plain text/markdown/JSON.');
      return;
    }
    const text = await file.text();
    const trimmed = text.trim().slice(0, 8000);
    if (!trimmed) {
      onNotify('The selected file appears empty.');
      return;
    }
    setAKnowledgeFiles((prev) => [
      ...prev.slice(0, 4),
      {
        id: `kf_${Date.now()}`,
        name: file.name.slice(0, 100),
        mimeType: file.type || 'text/plain',
        size: file.size,
        excerpt: trimmed,
      },
    ]);
    e.target.value = '';
  };

  const handleCreateAssistant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequestSignIn();
      return;
    }
    setSubmittingAssistant(true);
    try {
      const created = await createCustomAssistantApi(user, {
        name: aName.trim(),
        category: aCategory,
        description: aDesc.trim(),
        instructions: aInstructions.trim(),
        responseStyle: aStyle,
        visibility: aVisibility,
        version: aVersion.trim() || '1.0.0',
        updateNotes: aUpdateNotes.trim(),
        starterPrompts: aStarterPrompt.trim() ? [aStarterPrompt.trim()] : [],
        enabledPluginIds: aPluginIds,
        knowledgeFiles: aKnowledgeFiles,
      });
      setAName('');
      setADesc('');
      setAInstructions('');
      setAStarterPrompt('');
      setAKnowledgeFiles([]);
      setAPluginIds([]);
      await onRefreshCatalog();
      setStudioMode('mine');
      onNotify(
        created.status === 'pending_review'
          ? `Submitted "${created.name}" for Owner approval. It will unlock for use as soon as the Owner approves it.`
          : `Created custom assistant "${created.name}" (${created.visibility}).`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create custom assistant.');
    } finally {
      setSubmittingAssistant(false);
    }
  };

  const handleInstallPlugin = async (plugin: CommunityPlugin) => {
    if (!user) {
      onRequestSignIn();
      return;
    }
    setBusyId(plugin.id);
    try {
      await installPluginApi(user, plugin.id);
      await onRefreshCatalog();
      onNotify(`Installed "${plugin.name}" v${plugin.version}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Installation failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePlugin = async (pluginId: string, nextEnabled: boolean) => {
    if (!user) return;
    setBusyId(pluginId);
    try {
      await updatePluginInstallStateApi(user, pluginId, { enabled: nextEnabled });
      await onRefreshCatalog();
      onNotify(nextEnabled ? 'Plugin enabled.' : 'Plugin disabled.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update plugin state.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdatePluginVersion = async (pluginId: string) => {
    if (!user) return;
    setBusyId(pluginId);
    try {
      await updatePluginInstallStateApi(user, pluginId, { updateToLatest: true });
      await onRefreshCatalog();
      onNotify('Plugin updated to latest version.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUninstallPlugin = async (plugin: CommunityPlugin) => {
    if (!user) return;
    setBusyId(plugin.id);
    try {
      await uninstallPluginApi(user, plugin.id);
      await onRefreshCatalog();
      onNotify(`Uninstalled "${plugin.name}" and cleared any stored credentials.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Uninstall failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveCredential = async (pluginId: string) => {
    if (!user) {
      onRequestSignIn();
      return;
    }
    if (!credentialDraft.trim()) return;
    setSavingCred(true);
    try {
      const saved = await savePluginCredentialApi(user, pluginId, credentialDraft.trim());
      setCredentialDraft('');
      await onRefreshCatalog();
      onNotify(`Saved encrypted credential (${saved.maskedPreview ?? 'secured'}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save credential.');
    } finally {
      setSavingCred(false);
    }
  };

  const handleDeleteCredential = async (pluginId: string) => {
    if (!user) return;
    setSavingCred(true);
    try {
      await deletePluginCredentialApi(user, pluginId);
      await onRefreshCatalog();
      onNotify('Removed stored plugin credential from encrypted vault.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to remove credential.');
    } finally {
      setSavingCred(false);
    }
  };

  const handleRunPlugin = async () => {
    if (!selectedPlugin) return;
    setRunningPlugin(true);
    setRunnerResult(null);
    try {
      const res = await executePluginApi(user, selectedPlugin.id, runnerInput);
      setRunnerResult(res);
    } catch (err) {
      setRunnerResult({
        ok: false,
        pluginId: selectedPlugin.id,
        pluginName: selectedPlugin.name,
        pluginVersion: selectedPlugin.version,
        runtimeType: selectedPlugin.runtime.type,
        permissionsUsed: [],
        outputText: '',
        durationMs: 0,
        error: err instanceof Error ? err.message : 'Plugin execution error.',
      });
    } finally {
      setRunningPlugin(false);
    }
  };

  const handleReviewSubmit = async (targetType: 'plugin' | 'assistant', id: string) => {
    if (!user) {
      onRequestSignIn();
      return;
    }
    if (reviewComment.trim().length < 3) {
      onNotify('Please write at least 3 characters for your review.');
      return;
    }
    setSubmittingReview(true);
    try {
      if (targetType === 'plugin') {
        const updated = await submitPluginReviewApi(user, id, reviewRating, reviewComment.trim());
        setSelectedPlugin(updated);
      } else {
        const updated = await submitAssistantReviewApi(user, id, reviewRating, reviewComment.trim());
        setSelectedAssistant(updated);
      }
      setReviewComment('');
      await onRefreshCatalog();
      onNotify('Review published.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not publish review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequestSignIn();
      return;
    }
    if (!reportTarget) return;
    try {
      await submitCommunityReportApi(user, {
        targetType: reportTarget.targetType,
        targetId: reportTarget.targetId,
        reason: reportReason,
        details: reportDetails.trim(),
      });
      setReportTarget(null);
      setReportDetails('');
      onNotify('Report submitted to APEXNOVA moderation queue.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to submit report.');
    }
  };

  const handleAdminAction = async (
    targetType: 'plugin' | 'assistant' | 'report',
    targetId: string,
    action: 'approve' | 'reject' | 'suspend' | 'restore' | 'resolve_report' | 'dismiss_report'
  ) => {
    if (!user || !isOwnerAdmin) return;
    setBusyId(targetId);
    try {
      const res = await applyAdminModerationApi(user, {
        targetType,
        targetId,
        action,
        note: adminNote.trim() || undefined,
      });
      setAdminNote('');
      await Promise.all([onRefreshCatalog(), loadAdminOverview()]);
      onNotify(res.summary);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Moderation action failed.');
    } finally {
      setBusyId(null);
    }
  };

  const copyShareUrl = async (assistant: CustomAssistant) => {
    const shareUrl = `${window.location.origin}/?assistant=${encodeURIComponent(assistant.shareSlug)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      onNotify('Assistant share link copied to clipboard.');
    } catch {
      onNotify(`Share link: ${shareUrl}`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-6xl h-[100dvh] sm:h-[90dvh] flex flex-col sm:rounded-2xl border border-slate-200 dark:border-[#1D2A4A] bg-white dark:bg-[#090F1E] text-slate-900 dark:text-[#F1F5FD] shadow-2xl overflow-hidden">
        {/* Top Bar */}
        <header className="px-4 sm:px-5 py-3 sm:py-4 border-b border-slate-200 dark:border-[#1A2644] flex items-center justify-between gap-2 sm:gap-3 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-xl border border-[#2E7BFF]/35 bg-[#2E7BFF]/10 flex items-center justify-center shrink-0">
              <Puzzle className="w-4.5 h-4.5 text-[#2E7BFF]" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm sm:text-base font-bold tracking-tight truncate">
                APEXNOVA Hub
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-[#8E9FBE] truncate">
                Plugins &amp; Custom Assistants · Owner-reviewed directory
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void onRefreshCatalog()}
              className="min-w-[40px] min-h-[40px] px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] text-xs font-medium text-slate-600 dark:text-[#A5B4CF] hover:border-[#2E7BFF] inline-flex items-center justify-center gap-1.5 shrink-0"
              title="Refresh catalog"
              aria-label="Refresh catalog"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-[#1E2B4A] text-slate-500 hover:text-slate-950 dark:hover:text-white shrink-0"
              aria-label="Close APEXNOVA Hub"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>
        </header>

        {/* Primary Tab Bar */}
        <nav className="px-5 pt-2.5 border-b border-slate-200 dark:border-[#1A2644] flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0">
          {(
            [
              { id: 'plugins', label: 'Plugin Hub', count: catalog?.plugins.length ?? 0, icon: Puzzle },
              { id: 'assistants', label: 'Custom Assistants', count: filteredAssistants.length, icon: Bot },
              { id: 'studio', label: 'Creator Studio', count: null, icon: Wrench },
              { id: 'docs', label: 'Developer Docs', count: null, icon: BookOpen },
              ...(isOwnerAdmin
                ? [{ id: 'admin' as const, label: 'Admin Console', count: adminOverview ? adminOverview.pendingPlugins.length + adminOverview.pendingAssistants.length : null, icon: Shield }]
                : []),
            ] as Array<{ id: HubTab; label: string; count: number | null; icon: React.ComponentType<{ className?: string }> }>
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-2 whitespace-nowrap ${
                  active
                    ? 'border-[#2E7BFF] text-[#1D64E8] dark:text-[#8BB8FF]'
                    : 'border-transparent text-slate-500 dark:text-[#8E9FBE] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                {item.count !== null && (
                  <span className="text-[11px] opacity-75 tabular-nums">{item.count}</span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Main Workspace Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Search + Category Filter (for Plugins & Assistants) */}
          {(tab === 'plugins' || tab === 'assistants') && (
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    tab === 'plugins'
                      ? 'Search sandboxed plugins by name, tool, or creator...'
                      : 'Search custom assistants by name, topic, or creator...'
                  }
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs focus:outline-none focus:border-[#2E7BFF]"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategory(c.id)}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                      category === c.id
                        ? 'bg-slate-900 dark:bg-[#1D2D52] text-white'
                        : 'border border-slate-200 dark:border-[#1C2847] text-slate-600 dark:text-[#94A3C2] hover:border-[#2E7BFF]'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* TAB 1: PLUGIN HUB */}
          {tab === 'plugins' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className={selectedPlugin ? 'lg:col-span-7 space-y-3' : 'lg:col-span-12 grid grid-cols-1 md:grid-cols-2 gap-3'}>
                {filteredPlugins.length === 0 ? (
                  <div className="col-span-full py-12 text-center border border-dashed border-slate-200 dark:border-[#1E2B4A] rounded-2xl">
                    <Puzzle className="w-7 h-7 mx-auto text-slate-400 mb-2" />
                    <p className="text-sm font-medium">No matching approved plugins found.</p>
                    <p className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-1">
                      Try clearing your search or create a new plugin in Creator Studio.
                    </p>
                  </div>
                ) : (
                  filteredPlugins.map((plugin) => {
                    const install = installedMap.get(plugin.id);
                    const hasUpdate = install && install.installedVersion !== plugin.version;
                    const isSelected = selectedPlugin?.id === plugin.id;
                    return (
                      <article
                        key={plugin.id}
                        className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                          isSelected
                            ? 'border-[#2E7BFF] bg-[#2E7BFF]/5 dark:bg-[#0E1933]'
                            : 'border-slate-200 dark:border-[#1B2745] bg-slate-50/50 dark:bg-[#0D1529]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="text-sm font-bold text-slate-950 dark:text-white truncate">
                                {plugin.name}
                              </h3>
                              <span className="text-[11px] font-semibold text-[#1D64E8] dark:text-[#7EB0FF]">
                                {plugin.isOfficial ? 'Official APEXNOVA' : 'Community Plugin'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE] mt-0.5 tabular-nums">
                              v{plugin.version} · {plugin.category} · by {plugin.creatorName} ·{' '}
                              {plugin.installCount} installs ·{' '}
                              {plugin.reviewCount > 0 ? `${plugin.averageRating}★ (${plugin.reviewCount})` : 'No ratings yet'}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPlugin(plugin);
                              setRunnerInput('');
                              setRunnerResult(null);
                            }}
                            className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-[#243459] text-xs font-semibold hover:border-[#2E7BFF] inline-flex items-center gap-1.5 shrink-0"
                          >
                            <Play className="w-3.5 h-3.5 text-[#2E7BFF]" />
                            <span>Inspect &amp; Run</span>
                          </button>
                        </div>

                        <p className="text-xs text-slate-600 dark:text-[#B9C6DF] leading-relaxed">
                          {plugin.description}
                        </p>

                        {/* Honest Security, Data Access, External Service & Pricing Notices */}
                        <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE] space-y-1 border-t border-slate-200/80 dark:border-[#1A2644] pt-2.5">
                          <div>
                            <span className="font-semibold text-slate-700 dark:text-[#C5D2E8]">Permissions:</span>{' '}
                            {plugin.permissions.join(' · ')}
                          </div>
                          <div>
                            <span className="font-semibold text-slate-700 dark:text-[#C5D2E8]">Data access:</span>{' '}
                            {plugin.dataAccessNotice}
                          </div>
                          {plugin.externalServiceNotice && (
                            <div className="text-amber-700 dark:text-amber-300">
                              <span className="font-semibold">External service:</span> {plugin.externalServiceNotice}
                            </div>
                          )}
                          {plugin.isPaid && plugin.pricingNotice && (
                            <div className="text-violet-700 dark:text-violet-300">
                              <span className="font-semibold">Paid feature notice:</span> {plugin.pricingNotice}
                            </div>
                          )}
                        </div>

                        {/* Action Bar */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            {!install ? (
                              <button
                                type="button"
                                disabled={busyId === plugin.id}
                                onClick={() => void handleInstallPlugin(plugin)}
                                className="min-h-[38px] px-3.5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                              >
                                {busyId === plugin.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Download className="w-3.5 h-3.5" />
                                )}
                                <span>Install</span>
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={busyId === plugin.id}
                                  onClick={() => void handleTogglePlugin(plugin.id, !install.enabled)}
                                  className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${
                                    install.enabled
                                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                      : 'border-slate-300 dark:border-[#243459] text-slate-500'
                                  }`}
                                >
                                  <Power className="w-3.5 h-3.5" />
                                  <span>{install.enabled ? 'Enabled' : 'Disabled'}</span>
                                </button>
                                {hasUpdate && (
                                  <button
                                    type="button"
                                    disabled={busyId === plugin.id}
                                    onClick={() => void handleUpdatePluginVersion(plugin.id)}
                                    className="min-h-[38px] px-3 rounded-xl bg-[#2E7BFF] text-white text-xs font-semibold"
                                  >
                                    Update to v{plugin.version}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={busyId === plugin.id}
                                  onClick={() => void handleUninstallPlugin(plugin)}
                                  className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-[#243459] text-xs font-medium text-slate-600 dark:text-[#A5B4CF] hover:text-red-500 hover:border-red-500/40"
                                >
                                  Uninstall
                                </button>
                              </>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setReportTarget({ targetType: 'plugin', targetId: plugin.id, name: plugin.name })
                            }
                            className="text-[11px] text-slate-400 hover:text-amber-500 inline-flex items-center gap-1"
                          >
                            <Flag className="w-3 h-3" />
                            <span>Report</span>
                          </button>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>

              {/* Right Column: Sandboxed Plugin Runner, Vault, Version History & Reviews */}
              {selectedPlugin && (
                <aside className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1224] p-4 space-y-4 h-fit sticky top-0">
                  <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-[#1A2644] pb-3">
                    <div>
                      <h3 className="text-sm font-bold">{selectedPlugin.name}</h3>
                      <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                        v{selectedPlugin.version} · Sandbox runtime: {selectedPlugin.runtime.type} ·{' '}
                        Workflows: {selectedPlugin.supportedWorkflows.join(', ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedPlugin(null)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      aria-label="Close inspector"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="text-xs text-slate-600 dark:text-[#B9C6DF] leading-relaxed">
                    {selectedPlugin.documentation}
                  </div>

                  {/* Encrypted Per-User API Credential Vault (only for plugins supporting keys) */}
                  {(selectedPlugin.requiresUserApiKey || selectedPlugin.runtime.type === 'json_webhook') && (
                    <div className="rounded-xl border border-slate-200 dark:border-[#1D2B4C] bg-slate-50 dark:bg-[#0E162B] p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold inline-flex items-center gap-1.5">
                          <KeyRound className="w-3.5 h-3.5 text-[#2E7BFF]" />
                          Encrypted Credential Vault (AES-256-GCM)
                        </span>
                        {installedMap.get(selectedPlugin.id)?.hasStoredCredential && (
                          <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                            Stored ({installedMap.get(selectedPlugin.id)?.credentialMaskedPreview})
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                        Optional token or API key isolated strictly to your account. Never exposed to other users or returned in responses.
                      </p>
                      <div className="flex gap-2">
                        <input
                          type="password"
                          value={credentialDraft}
                          onChange={(e) => setCredentialDraft(e.target.value)}
                          placeholder="Paste your personal API token..."
                          className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-slate-200 dark:border-[#243459] bg-white dark:bg-[#090F1E] text-xs focus:outline-none focus:border-[#2E7BFF]"
                        />
                        <button
                          type="button"
                          disabled={savingCred || !credentialDraft.trim()}
                          onClick={() => void handleSaveCredential(selectedPlugin.id)}
                          className="min-h-[36px] px-3 rounded-lg bg-[#2E7BFF] text-white text-xs font-semibold disabled:opacity-50"
                        >
                          Save
                        </button>
                        {installedMap.get(selectedPlugin.id)?.hasStoredCredential && (
                          <button
                            type="button"
                            disabled={savingCred}
                            onClick={() => void handleDeleteCredential(selectedPlugin.id)}
                            className="min-h-[36px] px-2.5 rounded-lg border border-red-500/40 text-red-500 text-xs"
                            title="Delete saved credential"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Live Sandboxed Tool Runner */}
                  <div className="space-y-2">
                    <label className="text-xs font-semibold block">Run Sandboxed Tool</label>
                    <textarea
                      rows={3}
                      value={runnerInput}
                      onChange={(e) => setRunnerInput(e.target.value)}
                      placeholder={
                        selectedPlugin.runtime.inputPlaceholder || 'Enter input to run this plugin...'
                      }
                      className="w-full p-3 rounded-xl border border-slate-200 dark:border-[#243459] bg-slate-50 dark:bg-[#0D1529] text-xs font-mono focus:outline-none focus:border-[#2E7BFF]"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={runningPlugin || !runnerInput.trim()}
                        onClick={() => void handleRunPlugin()}
                        className="min-h-[40px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        {runningPlugin ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                        <span>Run Tool</span>
                      </button>
                      {runnerResult?.ok && (
                        <button
                          type="button"
                          onClick={() => {
                            onSendToolOutputToChat(
                              selectedPlugin,
                              runnerInput.trim(),
                              runnerResult.outputText
                            );
                            onClose();
                          }}
                          className="min-h-[40px] px-3.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Send Output to Chat</span>
                        </button>
                      )}
                    </div>

                    {runnerResult && (
                      <div
                        className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                          runnerResult.ok
                            ? 'border-emerald-500/35 bg-emerald-500/5'
                            : 'border-red-500/35 bg-red-500/5'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px] font-semibold">
                          <span>
                            {runnerResult.ok ? 'Sandbox Output' : 'Execution Blocked / Failed'}
                          </span>
                          <span className="tabular-nums opacity-75">
                            {runnerResult.durationMs}ms · {runnerResult.permissionsUsed.join(', ') || 'none'}
                          </span>
                        </div>
                        <pre className="whitespace-pre-wrap break-words font-mono text-[11px] max-h-56 overflow-y-auto">
                          {runnerResult.ok ? runnerResult.outputText : runnerResult.error}
                        </pre>
                      </div>
                    )}
                  </div>

                  {/* Version History */}
                  <div className="border-t border-slate-200 dark:border-[#1A2644] pt-3 space-y-1.5">
                    <div className="text-xs font-semibold">Update History</div>
                    {selectedPlugin.versionHistory.slice(0, 4).map((v) => (
                      <div key={v.version} className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                        <span className="font-semibold text-slate-800 dark:text-[#DCE5F5]">
                          v{v.version}
                        </span>{' '}
                        · {v.notes}
                      </div>
                    ))}
                  </div>

                  {/* Reviews */}
                  <div className="border-t border-slate-200 dark:border-[#1A2644] pt-3 space-y-2">
                    <div className="text-xs font-semibold">
                      Reviews ({selectedPlugin.reviewCount})
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={reviewRating}
                        onChange={(e) => setReviewRating(Number(e.target.value))}
                        className="h-9 px-2 rounded-lg border border-slate-200 dark:border-[#243459] bg-slate-50 dark:bg-[#0D1529] text-xs"
                      >
                        {[5, 4, 3, 2, 1].map((n) => (
                          <option key={n} value={n}>
                            {n} ★
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        placeholder="Write a concise review..."
                        className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-slate-200 dark:border-[#243459] bg-slate-50 dark:bg-[#0D1529] text-xs"
                      />
                      <button
                        type="button"
                        disabled={submittingReview || !reviewComment.trim()}
                        onClick={() => void handleReviewSubmit('plugin', selectedPlugin.id)}
                        className="min-h-[36px] px-3 rounded-lg bg-slate-900 dark:bg-[#1D2D52] text-white text-xs font-semibold disabled:opacity-50"
                      >
                        Post
                      </button>
                    </div>
                    <div className="space-y-1.5 max-h-36 overflow-y-auto">
                      {selectedPlugin.reviews.slice(0, 5).map((r) => (
                        <div
                          key={r.id}
                          className="rounded-lg border border-slate-200/70 dark:border-[#1A2644] px-2.5 py-1.5 text-[11px]"
                        >
                          <div className="font-semibold">
                            {r.userName} · {r.rating}★
                          </div>
                          <p className="text-slate-600 dark:text-[#9EB0CE]">{r.comment}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </aside>
              )}
            </div>
          )}

          {/* TAB 2: CUSTOM ASSISTANTS (GPTs) */}
          {tab === 'assistants' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className={selectedAssistant ? 'lg:col-span-7 space-y-3' : 'lg:col-span-12 grid grid-cols-1 md:grid-cols-2 gap-3'}>
                {filteredAssistants.length === 0 ? (
                  <div className="col-span-full py-12 text-center border border-dashed border-slate-200 dark:border-[#1E2B4A] rounded-2xl">
                    <Bot className="w-7 h-7 mx-auto text-slate-400 mb-2" />
                    <p className="text-sm font-medium">No matching assistants found.</p>
                    <p className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-1">
                      Build your own custom AI assistant in Creator Studio.
                    </p>
                  </div>
                ) : (
                  filteredAssistants.map((assistant) => {
                    const isActive = activeAssistantId === assistant.id;
                    const isSaved = savedAssistantSet.has(assistant.id);
                    return (
                      <article
                        key={assistant.id}
                        className={`rounded-2xl border p-4 space-y-3 ${
                          isActive
                            ? 'border-[#2E7BFF] bg-[#2E7BFF]/5 dark:bg-[#0E1933]'
                            : 'border-slate-200 dark:border-[#1B2745] bg-slate-50/50 dark:bg-[#0D1529]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="text-sm font-bold text-slate-950 dark:text-white truncate">
                                {assistant.name}
                              </h3>
                              <span
                                className={`text-[11px] font-semibold ${
                                  assistant.isOfficial
                                    ? 'text-[#1D64E8] dark:text-[#7EB0FF]'
                                    : 'text-amber-600 dark:text-amber-400'
                                }`}
                              >
                                {assistant.isOfficial ? 'Official APEXNOVA' : 'Community Assistant'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE] mt-0.5 tabular-nums">
                              v{assistant.version} · {assistant.category} · {assistant.responseStyle} style · by{' '}
                              {assistant.creatorName} · {assistant.visibility}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setSelectedAssistant(assistant)}
                            className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-[#243459] text-xs font-medium hover:border-[#2E7BFF] shrink-0"
                          >
                            Preview
                          </button>
                        </div>

                        <p className="text-xs text-slate-600 dark:text-[#B9C6DF] leading-relaxed">
                          {assistant.description}
                        </p>

                        <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE] border-t border-slate-200/80 dark:border-[#1A2644] pt-2">
                          {assistant.capabilitiesNotice}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            {assistant.status === 'approved' || isOwnerAdmin ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onActivateAssistant(isActive ? null : assistant);
                                  if (!isActive) onClose();
                                }}
                                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
                                  isActive
                                    ? 'border border-[#2E7BFF] text-[#2E7BFF]'
                                    : 'bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white'
                                }`}
                              >
                                <Bot className="w-3.5 h-3.5" />
                                <span>
                                  {isActive
                                    ? 'Deactivate'
                                    : assistant.status !== 'approved'
                                      ? 'Owner Preview'
                                      : 'Use in Chat'}
                                </span>
                              </button>
                            ) : (
                              <span className="min-h-[38px] px-3 rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap">
                                <Clock className="w-3.5 h-3.5" />
                                <span>
                                  {assistant.status === 'pending_review'
                                    ? 'Pending Owner Approval'
                                    : assistant.status === 'rejected'
                                      ? 'Not Approved'
                                      : 'Suspended'}
                                </span>
                              </span>
                            )}

                            {assistant.status === 'approved' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!user) {
                                    onRequestSignIn();
                                    return;
                                  }
                                  try {
                                    const res = await toggleSaveAssistantApi(user, assistant.id);
                                    await onRefreshCatalog();
                                    onNotify(res.saved ? 'Saved assistant.' : 'Removed from saved.');
                                  } catch (err) {
                                    onNotify(err instanceof Error ? err.message : 'Unable to save.');
                                  }
                                }}
                                className={`min-h-[40px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap ${
                                  isSaved
                                    ? 'border-[#2E7BFF] text-[#2E7BFF]'
                                    : 'border-slate-200 dark:border-[#243459] text-slate-600 dark:text-[#A5B4CF]'
                                }`}
                              >
                                <Bookmark className="w-3.5 h-3.5" />
                                <span>{isSaved ? 'Saved' : 'Save'}</span>
                              </button>
                            )}

                            {assistant.status === 'approved' && assistant.visibility !== 'private' && (
                              <button
                                type="button"
                                onClick={() => void copyShareUrl(assistant)}
                                className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-[#243459] text-xs font-medium text-slate-600 dark:text-[#A5B4CF] hover:border-[#2E7BFF] inline-flex items-center gap-1.5 whitespace-nowrap"
                              >
                                <Copy className="w-3.5 h-3.5" />
                                <span>Share Link</span>
                              </button>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setReportTarget({
                                targetType: 'assistant',
                                targetId: assistant.id,
                                name: assistant.name,
                              })
                            }
                            className="text-[11px] text-slate-400 hover:text-amber-500 inline-flex items-center gap-1"
                          >
                            <Flag className="w-3 h-3" />
                            <span>Report</span>
                          </button>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>

              {selectedAssistant && (
                <aside className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1224] p-4 space-y-4 h-fit sticky top-0">
                  <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-[#1A2644] pb-3">
                    <div>
                      <h3 className="text-sm font-bold">{selectedAssistant.name}</h3>
                      <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                        {selectedAssistant.isOfficial ? 'Official APEXNOVA' : `User-created by ${selectedAssistant.creatorName}`} · v{selectedAssistant.version}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedAssistant(null)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-semibold">System Instructions</div>
                    <pre className="whitespace-pre-wrap rounded-xl border border-slate-200 dark:border-[#1C2847] bg-slate-50 dark:bg-[#0D1529] p-3 text-xs font-sans text-slate-700 dark:text-[#CBD7ED] max-h-48 overflow-y-auto">
                      {selectedAssistant.instructions}
                    </pre>
                  </div>

                  {selectedAssistant.knowledgeFiles.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold">
                        Attached Knowledge Files ({selectedAssistant.knowledgeFiles.length})
                      </div>
                      {selectedAssistant.knowledgeFiles.map((kf) => (
                        <div
                          key={kf.id}
                          className="rounded-lg border border-slate-200 dark:border-[#1C2847] px-2.5 py-1.5 text-xs flex items-center justify-between"
                        >
                          <span className="truncate font-medium">{kf.name}</span>
                          <span className="text-[11px] text-slate-400 tabular-nums">
                            {Math.max(1, Math.round(kf.size / 1024))} KB
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {selectedAssistant.enabledPluginIds.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-xs font-semibold">Approved Plugins Enabled</div>
                      <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                        {selectedAssistant.enabledPluginIds
                          .map((pid) => catalog?.plugins.find((p) => p.id === pid)?.name || pid)
                          .join(' · ')}
                      </p>
                    </div>
                  )}

                  <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                    <span className="font-semibold">Update notes:</span> {selectedAssistant.updateNotes}
                  </div>

                  <div className="border-t border-slate-200 dark:border-[#1A2644] pt-3 space-y-2">
                    <div className="text-xs font-semibold">Rate &amp; Review</div>
                    <div className="flex items-center gap-2">
                      <select
                        value={reviewRating}
                        onChange={(e) => setReviewRating(Number(e.target.value))}
                        className="h-9 px-2 rounded-lg border border-slate-200 dark:border-[#243459] bg-slate-50 dark:bg-[#0D1529] text-xs"
                      >
                        {[5, 4, 3, 2, 1].map((n) => (
                          <option key={n} value={n}>
                            {n} ★
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        placeholder="Share feedback..."
                        className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-slate-200 dark:border-[#243459] bg-slate-50 dark:bg-[#0D1529] text-xs"
                      />
                      <button
                        type="button"
                        disabled={submittingReview || !reviewComment.trim()}
                        onClick={() => void handleReviewSubmit('assistant', selectedAssistant.id)}
                        className="min-h-[36px] px-3 rounded-lg bg-slate-900 dark:bg-[#1D2D52] text-white text-xs font-semibold"
                      >
                        Post
                      </button>
                    </div>
                  </div>
                </aside>
              )}
            </div>
          )}

          {/* TAB 3: CREATOR STUDIO */}
          {tab === 'studio' && (
            <div className="space-y-4">
              {!user && (
                <div className="rounded-2xl border border-amber-500/35 bg-amber-500/8 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold">Sign in to publish plugins or custom assistants</div>
                    <p className="text-xs text-slate-600 dark:text-[#A5B4CF]">
                      Creator ownership, encrypted credentials, and submission moderation require a verified APEXNOVA account.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onRequestSignIn}
                    className="min-h-[40px] px-4 rounded-xl bg-[#2E7BFF] text-white text-xs font-semibold"
                  >
                    Sign In
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2 border-b border-slate-200 dark:border-[#1A2644] pb-3">
                {(
                  [
                    { id: 'plugin', label: 'Create Plugin (v1.0 API)' },
                    { id: 'assistant', label: 'Create Custom Assistant' },
                    {
                      id: 'mine',
                      label: `My Creations (${(catalog?.myPlugins.length ?? 0) + (catalog?.myAssistants.length ?? 0)})`,
                    },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStudioMode(s.id)}
                    className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold transition-colors ${
                      studioMode === s.id
                        ? 'bg-[#2E7BFF] text-white'
                        : 'border border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#A5B4CF]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {studioMode === 'plugin' && (
                <form onSubmit={handleSubmitPlugin} className="space-y-4 max-w-3xl">
                  <div className="rounded-xl border border-slate-200 dark:border-[#1C2847] bg-slate-50 dark:bg-[#0D1529] p-3.5 text-xs text-slate-600 dark:text-[#A5B4CF]">
                    All community plugins run inside the restricted <strong>apexnova.plugin/v1</strong> sandbox (zero arbitrary code execution) and require <strong>Admin approval</strong> before appearing in the public Plugin Hub.
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      required
                      value={pName}
                      onChange={(e) => setPName(e.target.value)}
                      placeholder="Plugin name (e.g., SQL Schema Reviewer)"
                      className="sm:col-span-2 h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs"
                    />
                    <input
                      type="text"
                      required
                      value={pVersion}
                      onChange={(e) => setPVersion(e.target.value)}
                      placeholder="1.0.0"
                      className="h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs font-mono"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <select
                      value={pCategory}
                      onChange={(e) => setPCategory(e.target.value as PluginCategory)}
                      className="h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs"
                    >
                      {CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                        <option key={c.id} value={c.id}>
                          Category: {c.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={pRuntimeType}
                      onChange={(e) => setPRuntimeType(e.target.value as PluginRuntimeType)}
                      className="h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs"
                    >
                      <option value="prompt_tool">Runtime: Sandboxed AI Prompt Tool</option>
                      <option value="template_transform">Runtime: Deterministic Transform / Math</option>
                      <option value="json_webhook">Runtime: SSRF-Guarded HTTPS JSON Webhook</option>
                    </select>
                  </div>

                  <input
                    type="text"
                    required
                    value={pDesc}
                    onChange={(e) => setPDesc(e.target.value)}
                    placeholder="Short description of what this plugin does (at least 15 chars)"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs"
                  />

                  <textarea
                    rows={2}
                    required
                    value={pDocs}
                    onChange={(e) => setPDocs(e.target.value)}
                    placeholder="Setup instructions & usage documentation (at least 20 chars)"
                    className="w-full p-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs"
                  />

                  {pRuntimeType === 'prompt_tool' && (
                    <div className="space-y-1">
                      <label className="text-xs font-semibold">
                        Prompt Template (must include {'{{input}}'})
                      </label>
                      <textarea
                        rows={4}
                        value={pPromptTemplate}
                        onChange={(e) => setPPromptTemplate(e.target.value)}
                        className="w-full p-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs font-mono"
                      />
                    </div>
                  )}

                  {pRuntimeType === 'template_transform' && (
                    <select
                      value={pTransformOp}
                      onChange={(e) =>
                        setPTransformOp(
                          e.target.value as
                            | 'math_eval'
                            | 'unit_convert'
                            | 'json_format'
                            | 'csv_to_markdown'
                            | 'word_stats'
                        )
                      }
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs"
                    >
                      <option value="word_stats">Deterministic Word / Character / Reading Time Stats</option>
                      <option value="json_format">Deterministic JSON Formatter &amp; Validator</option>
                      <option value="csv_to_markdown">Deterministic CSV to Markdown Table Converter</option>
                      <option value="math_eval">Safe Math Expression Evaluator</option>
                      <option value="unit_convert">Unit Converter</option>
                    </select>
                  )}

                  {pRuntimeType === 'json_webhook' && (
                    <div className="space-y-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] p-3.5">
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <select
                          value={pWebhookMethod}
                          onChange={(e) => setPWebhookMethod(e.target.value as 'GET' | 'POST')}
                          className="h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs"
                        >
                          <option value="GET">GET</option>
                          <option value="POST">POST</option>
                        </select>
                        <input
                          type="url"
                          value={pWebhookUrl}
                          onChange={(e) => setPWebhookUrl(e.target.value)}
                          placeholder="https://api.example.com/v1/lookup?q={{input}}"
                          className="sm:col-span-3 h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs font-mono"
                        />
                      </div>
                      <input
                        type="text"
                        value={pAllowedHosts}
                        onChange={(e) => setPAllowedHosts(e.target.value)}
                        placeholder="Allowed public HTTPS host(s), comma-separated (e.g., api.example.com)"
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs font-mono"
                      />
                      <label className="flex items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          checked={pRequiresKey}
                          onChange={(e) => setPRequiresKey(e.target.checked)}
                        />
                        <span>Requires user-supplied API key (stored in per-user AES-256-GCM vault)</span>
                      </label>
                      {pRequiresKey && (
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={pAuthHeaderName}
                            onChange={(e) => setPAuthHeaderName(e.target.value)}
                            placeholder="Header name (Authorization)"
                            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs"
                          />
                          <input
                            type="text"
                            value={pAuthHeaderPrefix}
                            onChange={(e) => setPAuthHeaderPrefix(e.target.value)}
                            placeholder="Prefix (Bearer )"
                            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {/* Required Transparency & Data Access Notices */}
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      required
                      value={pDataNotice}
                      onChange={(e) => setPDataNotice(e.target.value)}
                      placeholder="Data access notice (required): what user data does this plugin receive?"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs"
                    />
                    <input
                      type="text"
                      value={pExternalNotice}
                      onChange={(e) => setPExternalNotice(e.target.value)}
                      placeholder="External service notice (required for webhooks): e.g., Calls api.example.com"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs"
                    />
                    <label className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={pIsPaid}
                        onChange={(e) => setPIsPaid(e.target.checked)}
                      />
                      <span>This plugin includes paid features or requires a paid external plan</span>
                    </label>
                    {pIsPaid && (
                      <input
                        type="text"
                        required
                        value={pPricingNotice}
                        onChange={(e) => setPPricingNotice(e.target.value)}
                        placeholder="Clear pricing disclosure (required when marked paid)"
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs"
                      />
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={pInputPlaceholder}
                        onChange={(e) => setPInputPlaceholder(e.target.value)}
                        placeholder="Input box placeholder (optional)"
                        className="h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs"
                      />
                      <input
                        type="text"
                        value={pReleaseNotes}
                        onChange={(e) => setPReleaseNotes(e.target.value)}
                        placeholder="Version release notes"
                        className="h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs"
                      />
                    </div>
                  </div>

                  {validationResult && (
                    <div
                      className={`rounded-xl border p-3 text-xs space-y-1 ${
                        validationResult.valid
                          ? 'border-emerald-500/35 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300'
                          : 'border-red-500/35 bg-red-500/5 text-red-600 dark:text-red-300'
                      }`}
                    >
                      <div className="font-semibold">
                        {validationResult.valid
                          ? 'Manifest Validated Successfully'
                          : 'Manifest Validation Errors'}
                      </div>
                      {validationResult.errors.map((err, i) => (
                        <div key={i}>· {err}</div>
                      ))}
                      {validationResult.warnings.map((w, i) => (
                        <div key={i} className="text-amber-600 dark:text-amber-300">
                          Warning: {w}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleValidateManifest()}
                      className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-[#243459] text-xs font-semibold hover:border-[#2E7BFF]"
                    >
                      Validate Manifest
                    </button>
                    <button
                      type="submit"
                      disabled={submittingPlugin}
                      className="min-h-[42px] px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      {submittingPlugin ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                      <span>Submit Plugin for Review</span>
                    </button>
                  </div>
                </form>
              )}

              {studioMode === 'assistant' && (
                <form onSubmit={handleCreateAssistant} className="space-y-4 max-w-3xl">
                  <div className="rounded-xl border border-amber-500/35 bg-amber-500/8 dark:bg-amber-500/10 p-3.5 text-xs text-slate-700 dark:text-[#DCE6F8]">
                    <strong>Owner Approval Required:</strong> Every new or edited Custom Assistant (Private, Link-Shared, or Public) is sent to the APEXNOVA Owner for approval before it can be activated or shared.
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      required
                      value={aName}
                      onChange={(e) => setAName(e.target.value)}
                      placeholder="Assistant name (e.g., Physics Exam Tutor)"
                      className="sm:col-span-2 h-11 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs sm:text-sm"
                    />
                    <input
                      type="text"
                      value={aVersion}
                      onChange={(e) => setAVersion(e.target.value)}
                      placeholder="1.0.0"
                      className="h-11 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs sm:text-sm font-mono"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <select
                      value={aCategory}
                      onChange={(e) => setACategory(e.target.value as PluginCategory)}
                      className="h-11 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs sm:text-sm"
                    >
                      {CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                        <option key={c.id} value={c.id}>
                          Category: {c.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={aStyle}
                      onChange={(e) => setAStyle(e.target.value as AssistantResponseStyle)}
                      className="h-11 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs sm:text-sm"
                    >
                      <option value="balanced">Style: Balanced</option>
                      <option value="concise">Style: Concise</option>
                      <option value="detailed">Style: Detailed</option>
                      <option value="step-by-step">Style: Step-by-Step</option>
                      <option value="technical">Style: Technical</option>
                      <option value="creative">Style: Creative</option>
                      <option value="socratic">Style: Socratic Tutor</option>
                    </select>
                    <select
                      value={aVisibility}
                      onChange={(e) => setAVisibility(e.target.value as AssistantVisibility)}
                      className="h-11 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs sm:text-sm"
                    >
                      <option value="private">Visibility: Private (After approval)</option>
                      <option value="unlisted">Visibility: Shared by link (After approval)</option>
                      <option value="public">Visibility: Public directory (After approval)</option>
                    </select>
                  </div>

                  <input
                    type="text"
                    required
                    value={aDesc}
                    onChange={(e) => setADesc(e.target.value)}
                    placeholder="Short description of this assistant's specialty"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs"
                  />

                  <textarea
                    rows={4}
                    required
                    value={aInstructions}
                    onChange={(e) => setAInstructions(e.target.value)}
                    placeholder="Custom instructions, behavior rules, tone, and output format..."
                    className="w-full p-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs"
                  />

                  {/* Optional Knowledge Files */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">
                        Optional Knowledge Files (.txt, .md, .json, .csv · max 5 files)
                      </span>
                      <label className="min-h-[34px] px-3 rounded-lg border border-slate-200 dark:border-[#243459] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:border-[#2E7BFF]">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Attach File</span>
                        <input
                          type="file"
                          accept=".txt,.md,.json,.csv"
                          onChange={(e) => void handleKnowledgeFileUpload(e)}
                          className="hidden"
                        />
                      </label>
                    </div>
                    {aKnowledgeFiles.length > 0 && (
                      <div className="space-y-1">
                        {aKnowledgeFiles.map((kf) => (
                          <div
                            key={kf.id}
                            className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-[#1E2B4A] px-3 py-1.5 text-xs"
                          >
                            <span className="truncate">{kf.name}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setAKnowledgeFiles((prev) => prev.filter((f) => f.id !== kf.id))
                              }
                              className="text-slate-400 hover:text-red-500"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Attach Approved Plugins */}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold">Approved Plugins (Optional)</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {(catalog?.plugins ?? []).map((p) => {
                        const checked = aPluginIds.includes(p.id);
                        return (
                          <label
                            key={p.id}
                            className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-[#1E2B4A] px-3 py-2 text-xs cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setAPluginIds((prev) =>
                                  checked ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                                )
                              }
                            />
                            <span className="truncate">{p.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={aStarterPrompt}
                      onChange={(e) => setAStarterPrompt(e.target.value)}
                      placeholder="Example starter prompt (optional)"
                      className="h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs"
                    />
                    <input
                      type="text"
                      value={aUpdateNotes}
                      onChange={(e) => setAUpdateNotes(e.target.value)}
                      placeholder="Version update notes"
                      className="h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submittingAssistant}
                    className="min-h-[44px] px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    {submittingAssistant ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Bot className="w-3.5 h-3.5" />
                    )}
                    <span>{isOwnerAdmin ? 'Create Custom Assistant' : 'Submit Assistant for Owner Approval'}</span>
                  </button>
                </form>
              )}

              {studioMode === 'mine' && (
                <div className="space-y-5">
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-slate-500 dark:text-[#8E9FBE]">
                      My Submitted Plugins ({catalog?.myPlugins.length ?? 0})
                    </h3>
                    {(catalog?.myPlugins.length ?? 0) === 0 ? (
                      <p className="text-xs text-slate-500">You have not submitted any plugins yet.</p>
                    ) : (
                      catalog?.myPlugins.map((p) => (
                        <div
                          key={p.id}
                          className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] p-3.5 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div>
                            <div className="text-xs font-bold">
                              {p.name} · v{p.version} ·{' '}
                              <span className="uppercase text-[11px] text-[#2E7BFF]">{p.status}</span>
                            </div>
                            {p.moderationNote && (
                              <p className="text-[11px] text-amber-600 dark:text-amber-300 mt-0.5">
                                Review note: {p.moderationNote}
                              </p>
                            )}
                          </div>
                          {!p.isOfficial && user && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await deleteOwnedPluginApi(user, p.id);
                                  await onRefreshCatalog();
                                  onNotify('Plugin deleted.');
                                } catch (err) {
                                  onNotify(err instanceof Error ? err.message : 'Delete failed.');
                                }
                              }}
                              className="min-h-[34px] px-3 rounded-lg border border-red-500/40 text-red-500 text-xs font-medium"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-slate-500 dark:text-[#8E9FBE]">
                      My Custom Assistants ({catalog?.myAssistants.length ?? 0})
                    </h3>
                    {(catalog?.myAssistants.length ?? 0) === 0 ? (
                      <p className="text-xs text-slate-500">You have not created any custom assistants yet.</p>
                    ) : (
                      catalog?.myAssistants.map((a) => (
                        <div
                          key={a.id}
                          className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] p-3.5 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div>
                            <div className="text-xs font-bold">
                              {a.name} · v{a.version} · {a.visibility} ·{' '}
                              <span className="uppercase text-[11px] text-[#2E7BFF]">{a.status}</span>
                            </div>
                            {a.moderationNote && (
                              <p className="text-[11px] text-amber-600 dark:text-amber-300 mt-0.5">
                                Review note: {a.moderationNote}
                              </p>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {a.status === 'approved' || isOwnerAdmin ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onActivateAssistant(a);
                                  onClose();
                                }}
                                className="min-h-[38px] px-3 rounded-lg bg-[#2E7BFF] text-white text-xs font-semibold whitespace-nowrap"
                              >
                                {a.status === 'approved' ? 'Use in Chat' : 'Owner Preview'}
                              </button>
                            ) : (
                              <span className="min-h-[36px] px-3 rounded-lg border border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap">
                                <Clock className="w-3 h-3" />
                                <span>
                                  {a.status === 'pending_review' ? 'Waiting for Owner Approval' : a.status}
                                </span>
                              </span>
                            )}
                            {!a.isOfficial && user && (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await deleteOwnedAssistantApi(user, a.id);
                                    await onRefreshCatalog();
                                    onNotify('Assistant deleted.');
                                  } catch (err) {
                                    onNotify(err instanceof Error ? err.message : 'Delete failed.');
                                  }
                                }}
                                className="min-h-[38px] px-3 rounded-lg border border-red-500/40 text-red-500 text-xs font-medium whitespace-nowrap"
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: DEVELOPER DOCS */}
          {tab === 'docs' && (
            <div className="space-y-5 max-w-4xl">
              <div className="space-y-1.5">
                <h3 className="text-base font-bold">APEXNOVA Plugin API v{PLUGIN_API_VERSION}</h3>
                <p className="text-xs text-slate-600 dark:text-[#A5B4CF] leading-relaxed">
                  APEXNOVA plugins use a declarative, versioned manifest executed inside a server-side sandbox. Plugins never execute arbitrary JavaScript, never read environment secrets, and never access other users&apos; conversations or credentials.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-[#1E2B4A] overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs font-semibold">
                  Permission Matrix
                </div>
                <div className="divide-y divide-slate-200 dark:divide-[#1A2644]">
                  {(Object.keys(PERMISSION_META) as PluginPermission[]).map((perm) => (
                    <div key={perm} className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 text-xs">
                      <code className="font-mono font-semibold text-[#1D64E8] dark:text-[#8BB8FF] sm:w-44 shrink-0">
                        {PERMISSION_META[perm].label}
                      </code>
                      <span className="text-slate-600 dark:text-[#B9C6DF]">
                        {PERMISSION_META[perm].scope}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-[#1E2B4A] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Example Plugin Manifest (POST /api/community/plugins/validate)</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(EXAMPLE_MANIFEST_JSON);
                      onNotify('Example manifest copied.');
                    }}
                    className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-[#243459] text-xs inline-flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copy JSON</span>
                  </button>
                </div>
                <pre className="rounded-xl bg-slate-950 text-slate-100 p-3.5 text-[11px] font-mono overflow-x-auto">
                  {EXAMPLE_MANIFEST_JSON}
                </pre>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-[#1E2B4A] p-4 space-y-1.5 text-xs text-slate-600 dark:text-[#B9C6DF]">
                <div className="font-semibold text-slate-900 dark:text-white">Security &amp; Review Rules</div>
                <p>1. Every community plugin enters <strong>pending_review</strong> and is blocked from public discovery until approved by an APEXNOVA Owner Admin.</p>
                <p>2. Webhook plugins must use HTTPS, declare explicit <code>allowedHosts</code>, and pass DNS-level SSRF checks blocking localhost, private IPv4/IPv6 ranges, and cloud metadata IPs.</p>
                <p>3. User API keys are encrypted at rest with AES-256-GCM keyed per user ID + plugin ID, injected transiently only for the calling user, and permanently wiped on uninstall.</p>
                <p>4. Full reference documentation is also shipped in <code>docs/PLUGIN_API_V1.md</code>.</p>
              </div>
            </div>
          )}

          {/* TAB 5: ADMIN CONSOLE (Owner Admin Only) */}
          {tab === 'admin' && isOwnerAdmin && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold">Owner Moderation &amp; Security Console</h3>
                  <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                    Approve submissions, resolve user reports, suspend broken or abusive items, and inspect the audit trail.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={adminNote}
                    onChange={(e) => setAdminNote(e.target.value)}
                    placeholder="Optional moderation note..."
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-[#243459] bg-slate-50 dark:bg-[#0D1529] text-xs w-60"
                  />
                  <button
                    type="button"
                    onClick={() => void loadAdminOverview()}
                    className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-[#243459] text-xs font-medium"
                  >
                    Reload
                  </button>
                </div>
              </div>

              {adminLoading || !adminOverview ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                  Loading moderation queue...
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Pending Queue */}
                  <section className="space-y-2">
                    <h4 className="text-xs font-semibold text-slate-500 dark:text-[#8E9FBE]">
                      Pending Review ({adminOverview.pendingPlugins.length + adminOverview.pendingAssistants.length})
                    </h4>
                    {adminOverview.pendingPlugins.length === 0 &&
                    adminOverview.pendingAssistants.length === 0 ? (
                      <p className="text-xs text-slate-500">No pending submissions right now.</p>
                    ) : (
                      <div className="space-y-2">
                        {adminOverview.pendingPlugins.map((p) => (
                          <div
                            key={p.id}
                            className="rounded-xl border border-amber-500/35 bg-amber-500/5 p-3.5 flex flex-wrap items-center justify-between gap-3"
                          >
                            <div>
                              <div className="text-xs font-bold">
                                [Plugin] {p.name} v{p.version} · by {p.creatorName}
                              </div>
                              <p className="text-[11px] text-slate-600 dark:text-[#A5B4CF] mt-0.5">
                                {p.description} · Permissions: {p.permissions.join(', ')}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={busyId === p.id}
                                onClick={() => void handleAdminAction('plugin', p.id, 'approve')}
                                className="min-h-[34px] px-3 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={busyId === p.id}
                                onClick={() => void handleAdminAction('plugin', p.id, 'reject')}
                                className="min-h-[34px] px-3 rounded-lg border border-red-500/40 text-red-500 text-xs font-semibold"
                              >
                                Reject
                              </button>
                            </div>
                          </div>
                        ))}
                        {adminOverview.pendingAssistants.map((a) => (
                          <div
                            key={a.id}
                            className="rounded-xl border border-amber-500/35 bg-amber-500/5 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="text-xs font-bold">
                                [Assistant · {a.visibility}] {a.name} v{a.version} · by {a.creatorName}
                              </div>
                              <p className="text-[11px] text-slate-600 dark:text-[#A5B4CF]">
                                {a.description}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE] line-clamp-2">
                                Instructions: {a.instructions}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={busyId === a.id}
                                onClick={() => void handleAdminAction('assistant', a.id, 'approve')}
                                className="min-h-[38px] px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={busyId === a.id}
                                onClick={() => void handleAdminAction('assistant', a.id, 'reject')}
                                className="min-h-[38px] px-3.5 rounded-lg border border-red-500/40 text-red-500 hover:bg-red-500/10 text-xs font-semibold whitespace-nowrap"
                              >
                                Reject
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Reports Queue */}
                  <section className="space-y-2">
                    <h4 className="text-xs font-semibold text-slate-500 dark:text-[#8E9FBE]">
                      User Reports ({adminOverview.reports.length})
                    </h4>
                    {adminOverview.reports.length === 0 ? (
                      <p className="text-xs text-slate-500">No reports filed.</p>
                    ) : (
                      adminOverview.reports.slice(0, 15).map((r) => (
                        <div
                          key={r.id}
                          className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] p-3 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div>
                            <div className="text-xs font-semibold">
                              [{r.targetType}] {r.targetName} · {r.reason} · {r.status}
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                              {r.details} — reported by {r.reporterName}
                            </p>
                          </div>
                          {r.status === 'open' && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleAdminAction('report', r.id, 'resolve_report')}
                                className="min-h-[32px] px-2.5 rounded-lg bg-[#2E7BFF] text-white text-xs font-medium"
                              >
                                Resolve
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleAdminAction('report', r.id, 'dismiss_report')}
                                className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-[#243459] text-xs"
                              >
                                Dismiss
                              </button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </section>

                  {/* Live Kill-Switch Management */}
                  <section className="space-y-2">
                    <h4 className="text-xs font-semibold text-slate-500 dark:text-[#8E9FBE]">
                      All Plugins — Kill-Switch Controls ({adminOverview.allPlugins.length})
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {adminOverview.allPlugins.map((p) => (
                        <div
                          key={p.id}
                          className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{p.name}</div>
                            <div className="text-[11px] text-slate-400">
                              {p.status} · v{p.version}
                            </div>
                          </div>
                          {p.status === 'suspended' ? (
                            <button
                              type="button"
                              onClick={() => void handleAdminAction('plugin', p.id, 'restore')}
                              className="min-h-[32px] px-2.5 rounded-lg border border-emerald-500/40 text-emerald-500 text-xs font-semibold"
                            >
                              Restore
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleAdminAction('plugin', p.id, 'suspend')}
                              className="min-h-[32px] px-2.5 rounded-lg border border-red-500/40 text-red-500 text-xs font-semibold"
                            >
                              Suspend
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Audit Log */}
                  <section className="space-y-2">
                    <h4 className="text-xs font-semibold text-slate-500 dark:text-[#8E9FBE]">
                      Security Audit Log (Latest {adminOverview.auditLog.length})
                    </h4>
                    <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] divide-y divide-slate-200 dark:divide-[#1A2644] max-h-56 overflow-y-auto">
                      {adminOverview.auditLog.map((ev) => (
                        <div key={ev.id} className="px-3 py-2 text-[11px] flex items-center justify-between gap-3">
                          <span className="truncate">
                            <strong className="font-mono">{ev.action}</strong> · {ev.summary}
                          </span>
                          <span className="text-slate-400 shrink-0 tabular-nums">
                            {new Date(ev.timestamp).toLocaleTimeString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Inline Report Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 p-4">
          <form
            onSubmit={handleSubmitReport}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] p-5 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Report {reportTarget.name}</h3>
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value as CommunityReport['reason'])}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs"
            >
              <option value="security">Security or data safety concern</option>
              <option value="broken">Broken / failing integration</option>
              <option value="misleading">Misleading capabilities or pricing</option>
              <option value="privacy">Privacy violation</option>
              <option value="abuse">Abusive or harmful content</option>
              <option value="other">Other issue</option>
            </select>
            <textarea
              rows={3}
              required
              minLength={8}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Describe the issue clearly (at least 8 characters)..."
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-[#243459] text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[38px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
