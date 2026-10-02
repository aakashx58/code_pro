import * as vscode from 'vscode';
import { TokenManager } from '../services/tokenManager';
import { ProviderManager } from '../services/providerManager';

export async function setTokenCommand(context: vscode.ExtensionContext, providerId?: string): Promise<void> {
  const tokenManager = TokenManager.getInstance(context);
  const providerManager = ProviderManager.getInstance(context);

  let selectedProvider;

  if (providerId) {
    const provider = providerManager.getProvider(providerId);
    if (!provider) {
      vscode.window.showErrorMessage(`Provider not found: ${providerId}`);
      return;
    }
    selectedProvider = { providerId: provider.id, label: provider.name };
  } else {
    const providers = providerManager.getAllProviders();
    const activeProvider = providerManager.getActiveProvider();

    const providerItems = providers.map(p => ({
      label: p.name,
      description: p.id === activeProvider.id ? '$(check) Active' : '',
      detail: `${p.models.length} models`,
      picked: p.id === activeProvider.id,
      providerId: p.id,
    }));

    selectedProvider = await vscode.window.showQuickPick(providerItems, {
      placeHolder: 'Select provider for token',
      matchOnDescription: true,
    });

    if (!selectedProvider) return;
  }

  const hasToken = await tokenManager.hasToken(selectedProvider.providerId);
  const token = await vscode.window.showInputBox({
    prompt: hasToken ? `Update ${selectedProvider.label} API token` : `Enter ${selectedProvider.label} API token`,
    placeHolder: hasToken ? 'Leave empty to keep current' : 'sk-... or your API token',
    password: true,
    ignoreFocusOut: true,
    validateInput: (value: string) => {
      if (!value || value.trim().length === 0) {
        return hasToken ? undefined : 'Token cannot be empty';
      }
      if (value.trim().length < 10) {
        return 'Token appears too short';
      }
      return undefined;
    },
  });

  if (token === undefined) return; // User cancelled
  if (!token.trim() && hasToken) return; // Keep existing

  try {
    await tokenManager.setToken(selectedProvider.providerId, token.trim());
    vscode.window.showInformationMessage(`${selectedProvider.label} token saved`);
  } catch (error) {
    vscode.window.showErrorMessage(
      `Failed to save token: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}