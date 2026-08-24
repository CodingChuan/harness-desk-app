import path from 'node:path';
import { BrowserWindow, session, shell } from 'electron';
import type { RuntimeStatus } from '../shared/contracts';

export interface WindowManagerOptions {
  preloadPath: string;
  rendererHtmlPath: string;
  testMode?: boolean;
}

export class WindowManager {
  private readonly preloadPath: string;
  private readonly rendererHtmlPath: string;
  private readonly testMode: boolean;
  private window?: BrowserWindow;
  private allowedOrigin?: string;

  public constructor(options: WindowManagerOptions) {
    this.preloadPath = options.preloadPath;
    this.rendererHtmlPath = options.rendererHtmlPath;
    this.testMode = options.testMode ?? false;
  }

  public async create(): Promise<BrowserWindow> {
    if (this.window && !this.window.isDestroyed()) {
      return this.window;
    }

    const mainWindow = new BrowserWindow({
      width: 1_360,
      height: 900,
      minWidth: 960,
      minHeight: 640,
      show: false,
      backgroundColor: '#10131a',
      title: this.testMode ? 'HarnessDeskApp [测试模式]' : 'HarnessDeskApp',
      webPreferences: {
        preload: this.preloadPath,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        webSecurity: true,
        allowRunningInsecureContent: false
      }
    });

    this.window = mainWindow;
    if (this.testMode) {
      mainWindow.on('page-title-updated', (event) => {
        event.preventDefault();
        mainWindow.setTitle('HarnessDeskApp [测试模式]');
      });
    }
    this.installNavigationGuards(mainWindow);
    await mainWindow.loadFile(this.rendererHtmlPath);
    return mainWindow;
  }

  public async loadEndpoint(endpoint: string): Promise<void> {
    const parsed = new URL(endpoint);
    if (!this.isLoopbackOrigin(parsed)) {
      throw new Error(`Refusing to load non-loopback Harness endpoint: ${parsed.origin}`);
    }

    if (!this.window || this.window.isDestroyed()) {
      throw new Error('The desktop window is not available.');
    }

    this.allowedOrigin = parsed.origin;
    await this.window.loadURL(parsed.toString());
  }

  public show(): void {
    if (this.window && !this.window.isDestroyed()) {
      this.window.show();
      this.window.focus();
    }
  }

  public sendStatus(status: RuntimeStatus): void {
    if (this.window && !this.window.isDestroyed()) {
      this.window.webContents.send('desktop:status', status);
    }
  }

  public getBrowserWindow(): BrowserWindow | undefined {
    return this.window;
  }

  public destroy(): void {
    if (this.window && !this.window.isDestroyed()) {
      this.window.destroy();
    }
    this.window = undefined;
    this.allowedOrigin = undefined;
  }

  private installNavigationGuards(mainWindow: BrowserWindow): void {
    const openExternalIfSafe = (url: string): void => {
      try {
        const parsed = new URL(url);
        if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) {
          void shell.openExternal(parsed.toString());
        }
      } catch {
        // Invalid and non-HTTPS links are intentionally ignored.
      }
    };

    const isAllowed = (url: string): boolean => {
      if (url.startsWith('file://')) {
        return path.basename(new URL(url).pathname) === path.basename(this.rendererHtmlPath);
      }
      try {
        return Boolean(this.allowedOrigin && new URL(url).origin === this.allowedOrigin);
      } catch {
        return false;
      }
    };

    mainWindow.webContents.on('will-navigate', (event, url) => {
      if (!isAllowed(url)) {
        event.preventDefault();
        openExternalIfSafe(url);
      }
    });
    mainWindow.webContents.on('will-redirect', (event, url) => {
      if (!isAllowed(url)) {
        event.preventDefault();
        openExternalIfSafe(url);
      }
    });
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
      openExternalIfSafe(url);
      return { action: 'deny' };
    });
    mainWindow.webContents.on('will-attach-webview', (event) => {
      event.preventDefault();
    });
    session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
      callback(false);
    });
  }

  private isLoopbackOrigin(url: URL): boolean {
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return false;
    }
    if (url.username || url.password || !url.port) {
      return false;
    }
    const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '::1';
  }
}
