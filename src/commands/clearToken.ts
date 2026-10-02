import * as vscode from 'vscode';
import { TokenManager } from '../services/tokenManager';
import { ProviderManager } from '../services/providerManager';

export async function clearTokenCommand(context: vscode.ExtensionContext): Promise<void> {
  const tokenManager = TokenManager.getInstance(context);
  const providerManager = ProviderManager.getInstance(context);

  const providersWithTokens = await tokenManager.getAllProvidersWithTokens();
  if (providersWithTokens.length === 0) {
    vscode.window.showInformationMessage('No API tokens configured');
    return;
  }

  const providerItems = providersWithTokens.map(id => {
    const provider = providerManager.getProvider(id);
    return {
      label: provider?.name ?? id,
      detail: `Token stored${id === providerManager.getActiveProvider().id ? ' • Active' : ''}`,
      providerId: id,
    };
  });

  const selected = await vscode.window.showQuickPick(providerItems, {
    placeHolder: 'Select provider token to remove',
  });

  if (!selected) return;

  const confirm = await vscode.window.showWarningMessage(
    `Remove ${selected.label} API token?`,
    { modal: true },
    'Yes, remove it'
  );

  if (confirm !== 'Yes, remove it') return;

  try {
    await tokenManager.clearToken(selected.providerId);
    vscode.window.showInformationMessage(`${selected.label} token removed`);
  } catch (error) {
    vscode.window.showErrorMessage(
      `Failed to remove token: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}