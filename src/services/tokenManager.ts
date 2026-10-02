import * as vscode from 'vscode';

const TOKEN_PREFIX = 'api-token.';
const STORAGE_KEY_PROVIDERS_WITH_TOKENS = 'api-token-manager.providersWithTokens';

export class TokenManager {
  private static instance: TokenManager;
  private readonly secretStorage: vscode.SecretStorage;
  private readonly globalState: vscode.Memento;
  private readonly onDidChangeTokenEmitter = new vscode.EventEmitter<{ providerId: string; token: string | undefined }>();

  readonly onDidChangeToken = this.onDidChangeTokenEmitter.event;

  private constructor(context: vscode.ExtensionContext) {
    this.secretStorage = context.secrets;
    this.globalState = context.globalState;
  }

  static getInstance(context?: vscode.ExtensionContext): TokenManager {
    if (!TokenManager.instance) {
      if (!context) {
        throw new Error('TokenManager requires ExtensionContext on first initialization');
      }
      TokenManager.instance = new TokenManager(context);
    }
    return TokenManager.instance;
  }

  private getKey(providerId: string): string {
    return `${TOKEN_PREFIX}${providerId}`;
  }

  private async getProvidersWithTokens(): Promise<string[]> {
    return this.globalState.get<string[]>(STORAGE_KEY_PROVIDERS_WITH_TOKENS) ?? [];
  }

  private async addProviderWithToken(providerId: string): Promise<void> {
    const providers = await this.getProvidersWithTokens();
    if (!providers.includes(providerId)) {
      providers.push(providerId);
      await this.globalState.update(STORAGE_KEY_PROVIDERS_WITH_TOKENS, providers);
    }
  }

  private async removeProviderWithToken(providerId: string): Promise<void> {
    const providers = await this.getProvidersWithTokens();
    const filtered = providers.filter(id => id !== providerId);
    await this.globalState.update(STORAGE_KEY_PROVIDERS_WITH_TOKENS, filtered);
  }

  async getToken(providerId: string): Promise<string | undefined> {
    return this.secretStorage.get(this.getKey(providerId));
  }

  async setToken(providerId: string, token: string): Promise<void> {
    await this.secretStorage.store(this.getKey(providerId), token);
    await this.addProviderWithToken(providerId);
    this.onDidChangeTokenEmitter.fire({ providerId, token });
  }

  async clearToken(providerId: string): Promise<void> {
    await this.secretStorage.delete(this.getKey(providerId));
    await this.removeProviderWithToken(providerId);
    this.onDidChangeTokenEmitter.fire({ providerId, token: undefined });
  }

  async hasToken(providerId: string): Promise<boolean> {
    const token = await this.getToken(providerId);
    return token !== undefined && token.length > 0;
  }

  async getAllProvidersWithTokens(): Promise<string[]> {
    return this.getProvidersWithTokens();
  }
}