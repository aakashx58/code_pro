import * as vscode from 'vscode';
import { TokenManager } from '../services/tokenManager';
import { ProviderManager } from '../services/providerManager';
import { createApiClient, ChatMessage, ChatCompletionRequest, ChatCompletionChunk } from '../api/clientFactory';

export class ChatViewProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'code-pro.status';
  
  private readonly context: vscode.ExtensionContext;
  private view?: vscode.WebviewView;
  private readonly tokenManager: TokenManager;
  private readonly providerManager: ProviderManager;

  constructor(context: vscode.ExtensionContext) {
    this.context = context;
    this.tokenManager = TokenManager.getInstance(context);
    this.providerManager = ProviderManager.getInstance(context);
  }

  // Public method to refresh state from extension
  refreshState(): void {
    this.sendState();
  }

  resolveWebviewView(
    webviewView: vscode.WebviewView,
    _context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken
  ): void {
    this.view = webviewView;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this.context.extensionUri]
    };

    webviewView.webview.html = this.getHtml();

    webviewView.webview.onDidReceiveMessage(
      async (message) => await this.handleMessage(message),
      undefined,
      this.context.subscriptions
    );

    this.sendState();
  }

  private async handleMessage(message: any): Promise<void> {
    switch (message.type) {
      case 'sendMessage':
        await this.handleSendMessage(message.content);
        break;
      case 'selectProvider':
        await this.providerManager.setActiveProvider(message.providerId);
        this.providerManager.fetchModelsForProvider(message.providerId);
        this.sendState();
        break;
      case 'selectModel':
        await this.providerManager.setActiveModel(message.modelId);
        this.sendState();
        break;
      case 'refreshModels':
        await this.providerManager.fetchModelsForProvider(message.providerId, true);
        this.sendState();
        break;
      case 'setToken':
        await this.handleSetToken(message.providerId);
        break;
      case 'clearChat':
        this.sendState();
        break;
      case 'getState':
        this.sendState();
        break;
    }
  }

  private async handleSetToken(providerId: string): Promise<void> {
    const provider = this.providerManager.getProvider(providerId);
    if (!provider) return;

    const hasToken = await this.tokenManager.hasToken(providerId);
    const token = await vscode.window.showInputBox({
      prompt: hasToken ? `Update ${provider.name} API token` : `Enter ${provider.name} API token`,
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
      await this.tokenManager.setToken(providerId, token.trim());
      vscode.window.showInformationMessage(`${provider.name} token saved`);
      this.sendState(); // Refresh to show token status
    } catch (error) {
      vscode.window.showErrorMessage(
        `Failed to save token: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  private async handleSendMessage(content: string): Promise<void> {
    if (!this.view) return;

    const provider = this.providerManager.getActiveProvider();
    const model = this.providerManager.getActiveModel();
    const hasToken = await this.tokenManager.hasToken(provider.id);

    if (!hasToken) {
      this.sendError(`No token configured for ${provider.name}. Click "Set API Key" to add one.`);
      return;
    }

    // Add user message to chat
    this.sendMessage({ type: 'addMessage', role: 'user', content });

    // Show typing indicator
    this.sendMessage({ type: 'typing', active: true });

    try {
      const apiClient = createApiClient(this.context);
      
      const request: ChatCompletionRequest = {
        model: model.id,
        messages: [{ role: 'user', content }],
        stream: true
      };

      let fullResponse = '';
      for await (const chunk of apiClient.streamChatCompletion(request)) {
        const delta = chunk.choices[0]?.delta?.content;
        if (delta) {
          fullResponse += delta;
          this.sendMessage({ type: 'stream', content: delta });
        }
      }

      this.sendMessage({ type: 'typing', active: false });
      this.sendMessage({ type: 'messageComplete', content: fullResponse });

    } catch (error) {
      this.sendMessage({ type: 'typing', active: false });
      this.sendError(error instanceof Error ? error.message : 'Unknown error');
    }
  }

  private sendMessage(message: any): void {
    this.view?.webview.postMessage(message);
  }

  private async sendState(): Promise<void> {
    const provider = this.providerManager.getActiveProvider();
    const model = this.providerManager.getActiveModel();
    const providers = this.providerManager.getAllProviders();

    // Check token status for each provider
    const providersWithTokens = providers.map(async p => {
      const hasToken = await this.tokenManager.hasToken(p.id);
      return {
        id: p.id,
        name: p.name,
        hasToken,
        models: p.models.map(m => ({ id: m.id, name: m.name }))
      };
    });

    // For now, send sync version and update async
    const providersSync = providers.map(p => ({
      id: p.id,
      name: p.name,
      hasToken: false, // Will be updated via async
      models: p.models.map(m => ({ id: m.id, name: m.name }))
    }));

    this.sendMessage({
      type: 'state',
      provider: { id: provider.id, name: provider.name },
      model: { id: model.id, name: model.name },
      providers: providersSync
    });

    // Async update token status
    for (const p of providers) {
      const hasToken = await this.tokenManager.hasToken(p.id);
      this.sendMessage({
        type: 'tokenStatus',
        providerId: p.id,
        hasToken
      });
    }
  }

  private sendError(message: string): void {
    this.sendMessage({ type: 'error', message });
  }

  private getHtml(): string {
    const nonce = this.getNonce();
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; font-src 'self' data:;">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Code Pro Chat</title>
  <style>
    ${this.getStyles()}
  </style>
</head>
<body>
  <div id="app">
    <header class="header">
      <div class="provider-selector">
        <label>Provider:</label>
        <select id="providerSelect"></select>
        <button id="setTokenBtn" class="icon-btn" title="Set API Key">🔑</button>
      </div>
      <div class="model-selector">
        <label>Model:</label>
        <select id="modelSelect"></select>
        <button id="refreshModelsBtn" class="icon-btn" title="Refresh Models">⟳</button>
      </div>
    </header>
    
    <div id="messages" class="messages"></div>
    
    <div id="typing" class="typing hidden">
      <span class="dot"></span>
      <span class="dot"></span>
      <span class="dot"></span>
    </div>

    <div class="error hidden" id="error"></div>

    <form id="inputForm" class="input-form">
      <textarea 
        id="messageInput" 
        placeholder="Type a message... (Shift+Enter for new line)"
        rows="1"
      ></textarea>
      <button type="submit" id="sendBtn">Send</button>
    </form>

    <div class="actions">
      <button id="clearBtn" class="secondary">Clear Chat</button>
      <button id="settingsBtn" class="secondary">⚙ Settings</button>
    </div>
  </div>

  <script nonce="${nonce}">
    ${this.getScript()}
  </script>
</body>
</html>`;
  }

  private getStyles(): string {
    return `
      * { box-sizing: border-box; }
      body {
        margin: 0; padding: 0; font-family: var(--vscode-font-family);
        font-size: var(--vscode-font-size);
        color: var(--vscode-foreground);
        background: var(--vscode-editor-background);
        height: 100vh; display: flex; flex-direction: column;
      }
      .header {
        padding: 8px 12px;
        background: var(--vscode-panel-background);
        border-bottom: 1px solid var(--vscode-panel-border);
        display: flex; gap: 16px; flex-wrap: wrap;
        align-items: center;
      }
      .provider-selector, .model-selector { display: flex; gap: 6px; align-items: center; }
      .provider-selector { flex: 1; min-width: 200px; }
      .model-selector { flex: 1; min-width: 200px; }
      label { font-size: 11px; color: var(--vscode-descriptionForeground); }
      select {
        flex: 1;
        background: var(--vscode-dropdown-background);
        color: var(--vscode-dropdown-foreground);
        border: 1px solid var(--vscode-dropdown-border);
        padding: 4px 8px; border-radius: 3px; font-size: 12px;
      }
      .icon-btn {
        background: var(--vscode-button-secondaryBackground);
        color: var(--vscode-button-secondaryForeground);
        border: none; border-radius: 4px; padding: 4px 8px;
        cursor: pointer; font-size: 13px; line-height: 1;
      }
      .icon-btn:hover { background: var(--vscode-button-secondaryHoverBackground); }
      .messages {
        flex: 1; overflow-y: auto; padding: 12px;
        display: flex; flex-direction: column; gap: 12px;
      }
      .message {
        max-width: 85%; padding: 10px 14px; border-radius: 12px;
        line-height: 1.5; white-space: pre-wrap; word-wrap: break-word;
      }
      .message.user { align-self: flex-end; background: var(--vscode-button-background); color: var(--vscode-button-foreground); border-bottom-right-radius: 4px; }
      .message.assistant { align-self: flex-start; background: var(--vscode-editor-inactiveSelectionBackground); border-bottom-left-radius: 4px; }
      .message.error { align-self: center; background: var(--vscode-inputValidation-errorBackground); color: var(--vscode-inputValidation-errorForeground); border: 1px solid var(--vscode-inputValidation-errorBorder); font-size: 12px; max-width: 100%; }
      .typing { padding: 8px 12px; display: flex; gap: 4px; }
      .typing .dot { width: 6px; height: 6px; background: var(--vscode-descriptionForeground); border-radius: 50%; animation: bounce 1.4s infinite ease-in-out; }
      .typing .dot:nth-child(2) { animation-delay: 0.2s; }
      .typing .dot:nth-child(3) { animation-delay: 0.4s; }
      @keyframes bounce { 0%, 80%, 100% { transform: scale(0); } 40% { transform: scale(1); } }
      .hidden { display: none !important; }
      .input-form { display: flex; gap: 8px; padding: 12px; border-top: 1px solid var(--vscode-panel-border); background: var(--vscode-panel-background); }
      textarea {
        flex: 1; resize: none; min-height: 38px; max-height: 150px;
        background: var(--vscode-input-background);
        color: var(--vscode-input-foreground);
        border: 1px solid var(--vscode-input-border);
        border-radius: 6px; padding: 8px 12px; font-family: inherit; font-size: inherit;
        line-height: 1.5;
      }
      textarea:focus { outline: 1px solid var(--vscode-focusBorder); }
      button {
        background: var(--vscode-button-background);
        color: var(--vscode-button-foreground);
        border: none; border-radius: 6px; padding: 8px 16px;
        cursor: pointer; font-size: 13px; font-weight: 500;
        align-self: flex-end;
      }
      button:hover { background: var(--vscode-button-hoverBackground); }
      button:disabled { opacity: 0.5; cursor: not-allowed; }
      .secondary { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); }
      .secondary:hover { background: var(--vscode-button-secondaryHoverBackground); }
      .actions { padding: 8px 12px; display: flex; gap: 8px; justify-content: flex-end; }
      .error { padding: 8px 12px; margin: 0 12px; border-radius: 4px; font-size: 12px; }
      .token-status { font-size: 10px; padding: 1px 6px; border-radius: 3px; margin-left: 4px; }
      .token-status.has { background: var(--vscode-testing-iconPassed); color: var(--vscode-testing-iconPassed); }
      .token-status.no { background: var(--vscode-testing-iconFailed); color: var(--vscode-testing-iconFailed); }
    `;
  }

  private getScript(): string {
    return `
      const vscode = acquireVsCodeApi();
      let messages = [];
      let streaming = false;

      const providerSelect = document.getElementById('providerSelect');
      const modelSelect = document.getElementById('modelSelect');
      const messagesEl = document.getElementById('messages');
      const inputForm = document.getElementById('inputForm');
      const messageInput = document.getElementById('messageInput');
      const sendBtn = document.getElementById('sendBtn');
      const typingEl = document.getElementById('typing');
      const errorEl = document.getElementById('error');
      const clearBtn = document.getElementById('clearBtn');
      const settingsBtn = document.getElementById('settingsBtn');
      const setTokenBtn = document.getElementById('setTokenBtn');
      const refreshModelsBtn = document.getElementById('refreshModelsBtn');

      window.addEventListener('message', event => {
        const msg = event.data;
        switch (msg.type) {
          case 'state': renderState(msg); break;
          case 'tokenStatus': updateTokenStatus(msg.providerId, msg.hasToken); break;
          case 'addMessage': addMessage(msg.role, msg.content); break;
          case 'stream': streamMessage(msg.content); break;
          case 'messageComplete': finalizeMessage(msg.content); break;
          case 'typing': toggleTyping(msg.active); break;
          case 'error': showError(msg.message); break;
        }
      });

      function renderState(state) {
        providerSelect.innerHTML = state.providers.map(p => 
          \`<option value="\${p.id}" \${p.id === state.provider.id ? 'selected' : ''}>\${p.name}</option>\`
        ).join('');
        modelSelect.innerHTML = state.providers.find(p => p.id === state.provider.id)?.models.map(m =>
          \`<option value="\${m.id}" \${m.id === state.model.id ? 'selected' : ''}>\${m.name}</option>\`
        ).join('') || '';
      }

      function updateTokenStatus(providerId, hasToken) {
        // Update token status indicator next to provider in dropdown
        const option = providerSelect.querySelector(\`option[value="\${providerId}"]\`);
        if (option) {
          const status = option.querySelector('.token-status');
          if (status) status.remove();
          const span = document.createElement('span');
          span.className = 'token-status ' + (hasToken ? 'has' : 'no');
          span.textContent = hasToken ? ' ✓' : ' ✗';
          option.appendChild(span);
        }
      }

      function addMessage(role, content) {
        const div = document.createElement('div');
        div.className = 'message ' + role;
        div.textContent = content;
        messagesEl.appendChild(div);
        messagesEl.scrollTop = messagesEl.scrollHeight;
        if (role === 'assistant') messages.push({ role, content: '' });
      }

      function streamMessage(delta) {
        const lastMsg = messagesEl.lastElementChild;
        if (lastMsg && lastMsg.classList.contains('assistant')) {
          lastMsg.textContent += delta;
          messagesEl.scrollTop = messagesEl.scrollHeight;
        } else {
          addMessage('assistant', delta);
        }
        streaming = true;
      }

      function finalizeMessage(content) {
        streaming = false;
      }

      function toggleTyping(active) {
        typingEl.classList.toggle('hidden', !active);
      }

      function showError(msg) {
        errorEl.textContent = msg;
        errorEl.classList.remove('hidden');
        setTimeout(() => errorEl.classList.add('hidden'), 5000);
      }

      providerSelect.addEventListener('change', e => {
        vscode.postMessage({ type: 'selectProvider', providerId: e.target.value });
      });

      modelSelect.addEventListener('change', e => {
        vscode.postMessage({ type: 'selectModel', modelId: e.target.value });
      });

      setTokenBtn.addEventListener('click', () => {
        const providerId = providerSelect.value;
        vscode.postMessage({ type: 'setToken', providerId });
      });

      refreshModelsBtn.addEventListener('click', () => {
        const providerId = providerSelect.value;
        vscode.postMessage({ type: 'refreshModels', providerId });
      });

      inputForm.addEventListener('submit', e => {
        e.preventDefault();
        const text = messageInput.value.trim();
        if (!text || streaming) return;
        messageInput.value = '';
        messageInput.style.height = 'auto';
        vscode.postMessage({ type: 'sendMessage', content: text });
      });

      messageInput.addEventListener('input', () => {
        messageInput.style.height = 'auto';
        messageInput.style.height = Math.min(messageInput.scrollHeight, 150) + 'px';
      });

      clearBtn.addEventListener('click', () => {
        messagesEl.innerHTML = '';
        messages = [];
      });

      settingsBtn.addEventListener('click', () => {
        vscode.postMessage({ type: 'openSettings' });
      });

      messageInput.addEventListener('keydown', e => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          inputForm.dispatchEvent(new Event('submit'));
        }
      });

      vscode.postMessage({ type: 'getState' });
    `;
  }

  private getNonce(): string {
    let text = '';
    const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    for (let i = 0; i < 32; i++) {
      text += possible.charAt(Math.floor(Math.random() * possible.length));
    }
    return text;
  }
}