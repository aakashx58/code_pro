import * as vscode from 'vscode';
import { ProviderManager } from '../services/providerManager';
import { ProviderConfig, Model } from '../config/providers';

export async function configureProviderCommand(context: vscode.ExtensionContext): Promise<void> {
  const providerManager = ProviderManager.getInstance(context);

  const action = await vscode.window.showQuickPick([
    { label: '$(add) Add Custom Provider', action: 'add' },
    { label: '$(edit) Edit Custom Provider', action: 'edit' },
    { label: '$(trash) Remove Custom Provider', action: 'remove' },
  ], { placeHolder: 'Manage custom providers' });

  if (!action) return;

  if (action.action === 'add') {
    await addCustomProvider(providerManager);
  } else if (action.action === 'edit') {
    await editCustomProvider(providerManager);
  } else if (action.action === 'remove') {
    await removeCustomProvider(providerManager);
  }
}

async function addCustomProvider(providerManager: ProviderManager): Promise<void> {
  const id = await vscode.window.showInputBox({
    prompt: 'Provider ID (unique, lowercase, no spaces)',
    placeHolder: 'my-custom-provider',
    validateInput: v => /^[a-z0-9-]+$/.test(v) ? undefined : 'Use lowercase, numbers, hyphens only',
  });
  if (!id) return;

  const name = await vscode.window.showInputBox({
    prompt: 'Display name',
    placeHolder: 'My Custom Provider',
  });
  if (!name) return;

  const baseUrl = await vscode.window.showInputBox({
    prompt: 'Base URL (e.g., https://api.example.com/v1)',
    placeHolder: 'https://api.example.com/v1',
    validateInput: v => v.startsWith('http') ? undefined : 'Must start with http:// or https://',
  });
  if (!baseUrl) return;

  const authHeader = await vscode.window.showInputBox({
    prompt: 'Auth header template (use {token} placeholder)',
    placeHolder: 'Authorization: Bearer {token}',
    value: 'Authorization: Bearer {token}',
  });
  if (!authHeader) return;

  const testEndpoint = await vscode.window.showInputBox({
    prompt: 'Test endpoint (e.g., /models)',
    placeHolder: '/models',
    value: '/models',
  });
  if (!testEndpoint) return;

  const defaultModel = await vscode.window.showInputBox({
    prompt: 'Default model ID',
    placeHolder: 'my-model',
  });
  if (!defaultModel) return;

  const modelsInput = await vscode.window.showInputBox({
    prompt: 'Models (comma-separated: id:name,...)',
    placeHolder: 'model1:Model One,model2:Model Two',
  });

  const models: Model[] = modelsInput
    ? modelsInput.split(',').map(m => {
        const [id, name] = m.split(':');
        return { id: id.trim(), name: name.trim() || id.trim() };
      })
    : [{ id: defaultModel, name: defaultModel }];

  if (!models.find(m => m.id === defaultModel)) {
    models.unshift({ id: defaultModel, name: defaultModel });
  }

  const provider: ProviderConfig = {
    id,
    name,
    baseUrl,
    authHeader,
    testEndpoint,
    models,
    defaultModel,
  };

  try {
    await providerManager.addCustomProvider(provider);
    vscode.window.showInformationMessage(`Custom provider "${name}" added`);
  } catch (error) {
    vscode.window.showErrorMessage(`Failed to add provider: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

async function editCustomProvider(providerManager: ProviderManager): Promise<void> {
  const customProviders = providerManager.getAllProviders().filter(p => !['openai', 'anthropic', 'google', 'groq', 'ollama', 'openrouter'].includes(p.id));
  if (customProviders.length === 0) {
    vscode.window.showInformationMessage('No custom providers to edit');
    return;
  }

  const selected = await vscode.window.showQuickPick(
    customProviders.map(p => ({ label: p.name, detail: p.id, provider: p })),
    { placeHolder: 'Select provider to edit' }
  );
  if (!selected) return;

  const provider = selected.provider;

  const name = await vscode.window.showInputBox({
    prompt: 'Display name',
    value: provider.name,
  });
  if (!name) return;

  const baseUrl = await vscode.window.showInputBox({
    prompt: 'Base URL',
    value: provider.baseUrl,
    validateInput: v => v.startsWith('http') ? undefined : 'Must start with http:// or https://',
  });
  if (!baseUrl) return;

  const authHeader = await vscode.window.showInputBox({
    prompt: 'Auth header template',
    value: provider.authHeader,
  });
  if (!authHeader) return;

  const testEndpoint = await vscode.window.showInputBox({
    prompt: 'Test endpoint',
    value: provider.testEndpoint,
  });
  if (!testEndpoint) return;

  const defaultModel = await vscode.window.showInputBox({
    prompt: 'Default model ID',
    value: provider.defaultModel,
  });
  if (!defaultModel) return;

  const updated: ProviderConfig = {
    ...provider,
    name,
    baseUrl,
    authHeader,
    testEndpoint,
    defaultModel,
  };

  try {
    await providerManager.addCustomProvider(updated);
    vscode.window.showInformationMessage(`Provider "${name}" updated`);
  } catch (error) {
    vscode.window.showErrorMessage(`Failed to update provider: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

async function removeCustomProvider(providerManager: ProviderManager): Promise<void> {
  const customProviders = providerManager.getAllProviders().filter(p => !['openai', 'anthropic', 'google', 'groq', 'ollama', 'openrouter'].includes(p.id));
  if (customProviders.length === 0) {
    vscode.window.showInformationMessage('No custom providers to remove');
    return;
  }

  const selected = await vscode.window.showQuickPick(
    customProviders.map(p => ({ label: p.name, detail: p.id, providerId: p.id })),
    { placeHolder: 'Select provider to remove' }
  );
  if (!selected) return;

  const confirm = await vscode.window.showWarningMessage(
    `Remove custom provider "${selected.label}"?`,
    { modal: true },
    'Yes, remove it'
  );
  if (confirm !== 'Yes, remove it') return;

  try {
    await providerManager.removeCustomProvider(selected.providerId);
    vscode.window.showInformationMessage(`Provider "${selected.label}" removed`);
  } catch (error) {
    vscode.window.showErrorMessage(`Failed to remove provider: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}