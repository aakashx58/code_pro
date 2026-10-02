import * as vscode from 'vscode';
import { ProviderManager } from '../services/providerManager';

interface ModelQuickPickItem extends vscode.QuickPickItem {
  modelId: string;
}

export async function selectModelCommand(context: vscode.ExtensionContext): Promise<void> {
  const providerManager = ProviderManager.getInstance(context);
  const activeProvider = providerManager.getActiveProvider();
  const activeModel = providerManager.getActiveModel();

  const items: ModelQuickPickItem[] = activeProvider.models.map(m => ({
    label: m.name,
    description: m.id === activeModel.id ? '$(check) Active' : '',
    detail: [
      m.contextWindow ? `Context: ${(m.contextWindow / 1000).toFixed(0)}k` : '',
      m.supportsVision ? '👁 Vision' : '',
      m.supportsTools ? '🔧 Tools' : '',
    ].filter(Boolean).join(' • '),
    picked: m.id === activeModel.id,
    modelId: m.id,
  }));

  const selected = await vscode.window.showQuickPick(items, {
    placeHolder: `Select model for ${activeProvider.name}`,
    matchOnDescription: true,
    matchOnDetail: true,
  });

  if (!selected) return;

  try {
    await providerManager.setActiveModel(selected.modelId);
    vscode.window.showInformationMessage(`Active model: ${selected.label} (${activeProvider.name})`);
  } catch (error) {
    vscode.window.showErrorMessage(
      `Failed to switch model: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}