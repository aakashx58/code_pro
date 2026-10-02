export interface Model {
  id: string;
  name: string;
  contextWindow?: number;
  supportsVision?: boolean;
  supportsTools?: boolean;
}

export interface ModelParameterPreset {
  name: 'low' | 'medium' | 'high' | 'custom';
  temperature: number;
  maxTokens: number;
  topP: number;
  presencePenalty?: number;
  frequencyPenalty?: number;
}

export const DEFAULT_PRESETS: Record<ModelParameterPreset['name'], ModelParameterPreset> = {
  low: { name: 'low', temperature: 0.3, maxTokens: 1024, topP: 0.9 },
  medium: { name: 'medium', temperature: 0.7, maxTokens: 2048, topP: 0.95 },
  high: { name: 'high', temperature: 1.0, maxTokens: 4096, topP: 1.0 },
  custom: { name: 'custom', temperature: 0.7, maxTokens: 2048, topP: 0.95 },
};

export interface ModelParameterSettings {
  modelId: string;
  providerId: string;
  preset: ModelParameterPreset['name'];
  customParams?: ModelParameterPreset;
}

export interface ProviderConfig {
  id: string;
  name: string;
  baseUrl: string;
  authHeader: string;
  models: Model[];
  defaultModel: string;
  testEndpoint: string;
  headers?: Record<string, string>;
}

export const BUILTIN_PROVIDERS: Record<string, ProviderConfig> = {
  openai: {
    id: 'openai',
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    authHeader: 'Authorization: Bearer {token}',
    testEndpoint: '/models',
    models: [
      { id: 'gpt-4o', name: 'GPT-4o', contextWindow: 128000, supportsVision: true, supportsTools: true },
      { id: 'gpt-4o-mini', name: 'GPT-4o Mini', contextWindow: 128000, supportsVision: true, supportsTools: true },
      { id: 'gpt-4-turbo', name: 'GPT-4 Turbo', contextWindow: 128000, supportsVision: true, supportsTools: true },
      { id: 'gpt-4', name: 'GPT-4', contextWindow: 8192, supportsTools: true },
      { id: 'gpt-3.5-turbo', name: 'GPT-3.5 Turbo', contextWindow: 16385, supportsTools: true },
    ],
    defaultModel: 'gpt-4o',
  },
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    authHeader: 'x-api-key: {token}',
    testEndpoint: '/models',
    headers: { 'anthropic-version': '2023-06-01' },
    models: [
      { id: 'claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet', contextWindow: 200000, supportsVision: true, supportsTools: true },
      { id: 'claude-3-5-haiku-20241022', name: 'Claude 3.5 Haiku', contextWindow: 200000, supportsVision: true, supportsTools: true },
      { id: 'claude-3-opus-20240229', name: 'Claude 3 Opus', contextWindow: 200000, supportsVision: true, supportsTools: true },
      { id: 'claude-3-haiku-20240307', name: 'Claude 3 Haiku', contextWindow: 200000, supportsVision: true },
    ],
    defaultModel: 'claude-3-5-sonnet-20241022',
  },
  google: {
    id: 'google',
    name: 'Google (Gemini)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    authHeader: 'x-goog-api-key: {token}',
    testEndpoint: '/models',
    models: [
      { id: 'gemini-1.5-pro', name: 'Gemini 1.5 Pro', contextWindow: 2000000, supportsVision: true, supportsTools: true },
      { id: 'gemini-1.5-flash', name: 'Gemini 1.5 Flash', contextWindow: 1000000, supportsVision: true, supportsTools: true },
      { id: 'gemini-1.0-pro', name: 'Gemini 1.0 Pro', contextWindow: 32768, supportsTools: true },
    ],
    defaultModel: 'gemini-1.5-pro',
  },
  groq: {
    id: 'groq',
    name: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    authHeader: 'Authorization: Bearer {token}',
    testEndpoint: '/models',
    models: [
      { id: 'llama-3.1-70b-versatile', name: 'Llama 3.1 70B', contextWindow: 131072, supportsTools: true },
      { id: 'llama-3.1-8b-instant', name: 'Llama 3.1 8B Instant', contextWindow: 131072, supportsTools: true },
      { id: 'mixtral-8x7b-32768', name: 'Mixtral 8x7B', contextWindow: 32768, supportsTools: true },
      { id: 'gemma2-9b-it', name: 'Gemma 2 9B', contextWindow: 8192 },
    ],
    defaultModel: 'llama-3.1-70b-versatile',
  },
  ollama: {
    id: 'ollama',
    name: 'Ollama (Local)',
    baseUrl: 'http://localhost:11434/v1',
    authHeader: 'Authorization: Bearer {token}',
    testEndpoint: '/models',
    models: [
      { id: 'llama3.1', name: 'Llama 3.1', contextWindow: 131072 },
      { id: 'llama3.2', name: 'Llama 3.2', contextWindow: 131072 },
      { id: 'mistral', name: 'Mistral', contextWindow: 32768 },
      { id: 'codellama', name: 'Code Llama', contextWindow: 16384 },
      { id: 'gemma2', name: 'Gemma 2', contextWindow: 8192 },
    ],
    defaultModel: 'llama3.1',
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    authHeader: 'Authorization: Bearer {token}',
    testEndpoint: '/models',
    headers: { 'HTTP-Referer': 'https://github.com', 'X-Title': 'VS Code API Token Manager' },
    models: [
      { id: 'openai/gpt-4o', name: 'GPT-4o (via OpenRouter)', contextWindow: 128000, supportsVision: true, supportsTools: true },
      { id: 'anthropic/claude-3.5-sonnet', name: 'Claude 3.5 Sonnet (via OpenRouter)', contextWindow: 200000, supportsVision: true, supportsTools: true },
      { id: 'google/gemini-pro-1.5', name: 'Gemini 1.5 Pro (via OpenRouter)', contextWindow: 2000000, supportsVision: true, supportsTools: true },
      { id: 'meta-llama/llama-3.1-405b', name: 'Llama 3.1 405B (via OpenRouter)', contextWindow: 131072, supportsTools: true },
    ],
    defaultModel: 'openai/gpt-4o',
  },
  nvidia: {
    id: 'nvidia',
    name: 'NVIDIA',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    authHeader: 'Authorization: Bearer {token}',
    testEndpoint: '/models',
    models: [
      { id: 'nvidia/nemotron-3-ultra', name: 'Nemotron 3 Ultra', contextWindow: 4096, supportsTools: true },
      { id: 'nvidia/llama-3.1-nemotron-70b-instruct', name: 'Nemotron 70B Instruct', contextWindow: 131072, supportsTools: true },
      { id: 'nvidia/nemotron-4-340b-instruct', name: 'Nemotron 4 340B Instruct', contextWindow: 16384, supportsTools: true },
      { id: 'meta/llama-3.1-405b-instruct', name: 'Llama 3.1 405B (NVIDIA)', contextWindow: 131072, supportsTools: true },
      { id: 'meta/llama-3.1-70b-instruct', name: 'Llama 3.1 70B (NVIDIA)', contextWindow: 131072, supportsTools: true },
      { id: 'mistralai/mixtral-8x7b-instruct-v0.1', name: 'Mixtral 8x7B (NVIDIA)', contextWindow: 32768, supportsTools: true },
    ],
    defaultModel: 'nvidia/nemotron-3-ultra',
  },
};

export function getProvider(id: string): ProviderConfig | undefined {
  return BUILTIN_PROVIDERS[id];
}

export function getAllProviders(): ProviderConfig[] {
  return Object.values(BUILTIN_PROVIDERS);
}

export function getProviderIds(): string[] {
  return Object.keys(BUILTIN_PROVIDERS);
}