import { apiFetch } from './apiBase';
import { getActivePersonalKey } from './byokGeminiClient';
import { getActivePersonalOpenAIKey } from './byokOpenaiClient';

export type ImageProviderId = 'gemini' | 'openai';
export type ImageAspectRatio = '1:1' | '16:9' | '9:16' | '4:3' | '3:4';
export type ImageQualityTier = 'standard' | 'hd';
export type ImageStylePreset =
  | 'auto'
  | 'photorealistic'
  | 'digital_art'
  | 'illustration'
  | 'anime'
  | 'poster_infographic'
  | 'diagram'
  | 'product_design'
  | 'game_asset'
  | 'logo_concept'
  | 'architecture'
  | 'character_concept';
export type VideoAspectRatio = '16:9' | '9:16';
export type VideoResolution = '360p' | '720p' | '1080p';
export type VideoJobStatus = 'queued' | 'in_progress' | 'completed' | 'failed';

export interface VideoProductionScene {
  sceneNumber: number;
  title: string;
  durationSec: number;
  cameraMove: string;
  subjectAction: string;
  lighting: string;
  environment: string;
  audioCue: string;
  referenceFramePrompt: string;
  videoPrompt: string;
}

export interface VideoProductionPlan {
  provider: 'gemini';
  model: string;
  keySource: 'personal_byok' | 'server_configured';
  title: string;
  logline: string;
  visualStyle: string;
  colorPalette: string;
  aspectRatio: VideoAspectRatio;
  totalDurationSec: number;
  scenes: VideoProductionScene[];
  createdAt: number;
}

export interface MediaCapabilities {
  image: {
    geminiAvailable: boolean;
    openaiAvailable: boolean;
    supportedProviders: Array<{
      id: ImageProviderId;
      label: string;
      models: Array<{ id: string; label: string; tier: ImageQualityTier; note: string }>;
      configuredOnServer: boolean;
      supportsByok: boolean;
      supportsVariations: boolean;
      costDisclosure: string;
    }>;
    aspectRatios: ImageAspectRatio[];
  };
  video: {
    geminiOmniAvailable: boolean;
    supportedProviders: Array<{
      id: 'gemini-omni';
      label: string;
      model: string;
      configuredOnServer: boolean;
      supportsByok: boolean;
      requiresExplicitCostConsent: boolean;
      aspectRatios: VideoAspectRatio[];
      durations: string[];
      resolutions: VideoResolution[];
      costDisclosure: string;
    }>;
  };
}

export interface GeneratedImageItem {
  id: string;
  provider: ImageProviderId;
  model: string;
  keySource: 'personal_byok' | 'server_configured';
  prompt: string;
  aspectRatio: ImageAspectRatio;
  imageDataUrl: string;
  mimeType: string;
  caption?: string;
  createdAt: number;
}

export interface VideoJobState {
  jobId: string;
  provider: 'gemini-omni';
  model: string;
  keySource: 'personal_byok' | 'server_configured';
  prompt: string;
  aspectRatio: VideoAspectRatio;
  duration: string;
  resolution: VideoResolution;
  status: VideoJobStatus;
  createdAt: number;
  updatedAt: number;
  statusMessage: string;
  videoDataUrl?: string;
  videoMimeType?: string;
  error?: string;
}

export interface MediaApiError {
  ok: false;
  code?: string;
  error: string;
  requiresPaidKey?: boolean;
  setupHint?: string;
}

export async function fetchMediaCapabilities(): Promise<MediaCapabilities> {
  const res = await apiFetch('/api/ai/media/capabilities', { method: 'GET' });
  if (!res.ok) {
    throw new Error('Could not check media provider availability.');
  }
  return res.json();
}

export async function requestRealImageGeneration(params: {
  prompt: string;
  provider: ImageProviderId;
  quality: ImageQualityTier;
  aspectRatio: ImageAspectRatio;
  style?: ImageStylePreset;
  sourceImageDataUrl?: string;
  authToken?: string | null;
}): Promise<{ ok: true; item: GeneratedImageItem } | MediaApiError> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (params.authToken) {
    headers.Authorization = `Bearer ${params.authToken}`;
  }
  const personalGemini = getActivePersonalKey();
  const personalOpenai = getActivePersonalOpenAIKey();
  if (params.provider === 'gemini' && personalGemini) {
    headers['x-user-gemini-key'] = personalGemini;
  }
  if (params.provider === 'openai' && personalOpenai) {
    headers['x-user-openai-key'] = personalOpenai;
  }

  const res = await apiFetch('/api/ai/image/generate', {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify({
      prompt: params.prompt,
      provider: params.provider,
      quality: params.quality,
      aspectRatio: params.aspectRatio,
      style: params.style,
      sourceImageDataUrl: params.sourceImageDataUrl,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || !data.ok) {
    return {
      ok: false,
      code: typeof data.code === 'string' ? data.code : undefined,
      error:
        typeof data.error === 'string'
          ? data.error
          : 'Image generation could not be completed. Check your provider configuration.',
      requiresPaidKey: Boolean(data.requiresPaidKey),
      setupHint: typeof data.setupHint === 'string' ? data.setupHint : undefined,
    };
  }

  return {
    ok: true,
    item: {
      id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      provider: (data.provider as ImageProviderId) || params.provider,
      model: String(data.model || ''),
      keySource: (data.keySource as 'personal_byok' | 'server_configured') || 'server_configured',
      prompt: params.prompt,
      aspectRatio: (data.aspectRatio as ImageAspectRatio) || params.aspectRatio,
      imageDataUrl: String(data.imageDataUrl || ''),
      mimeType: String(data.mimeType || 'image/png'),
      caption: typeof data.caption === 'string' ? data.caption : undefined,
      createdAt: Number(data.createdAt || Date.now()),
    },
  };
}

export async function requestRealVideoGeneration(params: {
  prompt: string;
  aspectRatio: VideoAspectRatio;
  duration: string;
  resolution: VideoResolution;
  confirmProviderCost: boolean;
  startFrameDataUrl?: string;
  authToken?: string | null;
}): Promise<{ ok: true; job: VideoJobState } | MediaApiError> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (params.authToken) {
    headers.Authorization = `Bearer ${params.authToken}`;
  }
  const personalGemini = getActivePersonalKey();
  if (personalGemini) {
    headers['x-user-gemini-key'] = personalGemini;
  }

  const res = await apiFetch('/api/ai/video/generate', {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify({
      prompt: params.prompt,
      aspectRatio: params.aspectRatio,
      duration: params.duration,
      resolution: params.resolution,
      confirmProviderCost: params.confirmProviderCost,
      startFrameDataUrl: params.startFrameDataUrl,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || !data.ok || !data.job) {
    return {
      ok: false,
      code: typeof data.code === 'string' ? data.code : undefined,
      error:
        typeof data.error === 'string'
          ? data.error
          : 'Video generation could not be started. Check provider configuration.',
      requiresPaidKey: Boolean(data.requiresPaidKey),
      setupHint: typeof data.setupHint === 'string' ? data.setupHint : undefined,
    };
  }
  return { ok: true, job: data.job as VideoJobState };
}

export async function pollRealVideoJobStatus(
  jobId: string,
  authToken?: string | null
): Promise<{ ok: true; job: VideoJobState } | MediaApiError> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  const personalGemini = getActivePersonalKey();
  if (personalGemini) {
    headers['x-user-gemini-key'] = personalGemini;
  }
  const res = await apiFetch(`/api/ai/video/status/${encodeURIComponent(jobId)}`, {
    method: 'GET',
    credentials: 'include',
    headers,
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || !data.ok || !data.job) {
    return {
      ok: false,
      code: typeof data.code === 'string' ? data.code : undefined,
      error: typeof data.error === 'string' ? data.error : 'Could not poll video status.',
      requiresPaidKey: Boolean(data.requiresPaidKey),
    };
  }
  return { ok: true, job: data.job as VideoJobState };
}

export async function requestVideoProductionPlan(params: {
  prompt: string;
  aspectRatio?: VideoAspectRatio;
  sceneCount?: number;
  visualStyle?: string;
  authToken?: string | null;
}): Promise<{ ok: true; plan: VideoProductionPlan } | MediaApiError> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (params.authToken) {
    headers.Authorization = `Bearer ${params.authToken}`;
  }
  const personalGemini = getActivePersonalKey();
  if (personalGemini) {
    headers['x-user-gemini-key'] = personalGemini;
  }

  const res = await apiFetch('/api/ai/video/production-plan', {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify({
      prompt: params.prompt,
      aspectRatio: params.aspectRatio || '16:9',
      sceneCount: params.sceneCount || 4,
      visualStyle: params.visualStyle,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || !data.ok || !Array.isArray(data.scenes)) {
    return {
      ok: false,
      code: typeof data.code === 'string' ? data.code : undefined,
      error:
        typeof data.error === 'string'
          ? data.error
          : 'Could not generate a video production plan right now.',
      requiresPaidKey: Boolean(data.requiresPaidKey),
      setupHint: typeof data.setupHint === 'string' ? data.setupHint : undefined,
    };
  }

  return {
    ok: true,
    plan: {
      provider: 'gemini',
      model: String(data.model || 'gemini-4-hydrogen'),
      keySource: (data.keySource as 'personal_byok' | 'server_configured') || 'server_configured',
      title: String(data.title || 'Video Production Plan'),
      logline: String(data.logline || ''),
      visualStyle: String(data.visualStyle || ''),
      colorPalette: String(data.colorPalette || ''),
      aspectRatio: (data.aspectRatio as VideoAspectRatio) || '16:9',
      totalDurationSec: Number(data.totalDurationSec || 24),
      scenes: data.scenes as VideoProductionScene[],
      createdAt: Number(data.createdAt || Date.now()),
    },
  };
}
