import * as vscode from 'vscode';
import { ProviderManager } from '../services/providerManager';

interface ProviderQuickPickItem extends vscode.QuickPickItem {
  providerId: string;
}

export async function selectProviderCommand(context: vscode.ExtensionContext): Promise<void> {
  const providerManager = ProviderManager.getInstance(context);
  const providers = providerManager.getAllProviders();
  const activeProvider = providerManager.getActiveProvider();

  const items: ProviderQuickPickItem[] = providers.map(p => ({
    label: p.name,
    description: p.id === activeProvider.id ? '$(check) Active' : '',
    detail: `${p.models.length} models • ${p.baseUrl}`,
    picked: p.id === activeProvider.id,
    providerId: p.id,
  }));

  const selected = await vscode.window.showQuickPick(items, {
    placeHolder: 'Select AI provider',
    matchOnDescription: true,
    matchOnDetail: true,
  });

  if (!selected) return;

  try {
    await providerManager.setActiveProvider(selected.providerId);
    vscode.window.showInformationMessage(`Active provider: ${selected.label}`);
  } catch (error) {
    vscode.window.showErrorMessage(
      `Failed to switch provider: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}