import * as vscode from 'vscode';
import { ProviderConfig, Model, BUILTIN_PROVIDERS, getProvider, ModelParameterSettings, DEFAULT_PRESETS } from '../config/providers';
import { createApiClient } from '../api/clientFactory';

const STORAGE_KEY_ACTIVE_PROVIDER = 'api-token-manager.activeProvider';
const STORAGE_KEY_ACTIVE_MODEL = 'api-token-manager.activeModel';
const STORAGE_KEY_CUSTOM_PROVIDERS = 'api-token-manager.customProviders';
const STORAGE_KEY_MODEL_CACHE = 'api-token-manager.modelCache';
const STORAGE_KEY_MODEL_PARAMS = 'api-token-manager.modelParams';

interface ModelCacheEntry {
  models: Model[];
  fetchedAt: number;
}

export class ProviderManager {
  private static instance: ProviderManager;
  private readonly globalState: vscode.Memento;
  private readonly context: vscode.ExtensionContext;
  private readonly onDidChangeProviderEmitter = new vscode.EventEmitter<ProviderConfig>();
  private readonly onDidChangeModelEmitter = new vscode.EventEmitter<Model>();
  private modelCache: Map<string, ModelCacheEntry> = new Map();

  readonly onDidChangeProvider = this.onDidChangeProviderEmitter.event;
  readonly onDidChangeModel = this.onDidChangeModelEmitter.event;

  private constructor(context: vscode.ExtensionContext) {
    this.context = context;
    this.globalState = context.globalState;
    this.loadModelCache();
  }

  static getInstance(context?: vscode.ExtensionContext): ProviderManager {
    if (!ProviderManager.instance) {
      if (!context) {
        throw new Error('ProviderManager requires ExtensionContext on first initialization');
      }
      ProviderManager.instance = new ProviderManager(context);
    }
    return ProviderManager.instance;
  }

  private loadModelCache(): void {
    const cached = this.globalState.get<Record<string, ModelCacheEntry>>(STORAGE_KEY_MODEL_CACHE);
    if (cached) {
      this.modelCache = new Map(Object.entries(cached));
    }
  }

  private async saveModelCache(): Promise<void> {
    const obj = Object.fromEntries(this.modelCache);
    await this.globalState.update(STORAGE_KEY_MODEL_CACHE, obj);
  }

  private isCacheValid(entry: ModelCacheEntry): boolean {
    const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours
    return Date.now() - entry.fetchedAt < CACHE_TTL;
  }

  private getCustomProviders(): ProviderConfig[] {
    return this.globalState.get<ProviderConfig[]>(STORAGE_KEY_CUSTOM_PROVIDERS) ?? [];
  }

  private async setCustomProviders(providers: ProviderConfig[]): Promise<void> {
    await this.globalState.update(STORAGE_KEY_CUSTOM_PROVIDERS, providers);
  }

  getAllProviders(): ProviderConfig[] {
    const builtin = Object.values(BUILTIN_PROVIDERS);
    const custom = this.getCustomProviders();
    return [...builtin, ...custom];
  }

  getProvider(id: string): ProviderConfig | undefined {
    return getProvider(id) ?? this.getCustomProviders().find(p => p.id === id);
  }

  getActiveProvider(): ProviderConfig {
    const activeId = this.globalState.get<string>(STORAGE_KEY_ACTIVE_PROVIDER) ?? 'openai';
    return this.getProvider(activeId) ?? BUILTIN_PROVIDERS.openai;
  }

  getActiveModel(): Model {
    const provider = this.getActiveProvider();
    const activeModelId = this.globalState.get<string>(STORAGE_KEY_ACTIVE_MODEL);
    if (activeModelId) {
      const model = provider.models.find(m => m.id === activeModelId);
      if (model) return model;
    }
    return provider.models.find(m => m.id === provider.defaultModel) ?? provider.models[0];
  }

  async setActiveProvider(providerId: string): Promise<void> {
    const provider = this.getProvider(providerId);
    if (!provider) {
      throw new Error(`Provider not found: ${providerId}`);
    }
    await this.globalState.update(STORAGE_KEY_ACTIVE_PROVIDER, providerId);
    await this.globalState.update(STORAGE_KEY_ACTIVE_MODEL, provider.defaultModel);
    this.onDidChangeProviderEmitter.fire(provider);
    this.onDidChangeModelEmitter.fire(provider.models.find(m => m.id === provider.defaultModel)!);
  }

  async setActiveModel(modelId: string): Promise<void> {
    const provider = this.getActiveProvider();
    const model = provider.models.find(m => m.id === modelId);
    if (!model) {
      throw new Error(`Model not found: ${modelId}`);
    }
    await this.globalState.update(STORAGE_KEY_ACTIVE_MODEL, modelId);
    this.onDidChangeModelEmitter.fire(model);
  }

  async addCustomProvider(provider: ProviderConfig): Promise<void> {
    const custom = this.getCustomProviders();
    const existingIndex = custom.findIndex(p => p.id === provider.id);
    if (existingIndex >= 0) {
      custom[existingIndex] = provider;
    } else {
      custom.push(provider);
    }
    await this.setCustomProviders(custom);
  }

  async removeCustomProvider(providerId: string): Promise<void> {
    const custom = this.getCustomProviders().filter(p => p.id !== providerId);
    await this.setCustomProviders(custom);
  }

  getModelsForProvider(providerId: string): Model[] {
    const provider = this.getProvider(providerId);
    return provider?.models ?? [];
  }

  // Returns dynamically fetched models from cache, or falls back to built-in
  getDynamicModelsForProvider(providerId: string): Model[] {
    const cached = this.modelCache.get(providerId);
    if (cached && this.isCacheValid(cached)) {
      return cached.models;
    }
    // Fallback to built-in models
    return this.getModelsForProvider(providerId);
  }

  async fetchModelsForProvider(providerId: string, forceRefresh = false): Promise<Model[]> {
    const cached = this.modelCache.get(providerId);
    if (cached && this.isCacheValid(cached) && !forceRefresh) {
      return cached.models;
    }

    const provider = this.getProvider(providerId);
    if (!provider) {
      return [];
    }

    try {
      const apiClient = createApiClient(this.context, provider);
      const response = await apiClient.getModels();

      // Normalize response - different APIs have different formats
      let models: Model[] = [];
      if (response.data && Array.isArray(response.data)) {
        models = response.data
          .filter((m: any) => m.id && typeof m.id === 'string')
          .map((m: any) => ({
            id: m.id,
            name: m.id, // Use ID as name, could be enhanced
            contextWindow: m.context_length,
            supportsVision: m.capabilities?.vision ?? false,
            supportsTools: m.capabilities?.tools ?? false,
          }));
      }

      if (models.length > 0) {
        // Merge with built-in models to preserve metadata
        const builtInModels = provider.models ?? [];
        const mergedModels = models.map(apiModel => {
          const builtIn = builtInModels.find(m => m.id === apiModel.id);
          return builtIn ? { ...builtIn, ...apiModel } : apiModel;
        });

        this.modelCache.set(providerId, { models: mergedModels, fetchedAt: Date.now() });
        await this.saveModelCache();
        return mergedModels;
      }
    } catch (error) {
      console.warn(`Failed to fetch models for ${providerId}:`, error);
    }

    // Fallback to built-in models
    return provider.models ?? [];
  }

  async getModelsWithRefresh(providerId: string): Promise<Model[]> {
    // First return cached, then fetch in background
    const cached = this.getModelsForProvider(providerId);
    this.fetchModelsForProvider(providerId).then(fetched => {
      if (fetched.length > 0 && fetched.length !== cached.length) {
        // Update provider with new models
        const provider = this.getProvider(providerId);
        if (provider) {
          // Create updated provider with new models
          const updatedProvider = { ...provider, models: fetched };
          const custom = this.getCustomProviders();
          const idx = custom.findIndex(p => p.id === providerId);
          if (idx >= 0) {
            custom[idx] = updatedProvider;
            this.setCustomProviders(custom);
          }
        }
      }
    });
    return cached;
  }
}