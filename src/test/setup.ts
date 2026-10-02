import { vi } from 'vitest';

class EventEmitter<T> {
  private listeners: ((...args: T[]) => void)[] = [];
  event(listener: (...args: T[]) => void) {
    this.listeners.push(listener);
    return { dispose: () => { this.listeners = this.listeners.filter(l => l !== listener); } };
  }
  fire(...args: T[]) { this.listeners.forEach(l => l(...args)); }
}

const createSecretStorage = () => ({
  get: vi.fn(async (key: string) => undefined),
  store: vi.fn(async (key: string, value: string) => {}),
  delete: vi.fn(async (key: string) => {}),
  onDidChange: vi.fn(),
});

const createMemento = () => ({
  get: vi.fn(<T>(key: string, defaultValue?: T) => defaultValue),
  update: vi.fn(async (key: string, value: unknown) => {}),
  keys: vi.fn(() => []),
});

vi.mock('vscode', () => ({
  ExtensionContext: {
    secrets: createSecretStorage(),
    globalState: createMemento(),
    workspaceState: createMemento(),
    subscriptions: [],
    extensionPath: '',
    extensionUri: { fsPath: '' },
    environmentVariableCollection: {},
    asAbsolutePath: vi.fn((p: string) => p),
    storageUri: undefined,
    storagePath: undefined,
    globalStorageUri: { fsPath: '' },
    globalStoragePath: '',
    logUri: { fsPath: '' },
    logPath: '',
    extensionMode: 1,
    extension: { packageJSON: {} },
    languageModelAccessInformation: { onDidChange: vi.fn() },
  },
  window: {
    showInputBox: vi.fn(),
    showQuickPick: vi.fn(),
    showInformationMessage: vi.fn(),
    showWarningMessage: vi.fn(),
    showErrorMessage: vi.fn(),
    withProgress: vi.fn(async (_opts: any, task: any) => task({ report: vi.fn() })),
    createStatusBarItem: vi.fn(() => ({ show: vi.fn(), hide: vi.fn(), dispose: vi.fn() })),
    activeTextEditor: undefined,
    visibleTextEditors: [],
    onDidChangeActiveTextEditor: vi.fn(),
    onDidChangeVisibleTextEditors: vi.fn(),
    onDidChangeTextEditorSelection: vi.fn(),
    onDidChangeTextEditorVisibleRanges: vi.fn(),
    registerTreeDataProvider: vi.fn(),
    registerWebviewPanelSerializer: vi.fn(),
    createWebviewPanel: vi.fn(),
    createWebview: vi.fn(),
    tabGroups: { all: [], onDidChange: vi.fn() },
  },
  workspace: {
    getConfiguration: vi.fn(() => ({
      get: vi.fn((key: string) => {
        const defaults: Record<string, unknown> = {
          'api-token-manager.defaultProvider': 'openai',
          'api-token-manager.requestTimeout': 60000,
          'api-token-manager.enableTelemetry': false,
          'api-token-manager.apiBaseUrl': 'https://api.example.com',
          'api-token-manager.testEndpoint': '/user/profile',
        };
        return defaults[key];
      }),
      update: vi.fn(),
      has: vi.fn(),
      inspect: vi.fn(),
    })),
    workspaceFolders: [],
    onDidChangeConfiguration: vi.fn(),
    onDidChangeWorkspaceFolders: vi.fn(),
    fs: { readFile: vi.fn(), writeFile: vi.fn(), delete: vi.fn() },
    findFiles: vi.fn(),
    saveAll: vi.fn(),
    textDocuments: [],
    onDidOpenTextDocument: vi.fn(),
    onDidCloseTextDocument: vi.fn(),
    onDidChangeTextDocument: vi.fn(),
    onDidSaveTextDocument: vi.fn(),
    applyEdit: vi.fn(),
    getWorkspaceFolder: vi.fn(),
  },
  commands: {
    registerCommand: vi.fn(),
    executeCommand: vi.fn(),
    getCommands: vi.fn(),
  },
  env: {
    sessionId: 'test',
    appName: 'Code',
    appRoot: '',
    appNameLong: 'Visual Studio Code',
    extensionPath: '',
    extensionUri: { fsPath: '' },
    globalStoragePath: '',
    logPath: '',
    workspacePath: undefined,
    workspaceUri: undefined,
  },
  SecretStorage: createSecretStorage(),
  Memento: createMemento(),
  EventEmitter,
  ProgressLocation: { Notification: 15, Window: 10, SourceControl: 5 },
  QuickPickItem: class {},
  Uri: { file: (p: string) => ({ fsPath: p }), parse: vi.fn() },
  Position: class {},
  Range: class {},
  Location: class {},
  Diagnostic: class {},
  DiagnosticSeverity: { Error: 0, Warning: 1, Information: 2, Hint: 3 },
  CompletionItem: class {},
  CompletionItemKind: {},
  SymbolKind: {},
  SignatureHelp: class {},
  ParameterInformation: class {},
  SignatureInformation: class {},
  Hover: class {},
  MarkdownString: class {},
  TextEdit: class {},
  WorkspaceEdit: class {},
  Color: class {},
  ColorPresentation: class {},
  ThemeColor: class {},
  ThemeIcon: class {},
  TreeItem: class {},
  TreeItemCollapsibleState: { None: 0, Collapsed: 1, Expanded: 2 },
  FileType: { Unknown: 0, File: 1, Directory: 2, SymbolicLink: 3 },
  EndOfLine: { LF: 1, CRLF: 2 },
  TextDocument: class {},
  TextDocumentContentChangeEvent: class {},
  TextDocumentChangeEvent: class {},
  TextDocumentSaveReason: { Manual: 1, AfterDelay: 2, FocusOut: 3 },
  FileSystemWatcher: class {},
  RelativePattern: class {},
  NotebookDocument: class {},
  NotebookCell: class {},
  NotebookCellOutput: class {},
  NotebookCellOutputItem: class {},
  NotebookCellStatusBarItem: class {},
  NotebookCellStatusBarAlignment: { Left: 1, Right: 2 },
  InteractiveSession: class {},
  InteractiveSessionVote: class {},
  ChatResponseFragment: class {},
  ChatResponseStream: class {},
  LanguageModelChatMessage: class {},
  LanguageModelChatTool: class {},
  LanguageModelToolResult: class {},
  LanguageModelTextPart: class {},
  LanguageModelToolInvocationPart: class {},
  Authentication: { getSession: vi.fn(), onDidChangeSessions: vi.fn() },
  l10n: { t: (s: string) => s },
}));

const secretStorageMap = new Map<string, string>();
const globalStateMap = new Map<string, unknown>();

export const createTestContext = () => ({
  secrets: {
    get: vi.fn(async (key: string) => secretStorageMap.get(key)),
    store: vi.fn(async (key: string, value: string) => { secretStorageMap.set(key, value); }),
    delete: vi.fn(async (key: string) => { secretStorageMap.delete(key); }),
    onDidChange: vi.fn(),
  },
  globalState: {
    get: vi.fn(<T>(key: string, defaultValue?: T) => (globalStateMap.has(key) ? globalStateMap.get(key) : defaultValue) as T | undefined),
    update: vi.fn(async (key: string, value: unknown) => { globalStateMap.set(key, value); }),
    keys: vi.fn(() => globalStateMap.keys()),
  },
  workspaceState: {
    get: vi.fn(),
    update: vi.fn(),
    keys: vi.fn(),
  },
  subscriptions: [],
  extensionPath: '',
  extensionUri: { fsPath: '' },
  environmentVariableCollection: {},
  asAbsolutePath: vi.fn((p: string) => p),
  storageUri: undefined,
  storagePath: undefined,
  globalStorageUri: { fsPath: '' },
  globalStoragePath: '',
  logUri: { fsPath: '' },
  logPath: '',
  extensionMode: 1,
  extension: { packageJSON: {} },
  languageModelAccessInformation: { onDidChange: vi.fn() },
});

export const createTestWindow = () => ({
  showInputBox: vi.fn(),
  showQuickPick: vi.fn(),
  showInformationMessage: vi.fn(),
  showWarningMessage: vi.fn(),
  showErrorMessage: vi.fn(),
  withProgress: vi.fn(async (_opts: any, task: any) => task({ report: vi.fn() })),
  createStatusBarItem: vi.fn(() => ({ show: vi.fn(), hide: vi.fn(), dispose: vi.fn() })),
  activeTextEditor: undefined,
  visibleTextEditors: [],
  onDidChangeActiveTextEditor: vi.fn(),
  onDidChangeVisibleTextEditors: vi.fn(),
  onDidChangeTextEditorSelection: vi.fn(),
  onDidChangeTextEditorVisibleRanges: vi.fn(),
  registerTreeDataProvider: vi.fn(),
  registerWebviewPanelSerializer: vi.fn(),
  createWebviewPanel: vi.fn(),
  createWebview: vi.fn(),
  tabGroups: { all: [], onDidChange: vi.fn() },
});

export const resetTestState = () => {
  secretStorageMap.clear();
  globalStateMap.clear();
  vi.clearAllMocks();
};