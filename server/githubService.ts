import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import type { GitHubRepo, GitHubUser, StudioFile } from '../src/types/apex.ts';

const DEV_APP_URL =
  'https://ais-dev-gbz5pxxxfoln6xgvcwqecq-459748518784.asia-northeast1.run.app';
const SHARED_APP_URL =
  'https://ais-pre-gbz5pxxxfoln6xgvcwqecq-459748518784.asia-northeast1.run.app';

const SESSION_COOKIE_NAME = 'apexnova_gh_sid';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const STATE_TTL_MS = 1000 * 60 * 10; // 10 minutes

const GITHUB_NAME_REGEX = /^[A-Za-z0-9._-]{1,100}$/;
const GITHUB_BRANCH_REGEX = /^[A-Za-z0-9._/-]{1,120}$/;

interface GitHubSession {
  accessToken: string;
  user: GitHubUser;
  expiresAt: number;
}

const stateStore = new Map<string, { expiresAt: number; redirectUri: string }>();
const sessionStore = new Map<string, GitHubSession>();

function pruneExpired() {
  const now = Date.now();
  for (const [k, v] of stateStore.entries()) {
    if (v.expiresAt <= now) stateStore.delete(k);
  }
  for (const [k, v] of sessionStore.entries()) {
    if (v.expiresAt <= now) sessionStore.delete(k);
  }
}

export function isGitHubOAuthConfigured(): boolean {
  return Boolean(
    process.env.GITHUB_CLIENT_ID?.trim() && process.env.GITHUB_CLIENT_SECRET?.trim()
  );
}

export function getActiveAppUrl(): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }
  return DEV_APP_URL;
}

export function getGitHubCallbackUrls() {
  const activeBase = getActiveAppUrl();
  return {
    dev: `${DEV_APP_URL}/auth/github/callback`,
    shared: `${SHARED_APP_URL}/auth/github/callback`,
    active: `${activeBase}/auth/github/callback`,
  };
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export function getGitHubSessionFromRequest(req: Request): GitHubSession | null {
  pruneExpired();
  const cookies = parseCookieHeader(req.headers.cookie);
  const sid = cookies[SESSION_COOKIE_NAME];
  if (!sid || !/^[a-f0-9]{64}$/.test(sid)) return null;
  const session = sessionStore.get(sid);
  if (!session || session.expiresAt <= Date.now()) {
    sessionStore.delete(sid);
    return null;
  }
  return session;
}

export function setGitHubSessionCookie(res: Response, sid: string) {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  // Iframe-compatible cross-origin cookie attributes per AI Studio OAuth guidelines
  const cookieValue = `${SESSION_COOKIE_NAME}=${sid}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=None; Partitioned`;
  res.setHeader('Set-Cookie', cookieValue);
}

export function clearGitHubSession(req: Request, res: Response) {
  const cookies = parseCookieHeader(req.headers.cookie);
  const sid = cookies[SESSION_COOKIE_NAME];
  if (sid) sessionStore.delete(sid);
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function verifyMutationCsrf(req: Request): boolean {
  // Require custom header on cookie-authenticated mutations to prevent CSRF
  const xrw = String(req.headers['x-requested-with'] || '');
  if (xrw === 'XMLHttpRequest') return true;
  const origin = String(req.headers.origin || '');
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  if (!origin || !host) return false;
  try {
    const parsed = new URL(origin);
    return parsed.host === host;
  } catch {
    return false;
  }
}

export function createGitHubAuthUrl(): string {
  pruneExpired();
  const clientId = process.env.GITHUB_CLIENT_ID?.trim();
  if (!clientId) {
    throw new Error('GitHub OAuth is not configured on the server yet.');
  }
  const state = crypto.randomBytes(24).toString('hex');
  const redirectUri = getGitHubCallbackUrls().active;
  stateStore.set(state, {
    expiresAt: Date.now() + STATE_TTL_MS,
    redirectUri,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: 'repo read:user',
    state,
  });
  return `https://github.com/login/oauth/authorize?${params.toString()}`;
}

async function githubFetch<T>(
  accessToken: string,
  apiPath: string,
  options: { method?: string; body?: unknown } = {}
): Promise<T> {
  if (!apiPath.startsWith('/')) {
    throw new Error('Invalid GitHub API path.');
  }
  const res = await fetch(`https://api.github.com${apiPath}`, {
    method: options.method || 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'ApexNova-AI-Studio',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const rawText = await res.text();
  let data: unknown = null;
  try {
    data = rawText ? JSON.parse(rawText) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    const ghMsg =
      data && typeof data === 'object' && 'message' in data
        ? String((data as { message?: string }).message)
        : `GitHub API error (${res.status})`;
    const err = new Error(ghMsg) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export async function completeGitHubOAuthCallback(params: {
  code: string;
  state: string;
}): Promise<{ sid: string; user: GitHubUser }> {
  pruneExpired();
  const pending = stateStore.get(params.state);
  if (!pending || pending.expiresAt <= Date.now()) {
    throw new Error('OAuth state expired or invalid. Please retry connecting GitHub.');
  }
  stateStore.delete(params.state);

  const clientId = process.env.GITHUB_CLIENT_ID?.trim();
  const clientSecret = process.env.GITHUB_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error('GitHub OAuth environment variables are not configured.');
  }

  const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'User-Agent': 'ApexNova-AI-Studio',
    },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code: params.code,
      redirect_uri: pending.redirectUri,
    }),
  });

  const tokenData = (await tokenRes.json()) as {
    access_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error(
      tokenData.error_description || tokenData.error || 'GitHub token exchange failed.'
    );
  }

  const ghUserRaw = await githubFetch<{
    login: string;
    name?: string | null;
    avatar_url?: string;
    html_url?: string;
  }>(tokenData.access_token, '/user');

  const user: GitHubUser = {
    login: ghUserRaw.login,
    name: ghUserRaw.name || ghUserRaw.login,
    avatarUrl: ghUserRaw.avatar_url || '',
    htmlUrl: ghUserRaw.html_url || `https://github.com/${ghUserRaw.login}`,
  };

  const sid = crypto.randomBytes(32).toString('hex');
  sessionStore.set(sid, {
    accessToken: tokenData.access_token,
    user,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });

  return { sid, user };
}

export function validateRepoSegment(value: string, label: string): string {
  const cleaned = value.trim();
  if (!GITHUB_NAME_REGEX.test(cleaned) || cleaned === '.' || cleaned === '..') {
    throw new Error(`Invalid GitHub ${label}.`);
  }
  return cleaned;
}

export function validateBranchName(branch: string): string {
  const cleaned = branch.trim();
  if (
    !GITHUB_BRANCH_REGEX.test(cleaned) ||
    cleaned.startsWith('/') ||
    cleaned.endsWith('/') ||
    cleaned.includes('..') ||
    cleaned.includes('//')
  ) {
    throw new Error('Invalid branch name.');
  }
  return cleaned;
}

export function sanitizeRepoRelativePath(inputPath: string): string {
  const normalized = inputPath
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '')
    .trim();
  if (!normalized) return '';
  const segments = normalized.split('/');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..' || !/^[A-Za-z0-9._-]{1,120}$/.test(seg)) {
      throw new Error(`Unsafe file path segment: "${seg}"`);
    }
  }
  return segments.join('/');
}

export async function listUserRepos(accessToken: string): Promise<GitHubRepo[]> {
  const raw = await githubFetch<
    Array<{
      id: number;
      name: string;
      full_name: string;
      owner: { login: string };
      private: boolean;
      default_branch: string;
      html_url: string;
      description?: string | null;
      updated_at: string;
    }>
  >(
    accessToken,
    '/user/repos?sort=updated&per_page=100&affiliation=owner,collaborator,organization_member'
  );

  return raw.map((r) => ({
    id: r.id,
    name: r.name,
    fullName: r.full_name,
    owner: r.owner.login,
    private: Boolean(r.private),
    defaultBranch: r.default_branch || 'main',
    htmlUrl: r.html_url,
    description: r.description || '',
    updatedAt: r.updated_at,
  }));
}

export async function listRepoBranches(
  accessToken: string,
  ownerInput: string,
  repoInput: string
): Promise<string[]> {
  const owner = validateRepoSegment(ownerInput, 'owner');
  const repo = validateRepoSegment(repoInput, 'repository');
  const raw = await githubFetch<Array<{ name: string }>>(
    accessToken,
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches?per_page=60`
  );
  return raw.map((b) => b.name);
}

export async function createUserRepo(
  accessToken: string,
  params: { name: string; description?: string; isPrivate?: boolean }
): Promise<GitHubRepo> {
  const name = validateRepoSegment(params.name, 'repository name');
  const created = await githubFetch<{
    id: number;
    name: string;
    full_name: string;
    owner: { login: string };
    private: boolean;
    default_branch: string;
    html_url: string;
    description?: string | null;
    updated_at: string;
  }>(accessToken, '/user/repos', {
    method: 'POST',
    body: {
      name,
      description: (params.description || 'Created with ApexNova Studio').slice(0, 280),
      private: Boolean(params.isPrivate),
      auto_init: true,
    },
  });

  return {
    id: created.id,
    name: created.name,
    fullName: created.full_name,
    owner: created.owner.login,
    private: Boolean(created.private),
    defaultBranch: created.default_branch || 'main',
    htmlUrl: created.html_url,
    description: created.description || '',
    updatedAt: created.updated_at,
  };
}

function inferLanguageFromPath(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase() || '';
  const map: Record<string, string> = {
    html: 'html',
    htm: 'html',
    css: 'css',
    scss: 'css',
    js: 'javascript',
    mjs: 'javascript',
    jsx: 'javascript',
    ts: 'typescript',
    tsx: 'typescript',
    json: 'json',
    md: 'markdown',
    py: 'python',
    svg: 'xml',
    xml: 'xml',
    yml: 'yaml',
    yaml: 'yaml',
  };
  return map[ext] || 'text';
}

export async function pullRepoFiles(
  accessToken: string,
  params: { owner: string; repo: string; branch: string; basePath?: string }
): Promise<StudioFile[]> {
  const owner = validateRepoSegment(params.owner, 'owner');
  const repo = validateRepoSegment(params.repo, 'repository');
  const branch = validateBranchName(params.branch);
  const basePath = params.basePath ? sanitizeRepoRelativePath(params.basePath) : '';

  const treeData = await githubFetch<{
    tree: Array<{ path: string; type: string; size?: number }>;
  }>(
    accessToken,
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`
  );

  const allowedExt = /\.(html?|css|scss|jsx?|tsx?|json|md|txt|svg|py|sql|yml|yaml)$/i;
  const candidateBlobs = (treeData.tree || [])
    .filter((entry) => {
      if (entry.type !== 'blob') return false;
      if ((entry.size ?? 0) > 220_000) return false;
      if (entry.path.includes('node_modules/') || entry.path.startsWith('dist/')) return false;
      if (basePath && !entry.path.startsWith(`${basePath}/`) && entry.path !== basePath) {
        return false;
      }
      return allowedExt.test(entry.path);
    })
    .slice(0, 18);

  const files: StudioFile[] = [];
  for (const blob of candidateBlobs) {
    const fileData = await githubFetch<{ content?: string; encoding?: string }>(
      accessToken,
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${blob.path
        .split('/')
        .map(encodeURIComponent)
        .join('/')}?ref=${encodeURIComponent(branch)}`
    );
    if (fileData.encoding === 'base64' && typeof fileData.content === 'string') {
      const decoded = Buffer.from(fileData.content.replace(/\n/g, ''), 'base64').toString('utf8');
      const relPath = basePath && blob.path.startsWith(`${basePath}/`)
        ? blob.path.slice(basePath.length + 1)
        : blob.path;
      files.push({
        path: relPath,
        language: inferLanguageFromPath(relPath),
        content: decoded,
      });
    }
  }
  return files;
}

export async function pushFilesAtomicCommit(
  accessToken: string,
  params: {
    owner: string;
    repo: string;
    branch: string;
    baseBranch?: string;
    createNewBranch?: boolean;
    basePath?: string;
    commitMessage: string;
    files: StudioFile[];
  }
): Promise<{
  commitSha: string;
  commitUrl: string;
  branch: string;
  filesPushed: number;
  repoUrl: string;
}> {
  const owner = validateRepoSegment(params.owner, 'owner');
  const repo = validateRepoSegment(params.repo, 'repository');
  const branch = validateBranchName(params.branch);
  const basePath = params.basePath ? sanitizeRepoRelativePath(params.basePath) : '';
  const commitMessage =
    params.commitMessage.trim().slice(0, 200) || 'Sync code from ApexNova Studio';

  if (!Array.isArray(params.files) || params.files.length === 0) {
    throw new Error('Select at least one file to push to GitHub.');
  }
  if (params.files.length > 40) {
    throw new Error('Up to 40 files can be pushed in a single commit.');
  }

  const normalizedFiles = params.files.map((f) => {
    const cleanFile = sanitizeRepoRelativePath(f.path);
    if (!cleanFile) throw new Error('File path cannot be empty.');
    const fullPath = basePath ? `${basePath}/${cleanFile}` : cleanFile;
    const content = typeof f.content === 'string' ? f.content : '';
    if (content.length > 1_000_000) {
      throw new Error(`File "${cleanFile}" exceeds 1MB limit.`);
    }
    return { path: fullPath, content };
  });

  const repoPrefix = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const sourceBranch = params.createNewBranch && params.baseBranch
    ? validateBranchName(params.baseBranch)
    : branch;

  let headSha: string | null = null;
  try {
    const refData = await githubFetch<{ object: { sha: string } }>(
      accessToken,
      `${repoPrefix}/git/ref/heads/${encodeURIComponent(sourceBranch)}`
    );
    headSha = refData.object.sha;
  } catch (err) {
    const status = (err as { status?: number }).status;
    if (status !== 404 && status !== 409) {
      throw err;
    }
  }

  // Handle brand-new empty repository (404/409 on git/ref): bootstrap first file via Contents API
  if (!headSha) {
    const first = normalizedFiles[0];
    const encodedPath = first.path.split('/').map(encodeURIComponent).join('/');
    const initRes = await githubFetch<{ commit: { sha: string; html_url: string } }>(
      accessToken,
      `${repoPrefix}/contents/${encodedPath}`,
      {
        method: 'PUT',
        body: {
          message:
            normalizedFiles.length === 1 ? commitMessage : `Initialize ${first.path} via ApexNova`,
          content: Buffer.from(first.content, 'utf8').toString('base64'),
          branch,
        },
      }
    );
    if (normalizedFiles.length === 1) {
      return {
        commitSha: initRes.commit.sha,
        commitUrl: initRes.commit.html_url || `https://github.com/${owner}/${repo}/commit/${initRes.commit.sha}`,
        branch,
        filesPushed: 1,
        repoUrl: `https://github.com/${owner}/${repo}`,
      };
    }
    headSha = initRes.commit.sha;
  }

  const baseCommit = await githubFetch<{ tree: { sha: string } }>(
    accessToken,
    `${repoPrefix}/git/commits/${headSha}`
  );

  // Create blobs for all files in parallel batches
  const treeEntries: Array<{ path: string; mode: '100644'; type: 'blob'; sha: string }> = [];
  for (const file of normalizedFiles) {
    const blob = await githubFetch<{ sha: string }>(accessToken, `${repoPrefix}/git/blobs`, {
      method: 'POST',
      body: {
        content: file.content,
        encoding: 'utf-8',
      },
    });
    treeEntries.push({
      path: file.path,
      mode: '100644',
      type: 'blob',
      sha: blob.sha,
    });
  }

  const newTree = await githubFetch<{ sha: string }>(accessToken, `${repoPrefix}/git/trees`, {
    method: 'POST',
    body: {
      base_tree: baseCommit.tree.sha,
      tree: treeEntries,
    },
  });

  const newCommit = await githubFetch<{ sha: string; html_url?: string }>(
    accessToken,
    `${repoPrefix}/git/commits`,
    {
      method: 'POST',
      body: {
        message: commitMessage,
        tree: newTree.sha,
        parents: [headSha],
      },
    }
  );

  if (params.createNewBranch) {
    await githubFetch(accessToken, `${repoPrefix}/git/refs`, {
      method: 'POST',
      body: {
        ref: `refs/heads/${branch}`,
        sha: newCommit.sha,
      },
    });
  } else {
    await githubFetch(
      accessToken,
      `${repoPrefix}/git/refs/heads/${encodeURIComponent(branch)}`,
      {
        method: 'PATCH',
        body: {
          sha: newCommit.sha,
          force: false,
        },
      }
    );
  }

  return {
    commitSha: newCommit.sha,
    commitUrl:
      newCommit.html_url || `https://github.com/${owner}/${repo}/commit/${newCommit.sha}`,
    branch,
    filesPushed: normalizedFiles.length,
    repoUrl: `https://github.com/${owner}/${repo}`,
  };
}
