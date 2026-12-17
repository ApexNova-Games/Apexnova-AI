import {
  EXTERNAL_ASSET_CATALOG,
  type ExternalAssetDescriptor,
  type ExternalAssetId,
} from '../config/assetManifest';
import { apiFetch, apiUrl } from './apiBase';
import { auth } from './firebase';
import { sanitizeSafeExternalUrl } from './safeExternalNav';

async function getFirebaseAuthHeaders(): Promise<Record<string, string>> {
  try {
    const user = auth.currentUser;
    if (!user) return {};
    const token = await user.getIdToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

export interface ExternalStorageStatusResponse {
  ok: boolean;
  activeProvider: 'r2' | 's3' | 'gcs' | 'firebase' | 'local';
  externalCdnConfigured: boolean;
  cdnBaseUrl: string | null;
  bucketName: string | null;
  missingEnvVars: string[];
  publicAssetsCount: number;
  publicAssetsBytes: number;
  privateAssetsCount: number;
  privateSigningMode: 'configured_secret' | 'ephemeral_runtime_secret';
  providers: {
    r2: { configured: boolean; missing: string[]; bucket: string | null };
    s3: { configured: boolean; missing: string[]; bucket: string | null; cloudFrontDomain: string | null };
    gcs: { configured: boolean; missing: string[]; bucket: string | null };
    firebase: { configured: boolean; missing: string[]; bucket: string | null };
  };
}

export interface PrivateAssetSummary {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  createdAt: number;
}

let remoteManifestMap: Record<string, { url?: string; version?: string }> | null = null;
let manifestPromise: Promise<void> | null = null;
const datasetCache = new Map<string, unknown>();
const datasetInFlight = new Map<string, Promise<unknown>>();

function getPublicCdnOverride(): string {
  const fromVite = (import.meta.env?.VITE_ASSET_CDN_BASE_URL || '').trim().replace(/\/+$/, '');
  if (fromVite && sanitizeSafeExternalUrl(fromVite)) {
    return fromVite;
  }
  if (typeof window !== 'undefined') {
    const winOverride = (window as unknown as { __APEXNOVA_CDN_BASE__?: string }).__APEXNOVA_CDN_BASE__;
    if (typeof winOverride === 'string' && winOverride.trim() && sanitizeSafeExternalUrl(winOverride)) {
      return winOverride.trim().replace(/\/+$/, '');
    }
  }
  return '';
}

export function getAssetDescriptor(assetId: ExternalAssetId | string): ExternalAssetDescriptor | undefined {
  return EXTERNAL_ASSET_CATALOG[assetId];
}

export function resolveExternalAssetUrl(assetId: ExternalAssetId | string): string {
  const descriptor = EXTERNAL_ASSET_CATALOG[assetId];
  if (!descriptor) return '';

  const versionQuery = `?v=${encodeURIComponent(descriptor.version)}`;
  const manifestUrl = remoteManifestMap?.[assetId]?.url;
  if (manifestUrl) {
    if (manifestUrl.startsWith('http://') || manifestUrl.startsWith('https://')) {
      return sanitizeSafeExternalUrl(manifestUrl) || '';
    }
    return apiUrl(manifestUrl);
  }

  const cdnOverride = getPublicCdnOverride();
  if (cdnOverride) {
    return `${cdnOverride}/${descriptor.key.replace(/^\/+/, '')}${versionQuery}`;
  }

  if (!descriptor.inExternalDir && descriptor.publicUrlFallback) {
    return `${descriptor.publicUrlFallback}${versionQuery}`;
  }

  return apiUrl(`/api/assets/public/${descriptor.key.replace(/^\/+/, '')}${versionQuery}`);
}

export async function warmExternalAssetManifest(): Promise<void> {
  if (remoteManifestMap) return;
  if (manifestPromise) return manifestPromise;
  manifestPromise = (async () => {
    try {
      const res = await apiFetch('/api/assets/manifest', { method: 'GET' });
      if (!res.ok) return;
      const json = (await res.json()) as {
        ok?: boolean;
        assets?: Record<string, { url?: string; version?: string }>;
      };
      if (json.ok && json.assets) {
        remoteManifestMap = json.assets;
      }
    } catch {
      // Fall back cleanly to deterministic resolveExternalAssetUrl
    } finally {
      manifestPromise = null;
    }
  })();
  return manifestPromise;
}

export async function fetchExternalDataset<T>(
  assetId: ExternalAssetId,
  options?: { retries?: number; fallback?: T }
): Promise<T> {
  if (datasetCache.has(assetId)) {
    return datasetCache.get(assetId) as T;
  }
  const active = datasetInFlight.get(assetId);
  if (active) {
    return active as Promise<T>;
  }

  const retries = options?.retries ?? 2;
  const loader = (async () => {
    await warmExternalAssetManifest().catch(() => {});
    const url = resolveExternalAssetUrl(assetId);
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      try {
        const res = await fetch(url, { method: 'GET' });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = (await res.json()) as T;
        datasetCache.set(assetId, data);
        return data;
      } catch (err) {
        lastError = err;
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 250 * Math.pow(2, attempt)));
        }
      }
    }
    if (options?.fallback !== undefined) {
      return options.fallback;
    }
    throw lastError instanceof Error ? lastError : new Error('Failed to load external dataset.');
  })().finally(() => {
    datasetInFlight.delete(assetId);
  });

  datasetInFlight.set(assetId, loader);
  return loader;
}

export async function fetchExternalStorageStatus(): Promise<ExternalStorageStatusResponse> {
  const res = await apiFetch('/api/assets/status', { method: 'GET' });
  const data = (await res.json().catch(() => ({}))) as Partial<ExternalStorageStatusResponse> & { error?: string };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Failed to inspect external storage status.');
  }
  return data as ExternalStorageStatusResponse;
}

export async function listPrivateAssets(): Promise<PrivateAssetSummary[]> {
  const authHeaders = await getFirebaseAuthHeaders();
  const res = await apiFetch('/api/assets/private/list', {
    method: 'GET',
    headers: authHeaders,
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; assets?: PrivateAssetSummary[]; error?: string };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Sign in to inspect your private vault files.');
  }
  return data.assets || [];
}

export async function uploadPrivateAsset(file: File): Promise<{
  asset: PrivateAssetSummary;
  signedUrl: string;
  expiresAt: number;
}> {
  const authHeaders = await getFirebaseAuthHeaders();
  const form = new FormData();
  form.append('file', file);
  const res = await apiFetch('/api/assets/private/upload', {
    method: 'POST',
    headers: authHeaders,
    body: form,
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    asset?: PrivateAssetSummary;
    signedUrl?: string;
    expiresAt?: number;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.asset || !data.signedUrl) {
    throw new Error(data.error || 'Private file upload failed.');
  }
  return {
    asset: data.asset,
    signedUrl: apiUrl(data.signedUrl),
    expiresAt: data.expiresAt || Date.now() + 300_000,
  };
}

export async function fetchPrivateSignedDownloadUrl(id: string, ttlSeconds = 300): Promise<string> {
  const authHeaders = await getFirebaseAuthHeaders();
  const res = await apiFetch(`/api/assets/private/signed-url?id=${encodeURIComponent(id)}&ttl=${ttlSeconds}`, {
    method: 'GET',
    headers: authHeaders,
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; signedUrl?: string; error?: string };
  if (!res.ok || !data.ok || !data.signedUrl) {
    throw new Error(data.error || 'Could not sign private download URL.');
  }
  return apiUrl(data.signedUrl);
}

export async function deletePrivateAsset(id: string): Promise<void> {
  const authHeaders = await getFirebaseAuthHeaders();
  const res = await apiFetch(`/api/assets/private/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders,
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Failed to delete private asset.');
  }
}
