import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TokenManager } from '../../src/services/tokenManager';
import { createTestContext, resetTestState } from '../../src/test/setup';

describe('TokenManager', () => {
  let context: ReturnType<typeof createTestContext>;
  let tokenManager: TokenManager;

  beforeEach(() => {
    resetTestState();
    context = createTestContext();
    tokenManager = TokenManager.getInstance(context as any);
  });

  describe('getToken / setToken / clearToken', () => {
    it('returns undefined for non-existent token', async () => {
      const token = await tokenManager.getToken('openai');
      expect(token).toBeUndefined();
    });

    it('stores and retrieves token', async () => {
      await tokenManager.setToken('openai', 'sk-test123');
      const token = await tokenManager.getToken('openai');
      expect(token).toBe('sk-test123');
    });

    it('overwrites existing token', async () => {
      await tokenManager.setToken('openai', 'sk-old');
      await tokenManager.setToken('openai', 'sk-new');
      const token = await tokenManager.getToken('openai');
      expect(token).toBe('sk-new');
    });

    it('clears token', async () => {
      await tokenManager.setToken('openai', 'sk-test');
      await tokenManager.clearToken('openai');
      const token = await tokenManager.getToken('openai');
      expect(token).toBeUndefined();
    });

    it('hasToken returns true when token exists', async () => {
      await tokenManager.setToken('openai', 'sk-test');
      const has = await tokenManager.hasToken('openai');
      expect(has).toBe(true);
    });

    it('hasToken returns false when token missing', async () => {
      const has = await tokenManager.hasToken('openai');
      expect(has).toBe(false);
    });

    it('hasToken returns false for empty string', async () => {
      await tokenManager.setToken('openai', '');
      const has = await tokenManager.hasToken('openai');
      expect(has).toBe(false);
    });
  });

  describe('per-provider isolation', () => {
    it('stores separate tokens per provider', async () => {
      await tokenManager.setToken('openai', 'sk-openai');
      await tokenManager.setToken('anthropic', 'sk-anthropic');

      expect(await tokenManager.getToken('openai')).toBe('sk-openai');
      expect(await tokenManager.getToken('anthropic')).toBe('sk-anthropic');
    });

    it('clearing one provider does not affect others', async () => {
      await tokenManager.setToken('openai', 'sk-openai');
      await tokenManager.setToken('anthropic', 'sk-anthropic');
      await tokenManager.clearToken('openai');

      expect(await tokenManager.getToken('openai')).toBeUndefined();
      expect(await tokenManager.getToken('anthropic')).toBe('sk-anthropic');
    });
  });

  describe('getAllProvidersWithTokens', () => {
    it('returns empty array initially', async () => {
      const providers = await tokenManager.getAllProvidersWithTokens();
      expect(providers).toEqual([]);
    });

    it('returns providers that have tokens', async () => {
      await tokenManager.setToken('openai', 'sk-1');
      await tokenManager.setToken('google', 'sk-2');

      const providers = await tokenManager.getAllProvidersWithTokens();
      expect(providers).toContain('openai');
      expect(providers).toContain('google');
      expect(providers).toHaveLength(2);
    });

    it('removes provider from list when cleared', async () => {
      await tokenManager.setToken('openai', 'sk-1');
      await tokenManager.clearToken('openai');

      const providers = await tokenManager.getAllProvidersWithTokens();
      expect(providers).not.toContain('openai');
    });
  });

  describe('onDidChangeToken event', () => {
    it('fires on setToken', async () => {
      const listener = vi.fn();
      tokenManager.onDidChangeToken(listener);

      await tokenManager.setToken('openai', 'sk-test');

      expect(listener).toHaveBeenCalledWith({ providerId: 'openai', token: 'sk-test' });
    });

    it('fires on clearToken', async () => {
      await tokenManager.setToken('openai', 'sk-test');
      const listener = vi.fn();
      tokenManager.onDidChangeToken(listener);

      await tokenManager.clearToken('openai');

      expect(listener).toHaveBeenCalledWith({ providerId: 'openai', token: undefined });
    });
  });

  describe('singleton', () => {
    it('returns same instance', () => {
      const instance1 = TokenManager.getInstance(context);
      const instance2 = TokenManager.getInstance(context);
      expect(instance1).toBe(instance2);
    });

    it('throws if initialized without context', () => {
      expect(() => TokenManager.getInstance(undefined as any)).toThrow('ExtensionContext');
    });
  });
});