import * as vscode from 'vscode';
import { TokenManager } from './services/tokenManager';
import { ProviderManager } from './services/providerManager';
import { setTokenCommand } from './commands/setToken';
import { clearTokenCommand } from './commands/clearToken';
import { testConnectionCommand } from './commands/testConnection';
import { selectProviderCommand } from './commands/selectProvider';
import { selectModelCommand } from './commands/selectModel';
import { configureProviderCommand } from './commands/configureProvider';
import { ChatViewProvider } from './views/chatViewProvider';

const FIRST_RUN_KEY = 'code-pro.firstRunComplete';

export function activate(context: vscode.ExtensionContext): void {
  TokenManager.getInstance(context);
  ProviderManager.getInstance(context);

  // Register webview view provider for the panel
  const chatProvider = new ChatViewProvider(context);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(ChatViewProvider.viewType, chatProvider)
  );

  // Show panel on first run
  const firstRunComplete = context.globalState.get<boolean>(FIRST_RUN_KEY);
  if (!firstRunComplete) {
    vscode.commands.executeCommand('workbench.view.extension.code-pro-panel');
    context.globalState.update(FIRST_RUN_KEY, true);
  }

  context.subscriptions.push(
    vscode.commands.registerCommand('code-pro.setToken', () =>
      setTokenCommand(context)
    ),
    vscode.commands.registerCommand('code-pro.clearToken', () =>
      clearTokenCommand(context)
    ),
    vscode.commands.registerCommand('code-pro.testConnection', () =>
      testConnectionCommand(context)
    ),
    vscode.commands.registerCommand('code-pro.selectProvider', () =>
      selectProviderCommand(context)
    ),
    vscode.commands.registerCommand('code-pro.selectModel', () =>
      selectModelCommand(context)
    ),
    vscode.commands.registerCommand('code-pro.configureProvider', () =>
      configureProviderCommand(context)
    ),
    vscode.commands.registerCommand('code-pro.openPanel', () =>
      vscode.commands.executeCommand('workbench.view.extension.code-pro-panel')
    ),
    vscode.commands.registerCommand('code-pro.setTokenFromUI', async (providerId: string) => {
      await setTokenCommand(context, providerId);
      chatProvider.refreshState();
    }),
    vscode.commands.registerCommand('code-pro.showSettings', () => {
      vscode.commands.executeCommand('workbench.action.openSettings', 'code-pro');
    })
  );

  console.log('Code Pro extension activated');
}

export function deactivate(): void {
  console.log('Code Pro extension deactivated');
}