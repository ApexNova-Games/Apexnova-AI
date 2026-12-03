import type { ModelDefinition, ProviderStatus } from '../../src/types/apex.ts';
import { GeminiProvider } from './geminiProvider.ts';
import { OpenAIProvider } from './externalProviders.ts';
import type { AIProviderAdapter } from './types.ts';

export const geminiProvider = new GeminiProvider();
export const openaiProvider = new OpenAIProvider();

const providers: AIProviderAdapter[] = [geminiProvider, openaiProvider];

export function getAllProviderStatuses(): ProviderStatus[] {
  return providers.map((p) => p.getStatus());
}

export function getAllModels(): ModelDefinition[] {
  return providers.flatMap((p) => p.getModels());
}

export function resolveProviderForModel(modelId: string): AIProviderAdapter {
  for (const provider of providers) {
    if (provider.getModels().some((m) => m.id === modelId)) {
      return provider;
    }
  }
  return geminiProvider;
}
