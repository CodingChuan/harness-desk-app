import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  app,
  BrowserWindow,
  ipcMain,
  shell
} from 'electron';
import {
  IPC_CHANNELS,
  type AppUpdateStatus,
  type DesktopInfo,
  type RuntimeStatus
} from '../shared/contracts';
import {
  getDefaultDshHome,
  getDefaultLogDirectory,
  normalizeRuntimeError,
  RuntimeController,
  type RuntimeLogger
} from './runtime-controller';
import { resolveRuntimePaths, type RuntimePaths } from './runtime-paths';
import { WindowManager } from './window-manager';
import { AppUpdater } from './app-updater';
import { BuiltinPluginManager } from './builtin-plugin';
import { ProfileSeedManager } from './profile-seed';
import { applyTaskBoardCompat } from './task-board-compat';

class DesktopFileLogger implements RuntimeLogger {
  private readonly filePath: string;
  private queue: Promise<void> = Promise.resolve();

  public constructor(logsDir: string) {
    this.filePath = path.join(logsDir, 'desktop', `main-${new Date().toISOString().slice(0, 10)}.log`);
  }

  public info(message: string, metadata?: Record<string, unknown>): void {
    this.write('info', message, metadata);
  }

  public warn(message: string, metadata?: Record<string, unknown>): void {
    this.write('warn', message, metadata);
  }

  public error(message: string, metadata?: Record<string, unknown>): void {
    this.write('error', message, metadata);
  }

  public async flush(): Promise<void> {
    await this.queue;
  }

  private write(level: string, message: string, metadata?: Record<string, unknown>): void {
    const sanitizedMetadata = metadata
      ? Object.fromEntries(
          Object.entries(metadata).map(([key, value]) => {
            if (/(key|token|secret|password|authorization|credential)/i.test(key)) {
              return [key, '[REDACTED]'];
            }
            return [key, value];
          })
        )
      : undefined;
    const line = JSON.stringify({
      time: new Date().toISOString(),
      level,
      message,
      ...(sanitizedMetadata ? { metadata: sanitizedMetadata } : {})
    });
    this.queue = this.queue
      .then(async () => {
        await fsp.mkdir(path.dirname(this.filePath), { recursive: true });
        await fsp.appendFile(this.filePath, `${line}\n`, 'utf8');
      })
      .catch(() => undefined);
  }
}

let mainWindow: BrowserWindow | undefined;
let windowManager: WindowManager | undefined;
let runtimeController: RuntimeController | undefined;
let runtimePaths: RuntimePaths | undefined;
let dataDir = '';
let logsDir = '';
let logger: DesktopFileLogger | undefined;
let appUpdater: AppUpdater | undefined;
let runtimeStart: Promise<void> | undefined;
let shutdownPromise: Promise<void> | undefined;
let isQuitting = false;
const testMode = process.env.DSH_DESKTOP_TEST_MODE === '1';

function configureApplicationMode(): void {
  if (!testMode) {
    return;
  }
  const override = process.env.DSH_DESKTOP_DATA_DIR?.trim();
  const testDataDir = override
    ? path.resolve(override)
    : path.join(app.getPath('appData'), 'HarnessDeskApp-Dev');
  app.setName('HarnessDeskApp Test');
  app.setPath('userData', testDataDir);
}

configureApplicationMode();

function getHarnessVersion(): string {
  if (!runtimePaths) {
    return '未准备';
  }
  const packageJson = path.join(path.dirname(runtimePaths.dshEntry), '..', 'package.json');
  try {
    const parsed = JSON.parse(fs.readFileSync(packageJson, 'utf8')) as { version?: string };
    return parsed.version ?? '未知';
  } catch {
    return '未准备';
  }
}

function getNodeVersion(): string {
  if (!runtimePaths || !fs.existsSync(runtimePaths.nodePath)) {
    return '未准备';
  }
  try {
    return execFileSync(runtimePaths.nodePath, ['--version'], {
      windowsHide: true,
      encoding: 'utf8'
    }).trim();
  } catch {
    return '未知';
  }
}

function getDesktopInfo(): DesktopInfo {
  return {
    appVersion: app.getVersion(),
    harnessVersion: getHarnessVersion(),
    nodeVersion: getNodeVersion(),
    packaged: app.isPackaged,
    dataDir,
    logsDir
  };
}

function broadcastStatus(status: RuntimeStatus): void {
  windowManager?.sendStatus(status);
}

function broadcastAppUpdateStatus(status: AppUpdateStatus): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(IPC_CHANNELS.appUpdate.status, status);
  }
}

async function startRuntime(): Promise<void> {
  if (!runtimeController || !windowManager || runtimeStart) {
    return runtimeStart ?? Promise.resolve();
  }

  runtimeStart = (async () => {
    try {
      const endpoint = await runtimeController!.start();
      await windowManager!.loadEndpoint(endpoint.origin);
      windowManager!.show();
    } catch (error) {
      const failure = normalizeRuntimeError(error);
      logger?.error('Desktop startup failed.', {
        code: failure.code,
        message: failure.message
      });
      broadcastStatus({ state: 'failed', message: failure.message, failure });
      windowManager!.show();
    }
  })().finally(() => {
    runtimeStart = undefined;
  });

  return runtimeStart;
}

async function retryRuntime(): Promise<void> {
  if (!runtimeController) {
    return;
  }
  await runtimeController.stop();
  await startRuntime();
}

async function shutdown(): Promise<void> {
  if (shutdownPromise) {
    return shutdownPromise;
  }
  shutdownPromise = (async () => {
    logger?.info('Desktop shutdown requested.');
    await runtimeController?.stop();
    await logger?.flush?.();
  })();
  return shutdownPromise;
}

async function initialize(): Promise<void> {
  app.setAppUserModelId(testMode ? 'com.harnessdesk.app.test' : 'com.harnessdesk.app');
  dataDir = app.getPath('userData');
  logsDir = getDefaultLogDirectory(dataDir);
  logger = new DesktopFileLogger(logsDir);
  runtimePaths = resolveRuntimePaths({
    packaged: app.isPackaged,
    appPath: app.getAppPath(),
    resourcesPath: process.resourcesPath
  });

  const dshHome = getDefaultDshHome(dataDir);
  const profileSeed = new ProfileSeedManager({
    dshHome,
    profile: 'web',
    packaged: app.isPackaged,
    appPath: app.getAppPath(),
    resourcesPath: process.resourcesPath,
    runtimeRoot: runtimePaths.runtimeRoot,
    logger
  });
  try {
    const profileSeedResult = await profileSeed.ensure();
    logger.info('Profile seed startup result.', {
      status: profileSeedResult.status,
      reason: profileSeedResult.reason,
      localPackages: profileSeedResult.localPackages,
      runtimeLinks: profileSeedResult.runtimeLinks
    });
  } catch (error) {
    logger.warn('Profile seed could not be applied; continuing existing startup.', {
      code: error instanceof Error && 'code' in error ? String((error as { code?: unknown }).code) : 'PROFILE_SEED_ERROR',
      message: error instanceof Error ? error.message : String(error)
    });
  }

  const builtinPlugin = new BuiltinPluginManager({
    dshHome,
    profile: 'web',
    packaged: app.isPackaged,
    appPath: app.getAppPath(),
    resourcesPath: process.resourcesPath,
    logger
  });
  try {
    await builtinPlugin.ensure();
  } catch (error) {
    logger.warn('Built-in desktop updater could not be installed.', {
      code: error instanceof Error && 'code' in error ? String((error as { code?: unknown }).code) : 'BUILTIN_PLUGIN_ERROR',
      message: error instanceof Error ? error.message : String(error)
    });
  }
  const taskBoardCompat = await applyTaskBoardCompat({
    dshHome,
    profile: 'web',
    logger
  });
  logger.info('Task board compatibility patch result.', { ...taskBoardCompat });

  const preloadPath = path.join(__dirname, '../preload/index.js');
  const rendererHtmlPath = path.join(__dirname, '../renderer/index.html');
  windowManager = new WindowManager({ preloadPath, rendererHtmlPath, testMode });

  runtimeController = new RuntimeController({
    runtimePaths,
    dshHome,
    logsDir,
    logger,
    onStatus: broadcastStatus
  });
  broadcastStatus(runtimeController.getStatus());

  appUpdater = new AppUpdater({
    appVersion: app.getVersion(),
    packaged: app.isPackaged,
    configPath: path.join(app.getAppPath(), 'config', 'update-source.json'),
    tempDirectory: path.join(app.getPath('temp'), 'HarnessDeskApp-updates'),
    logger,
    quit: () => app.quit()
  });
  appUpdater.subscribe(broadcastAppUpdateStatus);
  broadcastAppUpdateStatus(appUpdater.getState());

  ipcMain.handle(IPC_CHANNELS.getInfo, () => getDesktopInfo());
  ipcMain.handle(IPC_CHANNELS.retry, () => retryRuntime());
  ipcMain.handle(IPC_CHANNELS.openLogs, async () => {
    const result = await shell.openPath(logsDir);
    if (result) {
      throw new Error(result);
    }
  });
  ipcMain.handle(IPC_CHANNELS.appUpdate.getState, () => appUpdater?.getState());
  ipcMain.handle(IPC_CHANNELS.appUpdate.check, () => appUpdater?.check());
  ipcMain.handle(IPC_CHANNELS.appUpdate.download, () => appUpdater?.download());
  ipcMain.handle(IPC_CHANNELS.appUpdate.install, () =>
    appUpdater?.install(async () => {
      await runtimeController?.stop();
    })
  );

  // Register IPC before loading the renderer so its first request cannot race
  // desktop startup, which is especially visible with the Vite development server.
  mainWindow = await windowManager.create();

  if (testMode) {
    mainWindow.webContents.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown') {
        return;
      }
      const key = input.key.toLowerCase();
      if (key === 'f12') {
        event.preventDefault();
        mainWindow?.webContents.toggleDevTools();
      } else if (key === 'f5') {
        event.preventDefault();
        mainWindow?.webContents.reloadIgnoringCache();
      } else if (input.control && input.shift && key === 'h') {
        event.preventDefault();
        void retryRuntime();
      } else if (input.control && input.shift && key === 'l') {
        event.preventDefault();
        void shell.openPath(logsDir);
      }
    });
    logger.info('Test mode enabled.', { dataDir });
  }

  mainWindow.on('closed', () => {
    mainWindow = undefined;
  });
  await startRuntime();
  if (appUpdater.shouldCheckOnStartup()) {
    setTimeout(() => {
      void appUpdater?.check(true);
    }, 3_000);
  }
}

const singleInstance = app.requestSingleInstanceLock();
if (!singleInstance) {
  app.quit();
} else {
  app.on('second-instance', () => {
    windowManager?.show();
  });
  app.whenReady().then(() => initialize()).catch((error: unknown) => {
    const failure = normalizeRuntimeError(error);
    logger?.error('Desktop initialization failed.', {
      code: failure.code,
      message: failure.message
    });
    windowManager?.show();
  });
  app.on('activate', () => {
    windowManager?.show();
  });
  app.on('before-quit', (event) => {
    if (isQuitting) {
      return;
    }
    event.preventDefault();
    isQuitting = true;
    void shutdown().finally(() => app.quit());
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
