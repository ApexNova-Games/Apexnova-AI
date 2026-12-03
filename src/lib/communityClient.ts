import type { User } from 'firebase/auth';
import { apiFetch } from './apiBase';
import type {
  CommunityAdminOverview,
  CommunityCatalogResponse,
  CommunityPlugin,
  CommunityReport,
  CustomAssistant,
  InstalledPluginRecord,
  ManifestValidationResult,
  PluginExecutionResult,
} from '../types/community';

async function buildHeaders(user: User | null, includeJson = true): Promise<HeadersInit> {
  const headers: Record<string, string> = {};
  if (includeJson) headers['Content-Type'] = 'application/json';
  if (user) {
    try {
      const token = await user.getIdToken();
      headers.Authorization = `Bearer ${token}`;
      if (user.displayName) {
        headers['X-Apex-Display-Name'] = user.displayName.slice(0, 80);
      }
    } catch {
      // proceed unauthenticated if token refresh fails
    }
  }
  return headers;
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const errMsg =
      typeof data.error === 'string' && data.error.trim()
        ? data.error
        : `Request failed (HTTP ${res.status}).`;
    throw new Error(errMsg);
  }
  return data as T;
}

export async function fetchCommunityCatalog(user: User | null): Promise<CommunityCatalogResponse> {
  const res = await apiFetch('/api/community/catalog', {
    method: 'GET',
    headers: await buildHeaders(user, false),
  });
  return parseJsonOrThrow<CommunityCatalogResponse>(res);
}

export async function fetchSharedAssistant(shareSlug: string): Promise<CustomAssistant> {
  const res = await apiFetch(`/api/community/assistants/share/${encodeURIComponent(shareSlug)}`, {
    method: 'GET',
  });
  const data = await parseJsonOrThrow<{ ok: true; assistant: CustomAssistant }>(res);
  return data.assistant;
}

export async function validatePluginManifestApi(
  manifest: Record<string, unknown>
): Promise<ManifestValidationResult> {
  const res = await apiFetch('/api/community/plugins/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(manifest),
  });
  return parseJsonOrThrow<ManifestValidationResult>(res);
}

export async function submitCommunityPluginApi(
  user: User,
  manifest: Record<string, unknown>
): Promise<CommunityPlugin> {
  const res = await apiFetch('/api/community/plugins', {
    method: 'POST',
    headers: await buildHeaders(user, true),
    body: JSON.stringify(manifest),
  });
  const data = await parseJsonOrThrow<{ ok: true; plugin: CommunityPlugin }>(res);
  return data.plugin;
}

export async function updateOwnedPluginApi(
  user: User,
  pluginId: string,
  patch: Record<string, unknown>
): Promise<CommunityPlugin> {
  const res = await apiFetch(`/api/community/plugins/${encodeURIComponent(pluginId)}`, {
    method: 'PATCH',
    headers: await buildHeaders(user, true),
    body: JSON.stringify(patch),
  });
  const data = await parseJsonOrThrow<{ ok: true; plugin: CommunityPlugin }>(res);
  return data.plugin;
}

export async function deleteOwnedPluginApi(user: User, pluginId: string): Promise<void> {
  const res = await apiFetch(`/api/community/plugins/${encodeURIComponent(pluginId)}`, {
    method: 'DELETE',
    headers: await buildHeaders(user, false),
  });
  await parseJsonOrThrow<{ ok: true }>(res);
}

export async function installPluginApi(
  user: User,
  pluginId: string
): Promise<InstalledPluginRecord> {
  const res = await apiFetch(`/api/community/plugins/${encodeURIComponent(pluginId)}/install`, {
    method: 'POST',
    headers: await buildHeaders(user, true),
    body: '{}',
  });
  const data = await parseJsonOrThrow<{ ok: true; record: InstalledPluginRecord }>(res);
  return data.record;
}

export async function updatePluginInstallStateApi(
  user: User,
  pluginId: string,
  patch: { enabled?: boolean; updateToLatest?: boolean }
): Promise<InstalledPluginRecord> {
  const res = await apiFetch(`/api/community/plugins/${encodeURIComponent(pluginId)}/state`, {
    method: 'PATCH',
    headers: await buildHeaders(user, true),
    body: JSON.stringify(patch),
  });
  const data = await parseJsonOrThrow<{ ok: true; record: InstalledPluginRecord }>(res);
  return data.record;
}

export async function uninstallPluginApi(user: User, pluginId: string): Promise<void> {
  const res = await apiFetch(`/api/community/plugins/${encodeURIComponent(pluginId)}/install`, {
    method: 'DELETE',
    headers: await buildHeaders(user, false),
  });
  await parseJsonOrThrow<{ ok: true }>(res);
}

export async function savePluginCredentialApi(
  user: User,
  pluginId: string,
  secret: string
): Promise<{ hasStoredCredential: boolean; maskedPreview: string | null }> {
  const res = await apiFetch(
    `/api/community/plugins/${encodeURIComponent(pluginId)}/credentials`,
    {
      method: 'POST',
      headers: await buildHeaders(user, true),
      body: JSON.stringify({ secret }),
    }
  );
  return parseJsonOrThrow<{ hasStoredCredential: boolean; maskedPreview: string | null }>(res);
}

export async function deletePluginCredentialApi(user: User, pluginId: string): Promise<void> {
  const res = await apiFetch(
    `/api/community/plugins/${encodeURIComponent(pluginId)}/credentials`,
    {
      method: 'DELETE',
      headers: await buildHeaders(user, false),
    }
  );
  await parseJsonOrThrow<{ ok: true }>(res);
}

export async function executePluginApi(
  user: User | null,
  pluginId: string,
  input: string
): Promise<PluginExecutionResult> {
  const res = await apiFetch(`/api/community/plugins/${encodeURIComponent(pluginId)}/execute`, {
    method: 'POST',
    headers: await buildHeaders(user, true),
    body: JSON.stringify({ input }),
  });
  const data = (await res.json().catch(() => ({}))) as PluginExecutionResult & { error?: string };
  if (!res.ok && !data.pluginId) {
    throw new Error(data.error || `Plugin execution failed (HTTP ${res.status}).`);
  }
  return data;
}

export async function submitPluginReviewApi(
  user: User,
  pluginId: string,
  rating: number,
  comment: string
): Promise<CommunityPlugin> {
  const res = await apiFetch(`/api/community/plugins/${encodeURIComponent(pluginId)}/reviews`, {
    method: 'POST',
    headers: await buildHeaders(user, true),
    body: JSON.stringify({ rating, comment }),
  });
  const data = await parseJsonOrThrow<{ ok: true; plugin: CommunityPlugin }>(res);
  return data.plugin;
}

export async function createCustomAssistantApi(
  user: User,
  payload: Record<string, unknown>
): Promise<CustomAssistant> {
  const res = await apiFetch('/api/community/assistants', {
    method: 'POST',
    headers: await buildHeaders(user, true),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{ ok: true; assistant: CustomAssistant }>(res);
  return data.assistant;
}

export async function deleteOwnedAssistantApi(user: User, assistantId: string): Promise<void> {
  const res = await apiFetch(`/api/community/assistants/${encodeURIComponent(assistantId)}`, {
    method: 'DELETE',
    headers: await buildHeaders(user, false),
  });
  await parseJsonOrThrow<{ ok: true }>(res);
}

export async function toggleSaveAssistantApi(
  user: User,
  assistantId: string
): Promise<{ saved: boolean; savedAssistantIds: string[] }> {
  const res = await apiFetch(`/api/community/assistants/${encodeURIComponent(assistantId)}/save`, {
    method: 'POST',
    headers: await buildHeaders(user, true),
    body: '{}',
  });
  return parseJsonOrThrow<{ saved: boolean; savedAssistantIds: string[] }>(res);
}

export async function submitAssistantReviewApi(
  user: User,
  assistantId: string,
  rating: number,
  comment: string
): Promise<CustomAssistant> {
  const res = await apiFetch(
    `/api/community/assistants/${encodeURIComponent(assistantId)}/reviews`,
    {
      method: 'POST',
      headers: await buildHeaders(user, true),
      body: JSON.stringify({ rating, comment }),
    }
  );
  const data = await parseJsonOrThrow<{ ok: true; assistant: CustomAssistant }>(res);
  return data.assistant;
}

export async function submitCommunityReportApi(
  user: User,
  payload: {
    targetType: 'plugin' | 'assistant';
    targetId: string;
    reason: CommunityReport['reason'];
    details: string;
  }
): Promise<CommunityReport> {
  const res = await apiFetch('/api/community/reports', {
    method: 'POST',
    headers: await buildHeaders(user, true),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{ ok: true; report: CommunityReport }>(res);
  return data.report;
}

export async function fetchAdminModerationOverviewApi(
  user: User
): Promise<CommunityAdminOverview> {
  const res = await apiFetch('/api/community/admin/overview', {
    method: 'GET',
    headers: await buildHeaders(user, false),
  });
  return parseJsonOrThrow<CommunityAdminOverview>(res);
}

export async function applyAdminModerationApi(
  user: User,
  payload: {
    targetType: 'plugin' | 'assistant' | 'report';
    targetId: string;
    action: 'approve' | 'reject' | 'suspend' | 'restore' | 'resolve_report' | 'dismiss_report';
    note?: string;
  }
): Promise<{ ok: true; summary: string }> {
  const res = await apiFetch('/api/community/admin/moderate', {
    method: 'POST',
    headers: await buildHeaders(user, true),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<{ ok: true; summary: string }>(res);
}
