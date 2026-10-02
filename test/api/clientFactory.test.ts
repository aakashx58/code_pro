import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ApiClient } from '../../src/api/clientFactory';
import { ProviderConfig } from '../../src/config/providers';
import { createTestContext, resetTestState } from '../../src/test/setup';

describe('ApiClient', () => {
  let context: ReturnType<typeof createTestContext>;
  let mockProvider: ProviderConfig;
  let mockTokenManager: { getToken: ReturnType<typeof vi.fn> };
  let client: ApiClient;

  beforeEach(() => {
    resetTestState();
    context = createTestContext();
    mockProvider = {
      id: 'test-provider',
      name: 'Test Provider',
      baseUrl: 'https://api.test.com/v1',
      authHeader: 'Authorization: Bearer {token}',
      testEndpoint: '/models',
      models: [{ id: 'model-1', name: 'Model 1' }],
      defaultModel: 'model-1',
    };
    mockTokenManager = { getToken: vi.fn() };
    client = new ApiClient(mockProvider, mockTokenManager as any);
  });

  describe('buildHeaders', () => {
    it('builds auth header with token', async () => {
      mockTokenManager.getToken.mockResolvedValue('sk-test123');
      const headers = await (client as any).buildHeaders();
      expect(headers.Authorization).toBe('Bearer sk-test123');
      expect(headers['Content-Type']).toBe('application/json');
    });

    it('throws when no token', async () => {
      mockTokenManager.getToken.mockResolvedValue(undefined);
      await expect((client as any).buildHeaders()).rejects.toThrow('No API token for Test Provider');
    });

    it('includes custom headers from provider', async () => {
      mockProvider.headers = { 'X-Custom': 'value' };
      mockTokenManager.getToken.mockResolvedValue('sk-test');
      const headers = await (client as any).buildHeaders();
      expect(headers['X-Custom']).toBe('value');
    });
  });

  describe('getUrl', () => {
    it('joins base URL and endpoint', () => {
      const url = (client as any).getUrl('/chat/completions');
      expect(url).toBe('https://api.test.com/v1/chat/completions');
    });

    it('handles trailing slash in base URL', () => {
      mockProvider.baseUrl = 'https://api.test.com/v1/';
      const url = (client as any).getUrl('/models');
      expect(url).toBe('https://api.test.com/v1/models');
    });
  });

  describe('request', () => {
    it('throws on 401', async () => {
      mockTokenManager.getToken.mockResolvedValue('sk-test');
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        text: () => Promise.resolve('Unauthorized'),
      });

      await expect((client as any).request('/models')).rejects.toThrow('Invalid or expired API token');
    });

    it('throws on 429', async () => {
      mockTokenManager.getToken.mockResolvedValue('sk-test');
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 429,
        text: () => Promise.resolve('Rate limited'),
      });

      await expect((client as any).request('/models')).rejects.toThrow('Rate limited');
    });

    it('throws on other errors', async () => {
      mockTokenManager.getToken.mockResolvedValue('sk-test');
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        text: () => Promise.resolve('Internal Error'),
      });

      await expect((client as any).request('/models')).rejects.toThrow('Test Provider API error (500): Internal Error');
    });

    it('returns parsed JSON on success', async () => {
      mockTokenManager.getToken.mockResolvedValue('sk-test');
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: 'test' }),
      });

      const result = await (client as any).request('/models');
      expect(result).toEqual({ data: 'test' });
    });
  });

  describe('getModels', () => {
    it('calls test endpoint', async () => {
      mockTokenManager.getToken.mockResolvedValue('sk-test');
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ object: 'list', data: [] }),
      });

      await client.getModels();
      expect(global.fetch).toHaveBeenCalledWith(
        'https://api.test.com/v1/models',
        expect.objectContaining({ method: 'GET' })
      );
    });
  });

  describe('chatCompletion', () => {
    it('sends chat request', async () => {
      mockTokenManager.getToken.mockResolvedValue('sk-test');
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({
          id: 'chat-1',
          object: 'chat.completion',
          created: Date.now(),
          model: 'model-1',
          choices: [{ index: 0, message: { role: 'assistant', content: 'Hello' }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
        }),
      });

      const result = await client.chatCompletion({
        model: 'model-1',
        messages: [{ role: 'user', content: 'Hi' }],
      });

      expect(result.choices[0].message.content).toBe('Hello');
    });
  });

  describe('testConnection', () => {
    it('returns success on valid response', async () => {
      mockTokenManager.getToken.mockResolvedValue('sk-test');
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ object: 'list', data: [{ id: 'm1' }, { id: 'm2' }] }),
      });

      const result = await client.testConnection();
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
    });

    it('returns failure on error', async () => {
      mockTokenManager.getToken.mockResolvedValue('sk-test');
      global.fetch = vi.fn().mockRejectedValue(new Error('Network error'));

      const result = await client.testConnection();
      expect(result.success).toBe(false);
      expect(result.error).toBe('Network error');
    });
  });
});

describe('createApiClient', () => {
  let context: ReturnType<typeof createTestContext>;

  beforeEach(() => {
    resetTestState();
    context = createTestContext();
  });

  it('creates client with active provider by default', async () => {
    const client = await import('./clientFactory').then(m => m.createApiClient(context as any));
    expect(client).toBeInstanceOf(ApiClient);
  });

  it('creates client with specified provider', async () => {
    const provider: ProviderConfig = {
      id: 'custom',
      name: 'Custom',
      baseUrl: 'https://custom.com',
      authHeader: 'Bearer {token}',
      testEndpoint: '/health',
      models: [{ id: 'm1', name: 'M1' }],
      defaultModel: 'm1',
    };
    const client = await import('./clientFactory').then(m => m.createApiClient(context as any, provider));
    expect(client).toBeInstanceOf(ApiClient);
  });
});