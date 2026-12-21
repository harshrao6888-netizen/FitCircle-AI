import type { Config } from '../../../config/env';
import type { AIProvider } from './AIProvider';
import { MockAIProvider } from './MockAIProvider';
import { OpenAIProvider } from './OpenAIProvider';

/**
 * Provider chosen by AI_PROVIDER. Returns null when OpenAI is selected but not configured:
 * the AI endpoints then answer AI_UNAVAILABLE while the rest of the API works normally.
 */
export function createAIProvider(ai: Config['ai']): AIProvider | null {
  if (ai.provider === 'mock') return new MockAIProvider();
  if (!ai.openaiApiKey || !ai.openaiModel) return null;
  return new OpenAIProvider(ai.openaiApiKey, ai.openaiModel);
}

export type { AIProvider } from './AIProvider';
