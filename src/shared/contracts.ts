export type RuntimeState =
  | 'idle'
  | 'starting'
  | 'ready'
  | 'failed'
  | 'stopping'
  | 'stopped';

export interface RuntimeFailure {
  code: string;
  message: string;
  details?: string;
}

export interface RuntimeStatus {
  state: RuntimeState;
  message: string;
  endpoint?: string;
  failure?: RuntimeFailure;
  harnessVersion?: string;
  nodeVersion?: string;
}

export interface DesktopInfo {
  appVersion: string;
  harnessVersion: string;
  nodeVersion: string;
  packaged: boolean;
  dataDir: string;
  logsDir: string;
}

export type AppUpdateState =
  | 'unconfigured'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'installing'
  | 'error';

export interface AppUpdateStatus {
  state: AppUpdateState;
  message: string;
  currentVersion: string;
  channel: 'stable' | 'beta';
  latestVersion?: string;
  releaseName?: string;
  releaseUrl?: string;
  assetName?: string;
  progress?: number;
  errorCode?: string;
}

export const IPC_CHANNELS = {
  status: 'desktop:status',
  getInfo: 'desktop:get-info',
  retry: 'desktop:retry',
  openLogs: 'desktop:open-logs',
  appUpdate: {
    status: 'desktop:app-update:status',
    getState: 'desktop:app-update:get-state',
    check: 'desktop:app-update:check',
    download: 'desktop:app-update:download',
    install: 'desktop:app-update:install'
  }
} as const;

export type IpcChannel =
  | (typeof IPC_CHANNELS)[Exclude<keyof typeof IPC_CHANNELS, 'appUpdate'>]
  | (typeof IPC_CHANNELS.appUpdate)[keyof typeof IPC_CHANNELS.appUpdate];
