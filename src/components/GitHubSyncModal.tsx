import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileCode2,
  FolderGit2,
  GitBranch,
  GitCommitHorizontal,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Unlock,
  UploadCloud,
  DownloadCloud,
  X,
} from 'lucide-react';
import type {
  GitHubPushRecord,
  GitHubRepo,
  GitHubStatusResponse,
  GitHubSyncConfig,
  StudioFile,
} from '../types/apex';
import {
  createGitHubRepo,
  disconnectGitHub,
  fetchGitHubAuthUrl,
  fetchGitHubBranches,
  fetchGitHubRepos,
  fetchGitHubStatus,
  pullGitHubRepoFiles,
  pushFilesToGitHub,
} from '../lib/aiClient';
import { createSafeId } from '../lib/storage';

interface GitHubSyncModalProps {
  open: boolean;
  onClose: () => void;
  files: StudioFile[];
  source: 'studio' | 'chat';
  defaultCommitMessage?: string;
  syncConfig: GitHubSyncConfig | null;
  onSyncConfigChange: (next: GitHubSyncConfig | null) => void;
  pushHistory: GitHubPushRecord[];
  onRecordPush: (record: GitHubPushRecord) => void;
  onPullFiles?: (files: StudioFile[]) => void;
  onStatusRefresh?: (status: GitHubStatusResponse) => void;
}

export const GitHubSyncModal: React.FC<GitHubSyncModalProps> = ({
  open,
  onClose,
  files,
  source,
  defaultCommitMessage,
  syncConfig,
  onSyncConfigChange,
  pushHistory,
  onRecordPush,
  onPullFiles,
  onStatusRefresh,
}) => {
  const [status, setStatus] = useState<GitHubStatusResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [connecting, setConnecting] = useState(false);

  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [repoSearch, setRepoSearch] = useState('');

  const [branches, setBranches] = useState<string[]>([]);
  const [loadingBranches, setLoadingBranches] = useState(false);

  const [selectedRepoFull, setSelectedRepoFull] = useState<string>(
    syncConfig ? `${syncConfig.owner}/${syncConfig.repo}` : ''
  );
  const [branch, setBranch] = useState<string>(syncConfig?.branch || 'main');
  const [createNewBranch, setCreateNewBranch] = useState(false);
  const [newBranchName, setNewBranchName] = useState('');
  const [basePath, setBasePath] = useState<string>(syncConfig?.basePath || '');
  const [commitMessage, setCommitMessage] = useState<string>(
    defaultCommitMessage ||
      (source === 'chat'
        ? 'Push generated code from APEXNOVA Chat'
        : 'Sync project updates from ApexNova Studio')
  );

  // Editable local copy of files & selection state
  const [editableFiles, setEditableFiles] = useState<
    Array<StudioFile & { selected: boolean }>
  >([]);

  // Inline create repo state
  const [createRepoOpen, setCreateRepoOpen] = useState(false);
  const [newRepoName, setNewRepoName] = useState('');
  const [newRepoDesc, setNewRepoDesc] = useState('Built with ApexNova Studio');
  const [newRepoPrivate, setNewRepoPrivate] = useState(true);
  const [creatingRepo, setCreatingRepo] = useState(false);

  // Operation state
  const [pushing, setPushing] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastPushResult, setLastPushResult] = useState<{
    commitSha: string;
    commitUrl: string;
    branch: string;
    filesPushed: number;
  } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const refreshStatus = useCallback(async () => {
    setLoadingStatus(true);
    setErrorMsg(null);
    try {
      const s = await fetchGitHubStatus();
      setStatus(s);
      onStatusRefresh?.(s);
      if (s.connected) {
        setLoadingRepos(true);
        try {
          const list = await fetchGitHubRepos();
          setRepos(list);
          if (!selectedRepoFull && syncConfig) {
            setSelectedRepoFull(`${syncConfig.owner}/${syncConfig.repo}`);
          } else if (!selectedRepoFull && list.length > 0) {
            const first = list[0];
            setSelectedRepoFull(first.fullName);
            setBranch(first.defaultBranch || 'main');
          }
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to load repositories.');
        } finally {
          setLoadingRepos(false);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not check GitHub Sync status.');
    } finally {
      setLoadingStatus(false);
    }
  }, [onStatusRefresh, selectedRepoFull, syncConfig]);

  // Reset editable file checklist and default commit message whenever modal opens
  useEffect(() => {
    if (!open) return;
    setEditableFiles(files.map((f) => ({ ...f, selected: true })));
    setCommitMessage(
      defaultCommitMessage ||
        (source === 'chat'
          ? `Add ${files.length === 1 ? files[0]?.path || 'code' : `${files.length} files`} from APEXNOVA Chat`
          : 'Sync updates from ApexNova Studio')
    );
    setLastPushResult(null);
    setErrorMsg(null);
    if (syncConfig) {
      setSelectedRepoFull(`${syncConfig.owner}/${syncConfig.repo}`);
      setBranch(syncConfig.branch || 'main');
      setBasePath(syncConfig.basePath || '');
    }
    void refreshStatus();
  }, [open, files, source, defaultCommitMessage, syncConfig, refreshStatus]);

  // Load branches when selected repo changes
  const selectedRepoObj = useMemo(
    () => repos.find((r) => r.fullName === selectedRepoFull) || null,
    [repos, selectedRepoFull]
  );

  useEffect(() => {
    if (!open || !status?.connected || !selectedRepoObj) return;
    setLoadingBranches(true);
    fetchGitHubBranches(selectedRepoObj.owner, selectedRepoObj.name)
      .then((list) => {
        const safeList = list.length > 0 ? list : [selectedRepoObj.defaultBranch || 'main'];
        setBranches(safeList);
        setBranch((prev) => (safeList.includes(prev) ? prev : safeList[0]));
      })
      .catch(() => {
        setBranches([selectedRepoObj.defaultBranch || 'main']);
      })
      .finally(() => setLoadingBranches(false));
  }, [open, status?.connected, selectedRepoObj]);

  // Listen for OAuth popup postMessage completion
  useEffect(() => {
    if (!open) return;
    const onMessage = (event: MessageEvent) => {
      const origin = event.origin || '';
      if (!origin.endsWith('.run.app') && !origin.includes('localhost')) return;
      if (event.data?.type === 'APEXNOVA_GITHUB_AUTH_SUCCESS') {
        setConnecting(false);
        setErrorMsg(null);
        void refreshStatus();
      } else if (event.data?.type === 'APEXNOVA_GITHUB_AUTH_ERROR') {
        setConnecting(false);
        setErrorMsg(String(event.data?.message || 'GitHub sign-in was cancelled.'));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [open, refreshStatus]);

  if (!open) return null;

  const filteredRepos = repos.filter((r) => {
    const q = repoSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      r.fullName.toLowerCase().includes(q) || r.description.toLowerCase().includes(q)
    );
  });

  const handleConnectGitHub = async () => {
    setErrorMsg(null);
    setConnecting(true);
    try {
      const authUrl = await fetchGitHubAuthUrl();
      const popup = window.open(
        authUrl,
        'apexnova_github_oauth',
        'width=640,height=740,menubar=no,toolbar=no'
      );
      if (!popup) {
        setConnecting(false);
        setErrorMsg('Popup was blocked by your browser. Please allow popups and try again.');
        return;
      }
      const timer = window.setInterval(() => {
        if (popup.closed) {
          window.clearInterval(timer);
          setConnecting(false);
        }
      }, 600);
    } catch (err) {
      setConnecting(false);
      setErrorMsg(err instanceof Error ? err.message : 'Failed to start GitHub OAuth.');
    }
  };

  const handleDisconnect = async () => {
    setErrorMsg(null);
    try {
      await disconnectGitHub();
      setRepos([]);
      setBranches([]);
      onSyncConfigChange(null);
      await refreshStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not disconnect GitHub.');
    }
  };

  const handleCreateRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRepoName.trim()) return;
    setCreatingRepo(true);
    setErrorMsg(null);
    try {
      const created = await createGitHubRepo({
        name: newRepoName.trim(),
        description: newRepoDesc.trim(),
        isPrivate: newRepoPrivate,
      });
      setRepos((prev) => [created, ...prev]);
      setSelectedRepoFull(created.fullName);
      setBranch(created.defaultBranch || 'main');
      setCreateRepoOpen(false);
      setNewRepoName('');
      onSyncConfigChange({
        owner: created.owner,
        repo: created.name,
        branch: created.defaultBranch || 'main',
        basePath: basePath.trim(),
        repoHtmlUrl: created.htmlUrl,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not create repository.');
    } finally {
      setCreatingRepo(false);
    }
  };

  const handleSaveSelectionAsDefault = () => {
    if (!selectedRepoObj) return;
    const targetBranch = createNewBranch && newBranchName.trim() ? newBranchName.trim() : branch;
    onSyncConfigChange({
      owner: selectedRepoObj.owner,
      repo: selectedRepoObj.name,
      branch: targetBranch,
      basePath: basePath.trim(),
      repoHtmlUrl: selectedRepoObj.htmlUrl,
    });
  };

  const handlePush = async () => {
    if (!selectedRepoObj) {
      setErrorMsg('Choose a repository first.');
      return;
    }
    const chosenFiles = editableFiles
      .filter((f) => f.selected)
      .map(({ path, language, content }) => ({ path: path.trim(), language, content }));
    if (chosenFiles.length === 0) {
      setErrorMsg('Select at least one file to push.');
      return;
    }
    const targetBranch = createNewBranch ? newBranchName.trim() : branch;
    if (!targetBranch) {
      setErrorMsg('Enter a valid branch name.');
      return;
    }

    setPushing(true);
    setErrorMsg(null);
    setLastPushResult(null);
    try {
      const res = await pushFilesToGitHub({
        owner: selectedRepoObj.owner,
        repo: selectedRepoObj.name,
        branch: targetBranch,
        baseBranch: createNewBranch ? branch : undefined,
        createNewBranch,
        basePath: basePath.trim() || undefined,
        commitMessage: commitMessage.trim() || 'Sync from APEXNOVA AI',
        files: chosenFiles,
      });

      setLastPushResult({
        commitSha: res.commitSha,
        commitUrl: res.commitUrl,
        branch: res.branch,
        filesPushed: res.filesPushed,
      });

      if (createNewBranch) {
        setBranches((prev) => (prev.includes(res.branch) ? prev : [res.branch, ...prev]));
        setBranch(res.branch);
        setCreateNewBranch(false);
        setNewBranchName('');
      }

      onSyncConfigChange({
        owner: selectedRepoObj.owner,
        repo: selectedRepoObj.name,
        branch: res.branch,
        basePath: basePath.trim(),
        repoHtmlUrl: selectedRepoObj.htmlUrl,
      });

      onRecordPush({
        id: createSafeId('ghp'),
        owner: selectedRepoObj.owner,
        repo: selectedRepoObj.name,
        branch: res.branch,
        commitMessage: commitMessage.trim() || 'Sync from APEXNOVA AI',
        commitSha: res.commitSha,
        commitUrl: res.commitUrl,
        filesCount: res.filesPushed,
        source,
        createdAt: Date.now(),
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Push failed.');
    } finally {
      setPushing(false);
    }
  };

  const handlePullIntoStudio = async () => {
    if (!selectedRepoObj || !onPullFiles) return;
    setPulling(true);
    setErrorMsg(null);
    try {
      const pulled = await pullGitHubRepoFiles({
        owner: selectedRepoObj.owner,
        repo: selectedRepoObj.name,
        branch,
        basePath: basePath.trim() || undefined,
      });
      if (pulled.length === 0) {
        setErrorMsg('No supported web/code files were found in that repository branch.');
        return;
      }
      handleSaveSelectionAsDefault();
      onPullFiles(pulled);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to pull files.');
    } finally {
      setPulling(false);
    }
  };

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedUrl(text);
      window.setTimeout(() => setCopiedUrl(null), 1800);
    } catch {
      // ignore
    }
  };

  const selectedCount = editableFiles.filter((f) => f.selected).length;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="GitHub Sync"
    >
      <div className="w-full max-w-3xl max-h-[92dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#080E1E] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#18233E] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#2E7BFF]/12 text-[#2E7BFF] flex items-center justify-center shrink-0">
              <FolderGit2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base sm:text-lg truncate">
                GitHub Sync & Version Control
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#8E9FBE] truncate">
                {source === 'chat'
                  ? 'Push generated code directly from chat as an atomic Git commit'
                  : 'Connect a repository to push commits or pull files into ApexNova Studio'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-xl inline-flex items-center justify-center text-slate-500 dark:text-[#8E9FBE] hover:bg-slate-100 dark:hover:bg-[#141E36]"
            aria-label="Close GitHub Sync"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {loadingStatus && !status ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-sm text-slate-500 dark:text-[#8E9FBE]">
              <Loader2 className="w-5 h-5 animate-spin text-[#2E7BFF]" />
              <span>Checking GitHub connection...</span>
            </div>
          ) : !status?.configured ? (
            /* Guided Server OAuth Setup Card (No UI API-key inputs) */
            <div className="space-y-4">
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/8 p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-amber-700 dark:text-amber-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>One-Time GitHub OAuth App Setup Required</span>
                </div>
                <p className="text-xs text-slate-700 dark:text-[#C5D2E8] leading-relaxed">
                  To keep your GitHub credentials strictly server-side, configure a GitHub OAuth App in
                  your server environment secrets with <code className="font-mono font-semibold">GITHUB_CLIENT_ID</code> and{' '}
                  <code className="font-mono font-semibold">GITHUB_CLIENT_SECRET</code>.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-slate-50 dark:bg-[#0C1428] p-4 space-y-3 text-xs">
                <div className="font-semibold text-slate-900 dark:text-white">
                  Quick 3-Step Setup
                </div>
                <ol className="list-decimal pl-4 space-y-2 text-slate-600 dark:text-[#9AA9C6]">
                  <li>
                    Open{' '}
                    <a
                      href="https://github.com/settings/developers"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#1D64E8] dark:text-[#68A2FF] underline inline-flex items-center gap-1"
                    >
                      GitHub Developer Settings
                      <ExternalLink className="w-3 h-3" />
                    </a>{' '}
                    and create a new <strong>OAuth App</strong>.
                  </li>
                  <li>
                    Set the <strong>Authorization callback URL</strong> to your environment URL:
                    <div className="mt-2 space-y-1.5">
                      {[
                        { label: 'Development URL', url: status?.callbackUrls.dev || '' },
                        { label: 'Shared App URL', url: status?.callbackUrls.shared || '' },
                      ]
                        .filter((item) => Boolean(item.url))
                        .map((item) => (
                          <div
                            key={item.label}
                            className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-[#1F2D4E] bg-white dark:bg-[#070D1C] px-3 py-2"
                          >
                            <div className="min-w-0">
                              <div className="text-[10px] font-medium text-slate-400 dark:text-[#6E82A6]">
                                {item.label}
                              </div>
                              <div className="font-mono text-[11px] text-slate-800 dark:text-[#DCE6F8] truncate">
                                {item.url}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopyText(item.url)}
                              className="shrink-0 min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-[#233357] hover:border-[#2E7BFF] text-[11px] font-medium inline-flex items-center gap-1"
                            >
                              {copiedUrl === item.url ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-500" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          </div>
                        ))}
                    </div>
                  </li>
                  <li>
                    Add <code className="font-mono">GITHUB_CLIENT_ID</code> and{' '}
                    <code className="font-mono">GITHUB_CLIENT_SECRET</code> to your{' '}
                    <strong>Server Environment Secrets</strong>, then click Refresh below.
                  </li>
                </ol>

                <div className="pt-1 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void refreshStatus()}
                    className="min-h-[38px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Check Connection</span>
                  </button>
                </div>
              </div>

              {/* Still preview the staged files so users see what's ready */}
              {editableFiles.length > 0 && (
                <div className="rounded-2xl border border-slate-200 dark:border-[#1B2745] p-4 space-y-2">
                  <div className="text-xs font-semibold text-slate-700 dark:text-[#C5D2E8]">
                    Files Staged for Push ({editableFiles.length})
                  </div>
                  <div className="space-y-1">
                    {editableFiles.map((f) => (
                      <div
                        key={f.path}
                        className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0D1529]"
                      >
                        <span className="font-mono truncate">{f.path}</span>
                        <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                          {f.content.length.toLocaleString()} chars
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : !status.connected ? (
            /* Connect Account CTA */
            <div className="py-8 flex flex-col items-center text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-[#2E7BFF]/12 text-[#2E7BFF] flex items-center justify-center">
                <FolderGit2 className="w-7 h-7" />
              </div>
              <div className="max-w-md space-y-1.5">
                <h3 className="font-display font-bold text-lg">
                  Connect Your GitHub Account
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-[#8E9FBE] leading-relaxed">
                  Authorize ApexNova Studio via secure GitHub OAuth to push atomic commits directly
                  from chat or Studio, create branches, and pull repositories.
                </p>
              </div>
              <button
                type="button"
                onClick={handleConnectGitHub}
                disabled={connecting}
                className="min-h-[44px] px-6 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors shadow-sm"
              >
                {connecting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FolderGit2 className="w-4 h-4" />
                )}
                <span>{connecting ? 'Waiting for GitHub...' : 'Connect GitHub Account'}</span>
              </button>
              <p className="text-[11px] text-slate-400 dark:text-[#66789A]">
                OAuth tokens remain strictly server-side in an HttpOnly session cookie.
              </p>
            </div>
          ) : (
            /* Connected Repository & Commit Workspace */
            <div className="space-y-5">
              {/* Connected User Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-slate-50/80 dark:bg-[#0C1428] px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  {status.user?.avatarUrl ? (
                    <img
                      src={status.user.avatarUrl}
                      alt={status.user.login}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-[#2E7BFF]/20 text-[#2E7BFF] flex items-center justify-center font-bold text-xs shrink-0">
                      GH
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">
                      {status.user?.name || status.user?.login}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-[#8E9FBE] truncate">
                      @{status.user?.login} · Connected via OAuth
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void refreshStatus()}
                    className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-[#223257] hover:border-[#2E7BFF] text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingRepos ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDisconnect}
                    className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-[#223257] hover:border-red-500/60 hover:text-red-500 text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Disconnect</span>
                  </button>
                </div>
              </div>

              {/* Repository Picker + Create Repo */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-[#C5D2E8]">
                    Target Repository
                  </label>
                  <button
                    type="button"
                    onClick={() => setCreateRepoOpen((v) => !v)}
                    className="text-xs font-medium text-[#1D64E8] dark:text-[#68A2FF] hover:underline inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{createRepoOpen ? 'Cancel new repo' : 'Create new repository'}</span>
                  </button>
                </div>

                {createRepoOpen && (
                  <form
                    onSubmit={handleCreateRepo}
                    className="rounded-2xl border border-[#2E7BFF]/40 bg-[#2E7BFF]/5 p-3.5 space-y-2.5"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        required
                        value={newRepoName}
                        onChange={(e) => setNewRepoName(e.target.value)}
                        placeholder="my-apexnova-app"
                        className="h-10 px-3 rounded-xl border border-slate-200 dark:border-[#223257] bg-white dark:bg-[#080F20] text-xs focus:outline-none focus:border-[#2E7BFF]"
                      />
                      <input
                        type="text"
                        value={newRepoDesc}
                        onChange={(e) => setNewRepoDesc(e.target.value)}
                        placeholder="Short description"
                        className="h-10 px-3 rounded-xl border border-slate-200 dark:border-[#223257] bg-white dark:bg-[#080F20] text-xs focus:outline-none focus:border-[#2E7BFF]"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setNewRepoPrivate((v) => !v)}
                        className="min-h-[34px] px-3 rounded-lg border border-slate-200 dark:border-[#223257] bg-white dark:bg-[#080F20] text-xs font-medium inline-flex items-center gap-1.5"
                      >
                        {newRepoPrivate ? (
                          <>
                            <Lock className="w-3.5 h-3.5 text-amber-500" />
                            <span>Private repository</span>
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3.5 h-3.5 text-emerald-500" />
                            <span>Public repository</span>
                          </>
                        )}
                      </button>
                      <button
                        type="submit"
                        disabled={creatingRepo || !newRepoName.trim()}
                        className="min-h-[36px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        {creatingRepo && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>Create & Select</span>
                      </button>
                    </div>
                  </form>
                )}

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={repoSearch}
                    onChange={(e) => setRepoSearch(e.target.value)}
                    placeholder="Filter your GitHub repositories..."
                    className="w-full h-9 pl-8.5 pr-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0C1428] text-xs focus:outline-none focus:border-[#2E7BFF]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-0.5">
                  {loadingRepos ? (
                    <div className="col-span-full py-4 text-center text-xs text-slate-400">
                      Loading repositories...
                    </div>
                  ) : filteredRepos.length === 0 ? (
                    <div className="col-span-full py-4 text-center text-xs text-slate-400">
                      No matching repositories found.
                    </div>
                  ) : (
                    filteredRepos.slice(0, 24).map((r) => {
                      const active = r.fullName === selectedRepoFull;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            setSelectedRepoFull(r.fullName);
                            setBranch(r.defaultBranch || 'main');
                          }}
                          className={`text-left px-3 py-2 rounded-xl border transition-colors min-w-0 ${
                            active
                              ? 'border-[#2E7BFF] bg-[#2E7BFF]/10'
                              : 'border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0B1224] hover:border-[#2E7BFF]/60'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-xs font-semibold truncate">{r.fullName}</span>
                            {r.private && (
                              <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] truncate mt-0.5">
                            {r.description || `Default branch: ${r.defaultBranch}`}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Branch & Target Subfolder */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700 dark:text-[#C5D2E8] inline-flex items-center gap-1.5">
                      <GitBranch className="w-3.5 h-3.5 text-[#2E7BFF]" />
                      <span>Branch</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setCreateNewBranch((v) => !v)}
                      className="text-[11px] font-medium text-[#1D64E8] dark:text-[#68A2FF] hover:underline"
                    >
                      {createNewBranch ? 'Use existing' : '+ New branch'}
                    </button>
                  </div>
                  {createNewBranch ? (
                    <input
                      type="text"
                      value={newBranchName}
                      onChange={(e) => setNewBranchName(e.target.value)}
                      placeholder={`feature/apexnova-update (from ${branch})`}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0C1428] text-xs font-mono focus:outline-none focus:border-[#2E7BFF]"
                    />
                  ) : (
                    <select
                      value={branch}
                      onChange={(e) => setBranch(e.target.value)}
                      disabled={loadingBranches}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0C1428] text-xs font-mono focus:outline-none focus:border-[#2E7BFF]"
                    >
                      {(branches.length > 0 ? branches : [branch]).map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-[#C5D2E8]">
                    Target Folder (Optional)
                  </label>
                  <input
                    type="text"
                    value={basePath}
                    onChange={(e) => setBasePath(e.target.value)}
                    placeholder="Root (or e.g. src/widgets)"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0C1428] text-xs font-mono focus:outline-none focus:border-[#2E7BFF]"
                  />
                </div>
              </div>

              {/* Files to Commit */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-[#C5D2E8] inline-flex items-center gap-1.5">
                    <FileCode2 className="w-3.5 h-3.5 text-[#2E7BFF]" />
                    <span>
                      Files to Push ({selectedCount} of {editableFiles.length})
                    </span>
                  </span>
                  {onPullFiles && selectedRepoObj && (
                    <button
                      type="button"
                      onClick={handlePullIntoStudio}
                      disabled={pulling}
                      className="text-xs font-medium text-[#1D64E8] dark:text-[#68A2FF] hover:underline inline-flex items-center gap-1"
                    >
                      {pulling ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <DownloadCloud className="w-3.5 h-3.5" />
                      )}
                      <span>Pull repo files into Studio</span>
                    </button>
                  )}
                </div>

                {editableFiles.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#223257] p-4 text-center text-xs text-slate-500 dark:text-[#7E90B0]">
                    No code files staged yet. Pull files from your repository or generate code first.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
                    {editableFiles.map((file, idx) => (
                      <div
                        key={`${file.path}-${idx}`}
                        className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-[#1B2745] bg-slate-50/70 dark:bg-[#0B1224] px-3 py-2"
                      >
                        <input
                          type="checkbox"
                          checked={file.selected}
                          onChange={(e) =>
                            setEditableFiles((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, selected: e.target.checked } : item
                              )
                            )
                          }
                          className="w-4 h-4 accent-[#2E7BFF] shrink-0"
                        />
                        <input
                          type="text"
                          value={file.path}
                          onChange={(e) =>
                            setEditableFiles((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, path: e.target.value } : item
                              )
                            )
                          }
                          className="flex-1 min-w-0 bg-transparent font-mono text-xs text-slate-900 dark:text-[#E8EEF9] focus:outline-none focus:underline"
                          aria-label="Repository file path"
                        />
                        <span className="text-[11px] text-slate-400 dark:text-[#6B7D9E] tabular-nums shrink-0">
                          {file.content.split(/\r?\n/).length} lines
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Commit Message */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-[#C5D2E8] inline-flex items-center gap-1.5">
                  <GitCommitHorizontal className="w-3.5 h-3.5 text-[#2E7BFF]" />
                  <span>Commit Message</span>
                </label>
                <input
                  type="text"
                  value={commitMessage}
                  onChange={(e) => setCommitMessage(e.target.value)}
                  placeholder="Describe your changes..."
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0C1428] text-xs sm:text-sm focus:outline-none focus:border-[#2E7BFF]"
                />
              </div>

              {/* Recent Push History */}
              {pushHistory.length > 0 && (
                <div className="pt-2 border-t border-slate-200/80 dark:border-[#18233E] space-y-2">
                  <div className="text-xs font-semibold text-slate-500 dark:text-[#8E9FBE]">
                    Recent Commits Pushed from APEXNOVA
                  </div>
                  <div className="space-y-1.5 max-h-32 overflow-y-auto">
                    {pushHistory.slice(0, 6).map((item) => (
                      <a
                        key={item.id}
                        href={item.commitUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 dark:border-[#1A2540] bg-slate-50/70 dark:bg-[#0B1120] hover:border-[#2E7BFF] px-3 py-2 text-xs transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="font-medium truncate">{item.commitMessage}</div>
                          <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] truncate font-mono">
                            {item.owner}/{item.repo} · {item.branch} · {item.commitSha.slice(0, 7)} ·{' '}
                            {item.filesCount} file{item.filesCount === 1 ? '' : 's'}
                          </div>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {lastPushResult && (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-300 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Pushed <strong>{lastPushResult.filesPushed}</strong> file
                  {lastPushResult.filesPushed === 1 ? '' : 's'} to{' '}
                  <code className="font-mono">{lastPushResult.branch}</code> (
                  <code className="font-mono">{lastPushResult.commitSha.slice(0, 7)}</code>)
                </span>
              </div>
              <a
                href={lastPushResult.commitUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold underline inline-flex items-center gap-1"
              >
                <span>View Commit on GitHub</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {status?.connected && (
          <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#18233E] bg-slate-50/70 dark:bg-[#070C1A] flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="text-xs text-slate-500 dark:text-[#7E90B0] truncate">
              {selectedRepoObj
                ? `${selectedRepoObj.fullName} · ${createNewBranch && newBranchName.trim() ? newBranchName.trim() : branch}`
                : 'Select a repository to sync'}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-[#223257] text-xs font-medium hover:bg-slate-100 dark:hover:bg-[#141E36]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handlePush}
                disabled={pushing || !selectedRepoObj || selectedCount === 0}
                className="min-h-[40px] px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors shadow-sm whitespace-nowrap"
              >
                {pushing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <UploadCloud className="w-4 h-4" />
                )}
                <span>
                  {pushing
                    ? 'Pushing Commit...'
                    : `Push ${selectedCount} File${selectedCount === 1 ? '' : 's'} to GitHub`}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
