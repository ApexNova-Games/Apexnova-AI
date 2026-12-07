/**
 * ApexNova AI — Real Server-Side Image & Video Generation Providers
 *
 * Strictly zero fabrication:
 *  - Image generation uses real Google Gemini image models (`gemini-3.1-flash-lite-image`,
 *    `gemini-nano-banana-2.1`) via `@google/genai` OR OpenAI `gpt-image-1` when configured.
 *  - Video generation uses real Google Gemini Omni Flash (`gemini-omni-1.2-flash`) via the
 *    `@google/genai` Interactions API (`ai.interactions.create` / `ai.interactions.get`)
 *    behind a pluggable `VideoProviderAdapter` architecture for future providers.
 *  - Never pretends Gemini text responses are images.
 *  - Never returns fake URLs or fabricated progress percentages.
 *  - Never consumes paid video generation credits without explicit user confirmation
 *    (`confirmProviderCost === true`).
 *  - Enforces caller-scoped job ownership so one user cannot view another user's video jobs.
 */
import crypto from 'node:crypto';
import { GoogleGenAI, Type } from '@google/genai';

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
export type VideoProviderId = 'gemini-omni';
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

export interface VideoProductionPlanResult {
  ok: true;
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

export interface MediaCapabilitiesResponse {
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
      id: VideoProviderId;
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

export interface GenerateImageInput {
  prompt: string;
  provider?: ImageProviderId;
  quality?: ImageQualityTier;
  aspectRatio?: ImageAspectRatio;
  style?: ImageStylePreset;
  sourceImageDataUrl?: string;
  userGeminiKey?: string;
  userOpenaiKey?: string;
}

export interface GenerateImageResult {
  ok: true;
  provider: ImageProviderId;
  model: string;
  keySource: 'personal_byok' | 'server_configured';
  aspectRatio: ImageAspectRatio;
  style: ImageStylePreset;
  imageDataUrl: string;
  mimeType: string;
  caption?: string;
  createdAt: number;
}

export interface MediaErrorResult {
  ok: false;
  status: number;
  code:
    | 'INVALID_PROMPT'
    | 'PROVIDER_NOT_CONFIGURED'
    | 'PAID_KEY_REQUIRED'
    | 'COST_CONSENT_REQUIRED'
    | 'INVALID_IMAGE'
    | 'PROVIDER_ERROR'
    | 'JOB_NOT_FOUND'
    | 'FORBIDDEN';
  error: string;
  provider?: string;
  requiresPaidKey?: boolean;
  setupHint?: string;
}

export interface VideoJobPublicState {
  jobId: string;
  provider: VideoProviderId;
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

interface StoredVideoJob extends VideoJobPublicState {
  ownerScope: string;
  interactionId: string;
  /** Ephemeral in-memory key reference ONLY when BYOK was used for polling this job; wiped on completion/failure/expiry */
  ephemeralApiKey?: string;
}

export interface VideoProviderAdapter {
  id: VideoProviderId;
  label: string;
  model: string;
  startJob(params: {
    apiKey: string;
    prompt: string;
    aspectRatio: VideoAspectRatio;
    duration: string;
    resolution: VideoResolution;
    startFrame?: { data: string; mimeType: string };
  }): Promise<{ interactionId: string; status: VideoJobStatus; videoDataUrl?: string; videoMimeType?: string }>;
  pollJob(params: {
    apiKey: string;
    interactionId: string;
  }): Promise<{
    status: VideoJobStatus;
    statusMessage: string;
    videoDataUrl?: string;
    videoMimeType?: string;
    error?: string;
  }>;
}

const VALID_IMAGE_RATIOS = new Set<ImageAspectRatio>(['1:1', '16:9', '9:16', '4:3', '3:4']);
const VALID_VIDEO_RATIOS = new Set<VideoAspectRatio>(['16:9', '9:16']);
const VALID_VIDEO_RESOLUTIONS = new Set<VideoResolution>(['360p', '720p', '1080p']);
const VALID_VIDEO_DURATIONS = new Set<string>(['4s', '6s', '8s', '10s', '15s']);

export const IMAGE_STYLE_DIRECTIVES: Record<ImageStylePreset, string> = {
  auto: '',
  photorealistic:
    'Style direction: ultra-realistic editorial photography, natural physical lighting, accurate shadows, authentic lens depth-of-field, crisp micro-textures, true-to-life materials.',
  digital_art:
    'Style direction: high-craft museum-grade digital concept art, deliberate lighting hierarchy, rich atmospheric perspective, crisp silhouette readability, polished brushwork.',
  illustration:
    'Style direction: editorial illustration with expressive line craft, balanced visual hierarchy, intentional color harmony, clean figure-ground separation.',
  anime:
    'Style direction: theatrical anime key-frame artwork, crisp cel-shaded lighting, dynamic camera framing, rich background painting, luminous highlights.',
  poster_infographic:
    'Style direction: Swiss graphic design poster / infographic layout, crisp typographic hierarchy, strong grid alignment, clear visual callouts, high-contrast legibility.',
  diagram:
    'Style direction: clean educational technical diagram on a high-contrast background, crisp labeled components, clear directional flow, minimal clutter, textbook precision.',
  product_design:
    'Style direction: studio industrial product photography, softbox rim lighting, precision CNC/material finishes, clean cyclorama backdrop, flagship hardware aesthetic.',
  game_asset:
    'Style direction: production-ready game art asset, clear silhouette, rich PBR material textures, cohesive lighting, crisp edges suitable for game worlds.',
  logo_concept:
    'Style direction: iconic modern brand mark / logo concept, strong geometric simplicity, scalable negative space, clean centered presentation on neutral solid background.',
  architecture:
    'Style direction: architectural visualization, physically accurate daylight/golden-hour global illumination, realistic glass/concrete/timber textures, wide-angle tilt-shift lens.',
  character_concept:
    'Style direction: studio character concept art sheet, expressive costume materials, cohesive silhouette, dramatic three-point studio lighting, anatomically grounded proportions.',
};

export function composeStyledImagePrompt(
  rawPrompt: string,
  style: ImageStylePreset,
  hasReferenceImage: boolean
): string {
  const directive = IMAGE_STYLE_DIRECTIVES[style] || '';
  const refPrefix = hasReferenceImage
    ? 'Preserve key identity, composition, and visual continuity from the provided reference image while applying the requested transformation: '
    : '';
  return directive ? `${refPrefix}${rawPrompt}\n\n${directive}` : `${refPrefix}${rawPrompt}`;
}

const VIDEO_JOB_TTL_MS = 45 * 60 * 1000;
const videoJobs = new Map<string, StoredVideoJob>();

function pruneExpiredVideoJobs(): void {
  const now = Date.now();
  for (const [id, job] of videoJobs.entries()) {
    if (now - job.updatedAt > VIDEO_JOB_TTL_MS) {
      job.ephemeralApiKey = undefined;
      videoJobs.delete(id);
    }
  }
}

function createGeminiClient(apiKey: string, apiVersion?: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sanitizeProviderError(err: unknown, keyToRedact?: string): {
  status: number;
  code: MediaErrorResult['code'];
  message: string;
  requiresPaidKey: boolean;
} {
  let raw = err instanceof Error ? err.message : String(err || 'Provider request failed');
  if (keyToRedact && keyToRedact.length >= 8) {
    raw = raw.split(keyToRedact).join('[REDACTED]');
  }
  raw = raw.replace(/AIza[0-9A-Za-z\-_]{25,}/g, '[REDACTED]').replace(/sk-[0-9A-Za-z\-_]{20,}/g, '[REDACTED]');

  const lower = raw.toLowerCase();
  if (
    lower.includes('403') ||
    lower.includes('permission_denied') ||
    lower.includes('billing') ||
    lower.includes('paid') ||
    lower.includes('not enabled') ||
    lower.includes('not available on free') ||
    (lower.includes('404') && lower.includes('gemini-omni'))
  ) {
    return {
      status: 403,
      code: 'PAID_KEY_REQUIRED',
      message:
        'Photorealistic AI Image & MP4 Video generation requires a Paid Google AI Studio API Key (pay-as-you-go billing enabled). Connect a paid key in Settings, or use the built-in Vector Art & Cinematic Storyboard Studios immediately for free.',
      requiresPaidKey: true,
    };
  }
  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return {
      status: 429,
      code: 'PAID_KEY_REQUIRED',
      message:
        'Provider quota exceeded or paid tier required for this media model. Try again later or connect a billing-enabled personal API key.',
      requiresPaidKey: true,
    };
  }
  if (lower.includes('api_key_invalid') || lower.includes('invalid api key') || lower.includes('401')) {
    return {
      status: 401,
      code: 'PROVIDER_ERROR',
      message: 'The configured provider API key was rejected. Check your key in Settings and try again.',
      requiresPaidKey: false,
    };
  }
  return {
    status: 502,
    code: 'PROVIDER_ERROR',
    message: raw.slice(0, 280) || 'The media provider could not complete this request.',
    requiresPaidKey: false,
  };
}

function parseInlineImageDataUrl(dataUrl: string): { data: string; mimeType: string } | null {
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const data = match[2];
  // Max ~8MB base64 payload (~6MB binary image)
  if (data.length > 8_500_000) return null;
  return { data, mimeType };
}

export function getMediaCapabilities(): MediaCapabilitiesResponse {
  const serverGemini = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length >= 10);
  const serverOpenai = Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim().length >= 10);

  return {
    image: {
      geminiAvailable: serverGemini,
      openaiAvailable: serverOpenai,
      supportedProviders: [
        {
          id: 'gemini',
          label: 'Google Gemini Image',
          models: [
            {
              id: 'gemini-3.1-flash-lite-image',
              label: 'Gemini Flash Image (Fast)',
              tier: 'standard',
              note: 'Fast photorealistic & creative image generation + variations.',
            },
            {
              id: 'gemini-nano-banana-2.1',
              label: 'Gemini Nano Banana 2.1 (HD)',
              tier: 'hd',
              note: 'High-detail 1K image generation & editing.',
            },
          ],
          configuredOnServer: serverGemini,
          supportsByok: true,
          supportsVariations: true,
          costDisclosure:
            'Uses your personal Gemini API key when connected, or the server Gemini key. Paid Gemini image models may incur provider API usage charges.',
        },
        {
          id: 'openai',
          label: 'OpenAI gpt-image-1',
          models: [
            {
              id: 'gpt-image-1',
              label: 'OpenAI GPT Image 1',
              tier: 'hd',
              note: 'High-fidelity image generation via OpenAI Images API.',
            },
          ],
          configuredOnServer: serverOpenai,
          supportsByok: true,
          supportsVariations: false,
          costDisclosure:
            'Requires a personal OpenAI API key (or configured server OpenAI key). Billed directly by OpenAI according to your OpenAI API plan.',
        },
      ],
      aspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:4'],
    },
    video: {
      geminiOmniAvailable: serverGemini,
      supportedProviders: [
        {
          id: 'gemini-omni',
          label: 'Google Gemini Omni Flash Video',
          model: 'gemini-omni-1.2-flash',
          configuredOnServer: serverGemini,
          supportsByok: true,
          requiresExplicitCostConsent: true,
          aspectRatios: ['16:9', '9:16'],
          durations: ['4s', '6s', '8s', '10s', '15s'],
          resolutions: ['360p', '720p', '1080p'],
          costDisclosure:
            'Real AI video generation uses Google Gemini Omni Flash (gemini-omni-1.2-flash) via the Interactions API and requires a billing-enabled Gemini API key. Provider charges apply; requests are never submitted automatically without your explicit confirmation.',
        },
      ],
    },
  };
}

export async function generateRealImage(
  input: GenerateImageInput
): Promise<GenerateImageResult | MediaErrorResult> {
  const prompt = typeof input.prompt === 'string' ? input.prompt.trim() : '';
  if (prompt.length < 3 || prompt.length > 2000) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_PROMPT',
      error: 'Please enter an image description between 3 and 2,000 characters.',
    };
  }

  const provider: ImageProviderId = input.provider === 'openai' ? 'openai' : 'gemini';
  const quality: ImageQualityTier = input.quality === 'hd' ? 'hd' : 'standard';
  const aspectRatio: ImageAspectRatio = VALID_IMAGE_RATIOS.has(input.aspectRatio as ImageAspectRatio)
    ? (input.aspectRatio as ImageAspectRatio)
    : '1:1';
  const style: ImageStylePreset =
    typeof input.style === 'string' && Object.prototype.hasOwnProperty.call(IMAGE_STYLE_DIRECTIVES, input.style)
      ? (input.style as ImageStylePreset)
      : 'auto';

  let parsedSource: { data: string; mimeType: string } | null = null;
  if (typeof input.sourceImageDataUrl === 'string' && input.sourceImageDataUrl.trim()) {
    parsedSource = parseInlineImageDataUrl(input.sourceImageDataUrl.trim());
    if (!parsedSource) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_IMAGE',
        error: 'Reference image must be a valid PNG, JPEG, or WebP under 6 MB.',
      };
    }
  }

  const styledPrompt = composeStyledImagePrompt(prompt, style, Boolean(parsedSource));

  if (provider === 'openai') {
    const personalKey = typeof input.userOpenaiKey === 'string' ? input.userOpenaiKey.trim() : '';
    const serverKey = (process.env.OPENAI_API_KEY || '').trim();
    const apiKey = personalKey || serverKey;
    const keySource = personalKey ? 'personal_byok' : 'server_configured';

    if (!apiKey) {
      return {
        ok: false,
        status: 503,
        code: 'PROVIDER_NOT_CONFIGURED',
        provider: 'openai',
        error: 'OpenAI image generation is not configured yet.',
        setupHint:
          'Connect your personal OpenAI API key in Settings (or configure OPENAI_API_KEY on the server), or switch to Google Gemini Image.',
      };
    }

    const sizeMap: Record<ImageAspectRatio, string> = {
      '1:1': '1024x1024',
      '16:9': '1536x1024',
      '4:3': '1536x1024',
      '9:16': '1024x1536',
      '3:4': '1024x1536',
    };

    try {
      const resp = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-image-1',
          prompt: styledPrompt,
          size: sizeMap[aspectRatio] || '1024x1024',
          quality: quality === 'hd' ? 'high' : 'medium',
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        data?: Array<{ b64_json?: string; revised_prompt?: string }>;
        error?: { message?: string };
      };
      if (!resp.ok) {
        const mapped = sanitizeProviderError(new Error(data.error?.message || `OpenAI HTTP ${resp.status}`), apiKey);
        return {
          ok: false,
          status: mapped.status,
          code: mapped.code,
          provider: 'openai',
          error: mapped.message,
          requiresPaidKey: mapped.requiresPaidKey,
        };
      }
      const b64 = data.data?.[0]?.b64_json;
      if (!b64) {
        return {
          ok: false,
          status: 502,
          code: 'PROVIDER_ERROR',
          provider: 'openai',
          error: 'OpenAI returned a response without image bytes. Please retry.',
        };
      }
      return {
        ok: true,
        provider: 'openai',
        model: 'gpt-image-1',
        keySource,
        aspectRatio,
        style,
        mimeType: 'image/png',
        imageDataUrl: `data:image/png;base64,${b64}`,
        caption: data.data?.[0]?.revised_prompt,
        createdAt: Date.now(),
      };
    } catch (err) {
      const mapped = sanitizeProviderError(err, apiKey);
      return {
        ok: false,
        status: mapped.status,
        code: mapped.code,
        provider: 'openai',
        error: mapped.message,
        requiresPaidKey: mapped.requiresPaidKey,
      };
    }
  }

  // Google Gemini Image Generation / Variation (`gemini-3.1-flash-lite-image` or `gemini-nano-banana-2.1`)
  const personalKey = typeof input.userGeminiKey === 'string' ? input.userGeminiKey.trim() : '';
  const serverKey = (process.env.GEMINI_API_KEY || '').trim();
  const apiKey = personalKey || serverKey;
  const keySource = personalKey ? 'personal_byok' : 'server_configured';

  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      code: 'PROVIDER_NOT_CONFIGURED',
      provider: 'gemini',
      error: 'No Gemini API key is configured for image generation.',
      setupHint:
        'Connect your personal Gemini API key in Settings (or configure GEMINI_API_KEY on the server) to generate images.',
    };
  }

  const model = quality === 'hd' ? 'gemini-nano-banana-2.1' : 'gemini-3.1-flash-lite-image';
  const ai = createGeminiClient(apiKey);

  try {
    const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [];
    if (parsedSource) {
      parts.push({
        inlineData: {
          data: parsedSource.data,
          mimeType: parsedSource.mimeType,
        },
      });
    }
    parts.push({ text: styledPrompt });

    const response = await ai.models.generateContent({
      model,
      contents: { parts },
      config: {
        imageConfig:
          model === 'gemini-nano-banana-2.1'
            ? { aspectRatio, imageSize: '1K' }
            : { aspectRatio },
      },
    });

    let imageDataUrl = '';
    let mimeType = 'image/png';
    let caption = '';

    for (const part of response.candidates?.[0]?.content?.parts ?? []) {
      if (part.inlineData?.data) {
        mimeType = part.inlineData.mimeType || 'image/png';
        imageDataUrl = `data:${mimeType};base64,${part.inlineData.data}`;
      } else if (part.text) {
        caption += part.text;
      }
    }

    if (!imageDataUrl) {
      return {
        ok: false,
        status: 502,
        code: 'PROVIDER_ERROR',
        provider: 'gemini',
        error:
          'The image model returned text without an image (it may have been blocked by safety filters or unsupported by the active key tier). Try refining your prompt.',
      };
    }

    return {
      ok: true,
      provider: 'gemini',
      model,
      keySource,
      aspectRatio,
      style,
      imageDataUrl,
      mimeType,
      caption: caption.trim() || undefined,
      createdAt: Date.now(),
    };
  } catch (err) {
    const mapped = sanitizeProviderError(err, apiKey);
    return {
      ok: false,
      status: mapped.status,
      code: mapped.code,
      provider: 'gemini',
      error: mapped.message,
      requiresPaidKey: mapped.requiresPaidKey,
      setupHint: mapped.requiresPaidKey
        ? 'Connect a billing-enabled Gemini API key in Settings > API Key to run paid image models.'
        : undefined,
    };
  }
}

const geminiOmniVideoAdapter: VideoProviderAdapter = {
  id: 'gemini-omni',
  label: 'Google Gemini Omni Flash Video',
  model: 'gemini-omni-1.2-flash',
  async startJob({ apiKey, prompt, aspectRatio, duration, resolution, startFrame }) {
    const ai = createGeminiClient(apiKey, 'v1beta');
    const inputPayload = startFrame
      ? [
          {
            type: 'image' as const,
            mime_type: startFrame.mimeType,
            data: startFrame.data,
          },
          {
            type: 'text' as const,
            text: prompt,
          },
        ]
      : prompt;

    // Call Gemini Omni Flash strictly via ai.interactions.create (background async operation)
    const interaction = await (ai.interactions as unknown as {
      create: (req: Record<string, unknown>, opts?: Record<string, unknown>) => Promise<{
        id: string;
        status?: string;
        output_video?: { data?: string; uri?: string; mime_type?: string } | null;
      }>;
    }).create(
      {
        model: 'gemini-omni-1.2-flash',
        input: inputPayload,
        background: true,
        store: true,
        stream: false,
        response_format: {
          type: 'video',
          aspect_ratio: aspectRatio,
          duration,
          resolution,
        },
      },
      { timeout: 60000 }
    );

    const videoPart = interaction.output_video;
    if (videoPart?.data) {
      const mime = videoPart.mime_type || 'video/mp4';
      return {
        interactionId: interaction.id,
        status: 'completed',
        videoDataUrl: `data:${mime};base64,${videoPart.data}`,
        videoMimeType: mime,
      };
    }

    const rawStatus = String(interaction.status || 'in_progress').toLowerCase();
    const mappedStatus: VideoJobStatus =
      rawStatus === 'failed' || rawStatus === 'cancelled'
        ? 'failed'
        : rawStatus === 'completed'
        ? 'completed'
        : rawStatus === 'queued'
        ? 'queued'
        : 'in_progress';

    return {
      interactionId: interaction.id,
      status: mappedStatus,
    };
  },

  async pollJob({ apiKey, interactionId }) {
    const ai = createGeminiClient(apiKey, 'v1beta');
    const interaction = await (ai.interactions as unknown as {
      get: (id: string) => Promise<{
        id: string;
        status?: string;
        error?: { message?: string };
        output_video?: { data?: string; uri?: string; mime_type?: string } | null;
      }>;
    }).get(interactionId);

    const rawStatus = String(interaction.status || 'in_progress').toLowerCase();
    if (rawStatus === 'failed' || rawStatus === 'cancelled') {
      return {
        status: 'failed',
        statusMessage: 'Video generation failed on provider.',
        error: interaction.error?.message || 'The video provider could not complete this job.',
      };
    }

    const videoPart = interaction.output_video;
    if (rawStatus === 'completed' || videoPart?.data) {
      if (videoPart?.data) {
        const mime = videoPart.mime_type || 'video/mp4';
        return {
          status: 'completed',
          statusMessage: 'Video ready from Gemini Omni Flash.',
          videoDataUrl: `data:${mime};base64,${videoPart.data}`,
          videoMimeType: mime,
        };
      }
      return {
        status: 'failed',
        statusMessage: 'Provider completed without returning playable video data.',
        error: 'The provider marked the job complete but returned no video bytes. Please retry.',
      };
    }

    return {
      status: rawStatus === 'queued' ? 'queued' : 'in_progress',
      statusMessage:
        rawStatus === 'queued'
          ? 'Queued on Google Gemini Omni Flash...'
          : 'Rendering video on Google Gemini Omni Flash...',
    };
  },
};

const VIDEO_PROVIDERS: Record<VideoProviderId, VideoProviderAdapter> = {
  'gemini-omni': geminiOmniVideoAdapter,
};

function toPublicVideoJob(job: StoredVideoJob): VideoJobPublicState {
  return {
    jobId: job.jobId,
    provider: job.provider,
    model: job.model,
    keySource: job.keySource,
    prompt: job.prompt,
    aspectRatio: job.aspectRatio,
    duration: job.duration,
    resolution: job.resolution,
    status: job.status,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    statusMessage: job.statusMessage,
    videoDataUrl: job.videoDataUrl,
    videoMimeType: job.videoMimeType,
    error: job.error,
  };
}

export async function startRealVideoJob(input: {
  prompt: string;
  provider?: VideoProviderId;
  aspectRatio?: VideoAspectRatio;
  duration?: string;
  resolution?: VideoResolution;
  startFrameDataUrl?: string;
  confirmProviderCost?: boolean;
  userGeminiKey?: string;
  ownerScope: string;
}): Promise<{ ok: true; job: VideoJobPublicState } | MediaErrorResult> {
  pruneExpiredVideoJobs();

  const prompt = typeof input.prompt === 'string' ? input.prompt.trim() : '';
  if (prompt.length < 4 || prompt.length > 2000) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_PROMPT',
      error: 'Please enter a video prompt between 4 and 2,000 characters.',
    };
  }

  // Never automatically consume paid video API credits without explicit user confirmation
  if (input.confirmProviderCost !== true) {
    return {
      ok: false,
      status: 400,
      code: 'COST_CONSENT_REQUIRED',
      error:
        'Video generation requires explicit confirmation of provider API usage/billing before submitting.',
    };
  }

  const providerId: VideoProviderId = 'gemini-omni';
  const adapter = VIDEO_PROVIDERS[providerId];
  const aspectRatio: VideoAspectRatio = VALID_VIDEO_RATIOS.has(input.aspectRatio as VideoAspectRatio)
    ? (input.aspectRatio as VideoAspectRatio)
    : '16:9';
  const duration = VALID_VIDEO_DURATIONS.has(String(input.duration || ''))
    ? String(input.duration)
    : '6s';
  const resolution: VideoResolution = VALID_VIDEO_RESOLUTIONS.has(input.resolution as VideoResolution)
    ? (input.resolution as VideoResolution)
    : '720p';

  let startFrame: { data: string; mimeType: string } | undefined;
  if (typeof input.startFrameDataUrl === 'string' && input.startFrameDataUrl.trim()) {
    const parsed = parseInlineImageDataUrl(input.startFrameDataUrl.trim());
    if (!parsed) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_IMAGE',
        error: 'Starting frame image must be a valid PNG, JPEG, or WebP under 6 MB.',
      };
    }
    startFrame = parsed;
  }

  const personalKey = typeof input.userGeminiKey === 'string' ? input.userGeminiKey.trim() : '';
  const serverKey = (process.env.GEMINI_API_KEY || '').trim();
  const apiKey = personalKey || serverKey;
  const keySource = personalKey ? 'personal_byok' : 'server_configured';

  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      code: 'PROVIDER_NOT_CONFIGURED',
      provider: providerId,
      error: 'No Gemini API key is configured for AI video generation.',
      setupHint:
        'Connect a billing-enabled personal Gemini API key in Settings (or configure GEMINI_API_KEY on the server) to generate videos with Gemini Omni Flash.',
    };
  }

  try {
    const started = await adapter.startJob({
      apiKey,
      prompt,
      aspectRatio,
      duration,
      resolution,
      startFrame,
    });

    const jobId = `vid_${crypto.randomBytes(12).toString('hex')}`;
    const now = Date.now();
    const stored: StoredVideoJob = {
      jobId,
      provider: providerId,
      model: adapter.model,
      keySource,
      prompt,
      aspectRatio,
      duration,
      resolution,
      status: started.status,
      createdAt: now,
      updatedAt: now,
      statusMessage:
        started.status === 'completed'
          ? 'Video ready from Gemini Omni Flash.'
          : 'Submitted to Google Gemini Omni Flash — awaiting provider rendering...',
      videoDataUrl: started.videoDataUrl,
      videoMimeType: started.videoMimeType,
      ownerScope: input.ownerScope,
      interactionId: started.interactionId,
      ephemeralApiKey:
        started.status === 'completed' || started.status === 'failed'
          ? undefined
          : personalKey || undefined,
    };

    videoJobs.set(jobId, stored);
    return { ok: true, job: toPublicVideoJob(stored) };
  } catch (err) {
    const mapped = sanitizeProviderError(err, apiKey);
    return {
      ok: false,
      status: mapped.status,
      code: mapped.code,
      provider: providerId,
      error: mapped.message,
      requiresPaidKey: mapped.requiresPaidKey,
      setupHint: mapped.requiresPaidKey
        ? 'Real video generation (gemini-omni-1.2-flash) requires a billing-enabled Gemini API key.'
        : undefined,
    };
  }
}

export async function pollRealVideoJob(input: {
  jobId: string;
  ownerScope: string;
  userGeminiKey?: string;
}): Promise<{ ok: true; job: VideoJobPublicState } | MediaErrorResult> {
  pruneExpiredVideoJobs();
  const job = videoJobs.get(input.jobId);
  if (!job) {
    return {
      ok: false,
      status: 404,
      code: 'JOB_NOT_FOUND',
      error: 'Video generation job not found or expired.',
    };
  }
  if (job.ownerScope !== input.ownerScope) {
    return {
      ok: false,
      status: 403,
      code: 'FORBIDDEN',
      error: 'You do not have access to this video generation job.',
    };
  }

  if (job.status === 'completed' || job.status === 'failed') {
    return { ok: true, job: toPublicVideoJob(job) };
  }

  const adapter = VIDEO_PROVIDERS[job.provider];
  const apiKey =
    (typeof input.userGeminiKey === 'string' && input.userGeminiKey.trim()) ||
    job.ephemeralApiKey ||
    (process.env.GEMINI_API_KEY || '').trim();

  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      code: 'PROVIDER_NOT_CONFIGURED',
      error: 'Provider key is unavailable to poll this video job.',
    };
  }

  try {
    const polled = await adapter.pollJob({
      apiKey,
      interactionId: job.interactionId,
    });
    job.status = polled.status;
    job.statusMessage = polled.statusMessage;
    job.updatedAt = Date.now();
    if (polled.videoDataUrl) {
      job.videoDataUrl = polled.videoDataUrl;
      job.videoMimeType = polled.videoMimeType;
    }
    if (polled.error) {
      job.error = polled.error;
    }
    if (job.status === 'completed' || job.status === 'failed') {
      job.ephemeralApiKey = undefined;
    }
    return { ok: true, job: toPublicVideoJob(job) };
  } catch (err) {
    const mapped = sanitizeProviderError(err, apiKey);
    return {
      ok: false,
      status: mapped.status,
      code: mapped.code,
      provider: job.provider,
      error: mapped.message,
      requiresPaidKey: mapped.requiresPaidKey,
    };
  }
}

/**
 * Generates a structured, scene-by-scene AI video production plan (camera movement,
 * subject action, lighting, audio cues, reference frame prompt, and provider-ready video prompt)
 * using Gemini 4 Hydrogen with strict JSON schema output.
 */
export async function generateVideoProductionPlan(input: {
  prompt: string;
  aspectRatio?: VideoAspectRatio;
  sceneCount?: number;
  visualStyle?: string;
  userGeminiKey?: string;
}): Promise<VideoProductionPlanResult | MediaErrorResult> {
  const prompt = typeof input.prompt === 'string' ? input.prompt.trim() : '';
  if (prompt.length < 4 || prompt.length > 2000) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_PROMPT',
      error: 'Please enter a video concept between 4 and 2,000 characters.',
    };
  }

  const aspectRatio: VideoAspectRatio = VALID_VIDEO_RATIOS.has(input.aspectRatio as VideoAspectRatio)
    ? (input.aspectRatio as VideoAspectRatio)
    : '16:9';
  const sceneCount = Math.min(6, Math.max(2, Math.round(Number(input.sceneCount) || 4)));
  const styleHint =
    typeof input.visualStyle === 'string' && input.visualStyle.trim()
      ? input.visualStyle.trim().slice(0, 120)
      : 'cinematic film-grade realism';

  const personalKey = typeof input.userGeminiKey === 'string' ? input.userGeminiKey.trim() : '';
  const serverKey = (process.env.GEMINI_API_KEY || '').trim();
  const apiKey = personalKey || serverKey;
  const keySource = personalKey ? 'personal_byok' : 'server_configured';

  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      code: 'PROVIDER_NOT_CONFIGURED',
      provider: 'gemini',
      error: 'No Gemini API key is configured for AI Video Production Planning.',
      setupHint: 'Connect a personal Gemini API key in Settings (or configure GEMINI_API_KEY on the server).',
    };
  }

  const model = 'gemini-4-hydrogen';
  const ai = createGeminiClient(apiKey);

  try {
    const response = await ai.models.generateContent({
      model,
      contents: `Create a cohesive, production-ready ${sceneCount}-scene video production plan for the following concept:

Concept: ${prompt}
Target Aspect Ratio: ${aspectRatio}
Visual Style: ${styleHint}

Requirements:
- Keep strict visual, lighting, character, and wardrobe/object continuity across all ${sceneCount} scenes.
- Every scene must specify exact camera movement, subject action, lighting, environment, sound/audio cue, a concise still reference-frame prompt (for image generation), and a rich video-generation prompt (for Gemini Omni Flash or Flow video).
- Keep each scene duration between 4 and 8 seconds.`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            logline: { type: Type.STRING },
            visualStyle: { type: Type.STRING },
            colorPalette: { type: Type.STRING },
            scenes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  sceneNumber: { type: Type.INTEGER },
                  title: { type: Type.STRING },
                  durationSec: { type: Type.INTEGER },
                  cameraMove: { type: Type.STRING },
                  subjectAction: { type: Type.STRING },
                  lighting: { type: Type.STRING },
                  environment: { type: Type.STRING },
                  audioCue: { type: Type.STRING },
                  referenceFramePrompt: { type: Type.STRING },
                  videoPrompt: { type: Type.STRING },
                },
                required: [
                  'sceneNumber',
                  'title',
                  'durationSec',
                  'cameraMove',
                  'subjectAction',
                  'lighting',
                  'environment',
                  'audioCue',
                  'referenceFramePrompt',
                  'videoPrompt',
                ],
              },
            },
          },
          required: ['title', 'logline', 'visualStyle', 'colorPalette', 'scenes'],
        },
      },
    });

    const rawText = (response.text || '').trim();
    const parsed = JSON.parse(rawText) as {
      title?: string;
      logline?: string;
      visualStyle?: string;
      colorPalette?: string;
      scenes?: VideoProductionScene[];
    };

    const scenes: VideoProductionScene[] = Array.isArray(parsed.scenes)
      ? parsed.scenes.slice(0, 6).map((s, idx) => ({
          sceneNumber: Number(s.sceneNumber) || idx + 1,
          title: String(s.title || `Scene ${idx + 1}`).slice(0, 120),
          durationSec: Math.min(10, Math.max(4, Math.round(Number(s.durationSec) || 6))),
          cameraMove: String(s.cameraMove || 'Slow cinematic dolly forward').slice(0, 220),
          subjectAction: String(s.subjectAction || '').slice(0, 320),
          lighting: String(s.lighting || '').slice(0, 220),
          environment: String(s.environment || '').slice(0, 240),
          audioCue: String(s.audioCue || '').slice(0, 220),
          referenceFramePrompt: String(s.referenceFramePrompt || prompt).slice(0, 600),
          videoPrompt: String(s.videoPrompt || prompt).slice(0, 800),
        }))
      : [];

    if (scenes.length === 0) {
      return {
        ok: false,
        status: 502,
        code: 'PROVIDER_ERROR',
        provider: 'gemini',
        error: 'The planner returned an empty scene list. Please try rephrasing your video concept.',
      };
    }

    const totalDurationSec = scenes.reduce((sum, s) => sum + s.durationSec, 0);

    return {
      ok: true,
      provider: 'gemini',
      model,
      keySource,
      title: String(parsed.title || 'Untitled Video Production').slice(0, 120),
      logline: String(parsed.logline || prompt).slice(0, 360),
      visualStyle: String(parsed.visualStyle || styleHint).slice(0, 180),
      colorPalette: String(parsed.colorPalette || 'Cinematic balanced grade').slice(0, 180),
      aspectRatio,
      totalDurationSec,
      scenes,
      createdAt: Date.now(),
    };
  } catch (err) {
    const mapped = sanitizeProviderError(err, apiKey);
    return {
      ok: false,
      status: mapped.status,
      code: mapped.code,
      provider: 'gemini',
      error: mapped.message,
      requiresPaidKey: mapped.requiresPaidKey,
    };
  }
}
