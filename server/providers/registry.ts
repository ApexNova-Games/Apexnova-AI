import type { AIProviderId, ModelDefinition, ProviderStatus } from '../../src/types/apex.ts';
import { GeminiProvider } from './geminiProvider.ts';
import { OpenAIProvider } from './externalProviders.ts';
import { isOpenRouterModelId, OpenRouterProvider } from './openRouterProvider.ts';
import type { AIProviderAdapter } from './types.ts';

export const openRouterProvider = new OpenRouterProvider();
export const geminiProvider = new GeminiProvider();
export const openaiProvider = new OpenAIProvider();

// OpenRouter is the Primary AI Engine; Gemini and OpenAI remain independent providers.
const providers: AIProviderAdapter[] = [openRouterProvider, geminiProvider, openaiProvider];

export function getAllProviderStatuses(isOwner = false): ProviderStatus[] {
  return providers.map((p) => {
    const status = p.getStatus();
    if (!isOwner && status.ownerModeAvailable) {
      // Never expose owner-only configuration details to non-owners
      return { ...status, ownerModeAvailable: false };
    }
    return status;
  });
}

export function getAllModels(includeOwnerModels = false): ModelDefinition[] {
  return [
    ...openRouterProvider.getModels(includeOwnerModels),
    ...geminiProvider.getModels(),
    ...openaiProvider.getModels(),
  ];
}

/**
 * Central provider resolver — NEVER silently switches providers.
 * Respects explicit preferredProvider when provided, or resolves strictly by model ID prefix.
 */
export function resolveProviderForModel(
  modelId: string,
  preferredProvider?: AIProviderId
): AIProviderAdapter {
  const cleanModel = (modelId || '').trim();

  if (preferredProvider === 'openrouter') return openRouterProvider;
  if (preferredProvider === 'openai') return openaiProvider;
  if (preferredProvider === 'apexnova') return geminiProvider;

  if (isOpenRouterModelId(cleanModel)) {
    return openRouterProvider;
  }
  for (const provider of providers) {
    if (provider.getModels().some((m) => m.id === cleanModel)) {
      return provider;
    }
  }
  if (cleanModel.startsWith('gpt-') || cleanModel.startsWith('o3') || cleanModel.startsWith('o1')) {
    return openaiProvider;
  }
  if (cleanModel.startsWith('apexnova-') || cleanModel.startsWith('gemini-')) {
    return geminiProvider;
  }
  // Default primary provider is OpenRouter
  return openRouterProvider;
}
