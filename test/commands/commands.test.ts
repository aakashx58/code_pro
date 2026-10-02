import { describe, it, expect, beforeEach, vi } from 'vitest';
import { setTokenCommand } from '../../src/commands/setToken';
import { clearTokenCommand } from '../../src/commands/clearToken';
import { testConnectionCommand } from '../../src/commands/testConnection';
import { selectProviderCommand } from '../../src/commands/selectProvider';
import { selectModelCommand } from '../../src/commands/selectModel';
import { configureProviderCommand } from '../../src/commands/configureProvider';
import { createTestContext, createTestWindow, resetTestState } from '../../src/test/setup';

describe('Commands', () => {
  let context: ReturnType<typeof createTestContext>;
  let testWindow: ReturnType<typeof createTestWindow>;

  beforeEach(() => {
    resetTestState();
    context = createTestContext();
    testWindow = createTestWindow();
    // Override the window in context
    (context as any).window = testWindow;
  });

  describe('setTokenCommand', () => {
    it('shows input box and saves token', async () => {
      testWindow.showQuickPick.mockResolvedValue({ providerId: 'openai', label: 'OpenAI' });
      testWindow.showInputBox.mockResolvedValue('sk-newtoken123');

      await setTokenCommand(context);

      expect(testWindow.showQuickPick).toHaveBeenCalled();
      expect(testWindow.showInputBox).toHaveBeenCalledWith(expect.objectContaining({
        password: true,
        prompt: expect.stringContaining('OpenAI'),
      }));
      expect(testWindow.showInformationMessage).toHaveBeenCalledWith('OpenAI token saved');
    });

    it('does nothing when user cancels provider selection', async () => {
      testWindow.showQuickPick.mockResolvedValue(undefined);

      await setTokenCommand(context);

      expect(testWindow.showInputBox).not.toHaveBeenCalled();
    });

    it('does nothing when user cancels token input', async () => {
      testWindow.showQuickPick.mockResolvedValue({ providerId: 'openai', label: 'OpenAI' });
      testWindow.showInputBox.mockResolvedValue(undefined);

      await setTokenCommand(context);

      expect(testWindow.showInformationMessage).not.toHaveBeenCalled();
    });
  });

  describe('clearTokenCommand', () => {
    it('shows providers with tokens and removes selected', async () => {
      testWindow.showQuickPick.mockResolvedValue({ providerId: 'openai', label: 'OpenAI' });
      testWindow.showWarningMessage.mockResolvedValue('Yes, remove it');

      await clearTokenCommand(context);

      expect(testWindow.showInformationMessage).toHaveBeenCalledWith('OpenAI token removed');
    });

    it('shows message when no tokens', async () => {
      testWindow.showQuickPick.mockResolvedValue(undefined);

      await clearTokenCommand(context);

      expect(testWindow.showInformationMessage).toHaveBeenCalledWith('No API tokens configured');
    });

    it('does nothing when user cancels confirmation', async () => {
      testWindow.showQuickPick.mockResolvedValue({ providerId: 'openai', label: 'OpenAI' });
      testWindow.showWarningMessage.mockResolvedValue(undefined);

      await clearTokenCommand(context);

      expect(testWindow.showInformationMessage).not.toHaveBeenCalled();
    });
  });

  describe('testConnectionCommand', () => {
    it('shows providers and tests selected', async () => {
      testWindow.showQuickPick.mockResolvedValue({ providerId: 'openai', label: 'OpenAI' });
      testWindow.withProgress.mockImplementation(async (_opts: any, task: any) => task({ report: vi.fn() }));

      await testConnectionCommand(context);

      expect(testWindow.withProgress).toHaveBeenCalled();
    });

    it('shows error when no tokens', async () => {
      testWindow.showQuickPick.mockResolvedValue(undefined);

      await testConnectionCommand(context);

      expect(testWindow.showWarningMessage).toHaveBeenCalledWith(
        'No API tokens configured. Run "Set API Token" first.'
      );
    });
  });

  describe('selectProviderCommand', () => {
    it('shows providers and sets active', async () => {
      testWindow.showQuickPick.mockResolvedValue({ providerId: 'anthropic', label: 'Anthropic' });

      await selectProviderCommand(context);

      expect(testWindow.showInformationMessage).toHaveBeenCalledWith('Active provider: Anthropic');
    });

    it('does nothing when cancelled', async () => {
      testWindow.showQuickPick.mockResolvedValue(undefined);

      await selectProviderCommand(context);

      expect(testWindow.showInformationMessage).not.toHaveBeenCalled();
    });
  });

  describe('selectModelCommand', () => {
    it('shows models for active provider and sets active', async () => {
      testWindow.showQuickPick.mockResolvedValue({ modelId: 'gpt-3.5-turbo', label: 'GPT-3.5 Turbo' });

      await selectModelCommand(context);

      expect(testWindow.showInformationMessage).toHaveBeenCalledWith(
        'Active model: GPT-3.5 Turbo (OpenAI)'
      );
    });
  });

  describe('configureProviderCommand', () => {
    it('shows action menu', async () => {
      testWindow.showQuickPick.mockResolvedValue({ action: 'add', label: '$(add) Add Custom Provider' });

      await configureProviderCommand(context);

      expect(testWindow.showQuickPick).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ action: 'add' }),
          expect.objectContaining({ action: 'edit' }),
          expect.objectContaining({ action: 'remove' }),
        ]),
        expect.any(Object)
      );
    });
  });
});