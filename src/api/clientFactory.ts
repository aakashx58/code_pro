import * as vscode from 'vscode';
import { ProviderConfig, Model } from '../config/providers';
import { TokenManager } from '../services/tokenManager';
import { ProviderManager } from '../services/providerManager';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | ChatContent[];
  name?: string;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
}

export interface ChatContent {
  type: 'text' | 'image_url';
  text?: string;
  image_url?: { url: string; detail?: 'low' | 'high' | 'auto' };
}

export interface ToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

export interface ChatCompletionRequest {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  stream?: boolean;
  tools?: Tool[];
  tool_choice?: 'auto' | 'none' | { type: 'function'; function: { name: string } };
}

export interface Tool {
  type: 'function';
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export interface ChatCompletionResponse {
  id: string;
  object: 'chat.completion';
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: ChatMessage;
    finish_reason: 'stop' | 'length' | 'tool_calls' | 'content_filter';
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

export interface ChatCompletionChunk {
  id: string;
  object: 'chat.completion.chunk';
  created: number;
  model: string;
  choices: Array<{
    index: number;
    delta: { role?: string; content?: string; tool_calls?: ToolCall[] };
    finish_reason: 'stop' | 'length' | 'tool_calls' | 'content_filter' | null;
  }>;
}

export interface ModelsResponse {
  object: 'list';
  data: Array<{ id: string; object: 'model'; created: number; owned_by: string }>;
}

export class ApiClient {
  private readonly provider: ProviderConfig;
  private readonly tokenManager: TokenManager;

  constructor(provider: ProviderConfig, tokenManager: TokenManager) {
    this.provider = provider;
    this.tokenManager = tokenManager;
  }

  private async buildHeaders(): Promise<Record<string, string>> {
    const token = await this.tokenManager.getToken(this.provider.id);
    if (!token) {
      throw new Error(`No API token for ${this.provider.name}. Run "Set API Token" first.`);
    }

    const authHeader = this.provider.authHeader.replace('{token}', token);
    const [key, ...valueParts] = authHeader.split(':');
    const value = valueParts.join(':').trim();

    const headers: Record<string, string> = {
      [key.trim()]: value,
      'Content-Type': 'application/json',
    };

    if (this.provider.headers) {
      Object.assign(headers, this.provider.headers);
    }

    return headers;
  }

  private getUrl(endpoint: string): string {
    return `${this.provider.baseUrl.replace(/\/$/, '')}${endpoint}`;
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const headers = await this.buildHeaders();
    const response = await fetch(this.getUrl(endpoint), {
      ...options,
      headers: { ...headers, ...options.headers },
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'Unknown error');
      if (response.status === 401) {
        throw new Error(`Invalid or expired API token for ${this.provider.name}.`);
      }
      if (response.status === 429) {
        throw new Error(`Rate limited by ${this.provider.name}. Please wait.`);
      }
      throw new Error(`${this.provider.name} API error (${response.status}): ${errorText}`);
    }

    return response.json() as Promise<T>;
  }

  async getModels(): Promise<ModelsResponse> {
    return this.request<ModelsResponse>(this.provider.testEndpoint, { method: 'GET' });
  }

  async chatCompletion(request: ChatCompletionRequest): Promise<ChatCompletionResponse> {
    return this.request<ChatCompletionResponse>('/chat/completions', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  }

  async *streamChatCompletion(request: ChatCompletionRequest): AsyncGenerator<ChatCompletionChunk> {
    const headers = await this.buildHeaders();
    const response = await fetch(this.getUrl('/chat/completions'), {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...request, stream: true }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'Unknown error');
      throw new Error(`${this.provider.name} API error (${response.status}): ${errorText}`);
    }

    const reader = response.body?.getReader();
    if (!reader) throw new Error('No response body');

    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed === 'data: [DONE]') continue;
        if (trimmed.startsWith('data: ')) {
          try {
            yield JSON.parse(trimmed.slice(6));
          } catch {
            // Ignore parse errors
          }
        }
      }
    }
  }

  async testConnection(): Promise<{ success: boolean; data?: unknown; error?: string }> {
    try {
      const data = await this.getModels();
      return { success: true, data };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }
}

export function createApiClient(
  context: vscode.ExtensionContext,
  provider?: ProviderConfig,
  model?: Model
): ApiClient {
  const tokenManager = TokenManager.getInstance(context);
  const providerManager = ProviderManager.getInstance(context);
  const activeProvider = provider ?? providerManager.getActiveProvider();
  return new ApiClient(activeProvider, tokenManager);
}

export function getActiveProviderAndModel(context: vscode.ExtensionContext): { provider: ProviderConfig; model: Model } {
  const providerManager = ProviderManager.getInstance(context);
  return {
    provider: providerManager.getActiveProvider(),
    model: providerManager.getActiveModel(),
  };
}