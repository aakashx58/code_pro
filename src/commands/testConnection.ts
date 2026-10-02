import * as vscode from 'vscode';
import { createApiClient } from '../api/clientFactory';
import { TokenManager } from '../services/tokenManager';
import { ProviderManager } from '../services/providerManager';

export async function testConnectionCommand(context: vscode.ExtensionContext): Promise<void> {
  const tokenManager = TokenManager.getInstance(context);
  const providerManager = ProviderManager.getInstance(context);

  const providersWithTokens = await tokenManager.getAllProvidersWithTokens();
  if (providersWithTokens.length === 0) {
    vscode.window.showWarningMessage('No API tokens configured. Run "Set API Token" first.');
    return;
  }

  const activeProvider = providerManager.getActiveProvider();
  const providerItems = providersWithTokens.map(id => {
    const provider = providerManager.getProvider(id);
    return {
      label: provider?.name ?? id,
      description: id === activeProvider.id ? '$(check) Active' : '',
      detail: provider?.baseUrl ?? '',
      picked: id === activeProvider.id,
      providerId: id,
    };
  });

  const selected = await vscode.window.showQuickPick(providerItems, {
    placeHolder: 'Select provider to test',
    matchOnDescription: true,
  });

  if (!selected) return;

  const provider = providerManager.getProvider(selected.providerId);
  if (!provider) {
    vscode.window.showErrorMessage(`Provider not found: ${selected.providerId}`);
    return;
  }

  const apiClient = createApiClient(context, provider);

  await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: `Testing ${provider.name} connection...`,
      cancellable: false,
    },
    async () => {
      const result = await apiClient.testConnection();

      if (result.success) {
        const models = result.data as { data?: Array<{ id: string }> } | undefined;
        const modelCount = models?.data?.length ?? 0;
        vscode.window.showInformationMessage(
          `${provider.name} connection successful! ${modelCount} models available.`
        );
      } else {
        vscode.window.showErrorMessage(`${provider.name} connection failed: ${result.error}`);
      }
    }
  );
}