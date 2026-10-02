import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ProviderManager } from '../../src/services/providerManager';
import { createTestContext, resetTestState } from '../../src/test/setup';
import { BUILTIN_PROVIDERS } from '../../src/config/providers';

describe('ProviderManager', () => {
  let context: ReturnType<typeof createTestContext>;
  let providerManager: ProviderManager;

  beforeEach(() => {
    resetTestState();
    context = createTestContext();
    providerManager = ProviderManager.getInstance(context as any);
  });

  describe('getAllProviders', () => {
    it('returns all built-in providers', () => {
      const providers = providerManager.getAllProviders();
      expect(providers.length).toBeGreaterThanOrEqual(6);
      expect(providers.map(p => p.id)).toContain('openai');
      expect(providers.map(p => p.id)).toContain('anthropic');
      expect(providers.map(p => p.id)).toContain('google');
      expect(providers.map(p => p.id)).toContain('groq');
      expect(providers.map(p => p.id)).toContain('ollama');
      expect(providers.map(p => p.id)).toContain('openrouter');
    });

    it('includes custom providers', async () => {
      const custom = {
        id: 'custom',
        name: 'Custom',
        baseUrl: 'https://custom.api/v1',
        authHeader: 'Bearer {token}',
        testEndpoint: '/models',
        models: [{ id: 'model1', name: 'Model 1' }],
        defaultModel: 'model1',
      };
      await providerManager.addCustomProvider(custom);

      const providers = providerManager.getAllProviders();
      expect(providers.map(p => p.id)).toContain('custom');
    });
  });

  describe('getProvider', () => {
    it('returns built-in provider by id', () => {
      const provider = providerManager.getProvider('openai');
      expect(provider).toBeDefined();
      expect(provider?.name).toBe('OpenAI');
    });

    it('returns custom provider by id', async () => {
      const custom = {
        id: 'my-provider',
        name: 'My Provider',
        baseUrl: 'https://api.example.com',
        authHeader: 'Bearer {token}',
        testEndpoint: '/health',
        models: [{ id: 'm1', name: 'Model 1' }],
        defaultModel: 'm1',
      };
      await providerManager.addCustomProvider(custom);

      const provider = providerManager.getProvider('my-provider');
      expect(provider?.name).toBe('My Provider');
    });

    it('returns undefined for unknown provider', () => {
      const provider = providerManager.getProvider('unknown');
      expect(provider).toBeUndefined();
    });
  });

  describe('active provider', () => {
    it('defaults to openai', () => {
      const active = providerManager.getActiveProvider();
      expect(active.id).toBe('openai');
    });

    it('switches active provider', async () => {
      await providerManager.setActiveProvider('anthropic');
      const active = providerManager.getActiveProvider();
      expect(active.id).toBe('anthropic');
    });

    it('throws for invalid provider', async () => {
      await expect(providerManager.setActiveProvider('invalid')).rejects.toThrow('Provider not found');
    });

    it('resets model to provider default when switching', async () => {
      await providerManager.setActiveProvider('anthropic');
      await providerManager.setActiveModel('claude-3-opus-20240229');
      await providerManager.setActiveProvider('openai');

      const model = providerManager.getActiveModel();
      expect(model.id).toBe('gpt-4o');
    });

    it('fires onDidChangeProvider event', async () => {
      const listener = vi.fn();
      providerManager.onDidChangeProvider(listener);

      await providerManager.setActiveProvider('anthropic');

      expect(listener).toHaveBeenCalled();
      expect(listener.mock.calls[0][0].id).toBe('anthropic');
    });
  });

  describe('active model', () => {
    it('returns provider default model initially', () => {
      const model = providerManager.getActiveModel();
      expect(model.id).toBe('gpt-4o');
    });

    it('switches active model', async () => {
      await providerManager.setActiveModel('gpt-3.5-turbo');
      const model = providerManager.getActiveModel();
      expect(model.id).toBe('gpt-3.5-turbo');
    });

    it('throws for invalid model', async () => {
      await expect(providerManager.setActiveModel('invalid')).rejects.toThrow('Model not found');
    });

    it('fires onDidChangeModel event', async () => {
      const listener = vi.fn();
      providerManager.onDidChangeModel(listener);

      await providerManager.setActiveModel('gpt-3.5-turbo');

      expect(listener).toHaveBeenCalled();
      expect(listener.mock.calls[0][0].id).toBe('gpt-3.5-turbo');
    });
  });

  describe('custom providers', () => {
    it('adds custom provider', async () => {
      const custom = {
        id: 'custom-1',
        name: 'Custom 1',
        baseUrl: 'https://api.custom.com/v1',
        authHeader: 'Bearer {token}',
        testEndpoint: '/models',
        models: [{ id: 'm1', name: 'Model 1' }],
        defaultModel: 'm1',
      };
      await providerManager.addCustomProvider(custom);

      const provider = providerManager.getProvider('custom-1');
      expect(provider).toBeDefined();
      expect(provider?.name).toBe('Custom 1');
    });

    it('updates existing custom provider', async () => {
      const custom = {
        id: 'custom-2',
        name: 'Custom 2',
        baseUrl: 'https://api.custom.com/v1',
        authHeader: 'Bearer {token}',
        testEndpoint: '/models',
        models: [{ id: 'm1', name: 'Model 1' }],
        defaultModel: 'm1',
      };
      await providerManager.addCustomProvider(custom);

      const updated = { ...custom, name: 'Custom 2 Updated' };
      await providerManager.addCustomProvider(updated);

      const provider = providerManager.getProvider('custom-2');
      expect(provider?.name).toBe('Custom 2 Updated');
    });

    it('removes custom provider', async () => {
      const custom = {
        id: 'custom-3',
        name: 'Custom 3',
        baseUrl: 'https://api.custom.com/v1',
        authHeader: 'Bearer {token}',
        testEndpoint: '/models',
        models: [{ id: 'm1', name: 'Model 1' }],
        defaultModel: 'm1',
      };
      await providerManager.addCustomProvider(custom);
      await providerManager.removeCustomProvider('custom-3');

      const provider = providerManager.getProvider('custom-3');
      expect(provider).toBeUndefined();
    });

    it('cannot remove built-in providers', async () => {
      await providerManager.removeCustomProvider('openai');
      const provider = providerManager.getProvider('openai');
      expect(provider).toBeDefined();
    });
  });

  describe('getModelsForProvider', () => {
    it('returns models for built-in provider', () => {
      const models = providerManager.getModelsForProvider('openai');
      expect(models.length).toBeGreaterThan(0);
      expect(models[0].id).toBe('gpt-4o');
    });

    it('returns models for custom provider', async () => {
      const custom = {
        id: 'custom-4',
        name: 'Custom 4',
        baseUrl: 'https://api.custom.com/v1',
        authHeader: 'Bearer {token}',
        testEndpoint: '/models',
        models: [{ id: 'm1', name: 'Model 1' }, { id: 'm2', name: 'Model 2' }],
        defaultModel: 'm1',
      };
      await providerManager.addCustomProvider(custom);

      const models = providerManager.getModelsForProvider('custom-4');
      expect(models).toHaveLength(2);
    });

    it('returns empty array for unknown provider', () => {
      const models = providerManager.getModelsForProvider('unknown');
      expect(models).toEqual([]);
    });
  });

  describe('singleton', () => {
    it('returns same instance', () => {
      const instance1 = ProviderManager.getInstance(context);
      const instance2 = ProviderManager.getInstance(context);
      expect(instance1).toBe(instance2);
    });

    it('throws if initialized without context', () => {
      expect(() => ProviderManager.getInstance(undefined as any)).toThrow('ExtensionContext');
    });
  });
});