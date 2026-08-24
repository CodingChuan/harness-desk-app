import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '../shared/contracts';
import type { AppUpdateStatus, DesktopInfo, RuntimeStatus } from '../shared/contracts';

export interface AppUpdateBridge {
  getState(): Promise<AppUpdateStatus>;
  check(): Promise<AppUpdateStatus>;
  download(): Promise<AppUpdateStatus>;
  install(): Promise<AppUpdateStatus>;
  onState(listener: (status: AppUpdateStatus) => void): () => void;
}

export interface DesktopBridge {
  getInfo(): Promise<DesktopInfo>;
  retry(): Promise<void>;
  openLogs(): Promise<void>;
  onStatus(listener: (status: RuntimeStatus) => void): () => void;
  appUpdate: AppUpdateBridge;
}

const bridge: DesktopBridge = {
  getInfo: () => ipcRenderer.invoke(IPC_CHANNELS.getInfo),
  retry: () => ipcRenderer.invoke(IPC_CHANNELS.retry),
  openLogs: () => ipcRenderer.invoke(IPC_CHANNELS.openLogs),
  onStatus: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, status: RuntimeStatus): void => {
      listener(status);
    };
    ipcRenderer.on(IPC_CHANNELS.status, handler);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.status, handler);
  },
  appUpdate: {
    getState: () => ipcRenderer.invoke(IPC_CHANNELS.appUpdate.getState),
    check: () => ipcRenderer.invoke(IPC_CHANNELS.appUpdate.check),
    download: () => ipcRenderer.invoke(IPC_CHANNELS.appUpdate.download),
    install: () => ipcRenderer.invoke(IPC_CHANNELS.appUpdate.install),
    onState: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, status: AppUpdateStatus): void => {
        listener(status);
      };
      ipcRenderer.on(IPC_CHANNELS.appUpdate.status, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.appUpdate.status, handler);
    }
  }
};

contextBridge.exposeInMainWorld('desktop', bridge);
