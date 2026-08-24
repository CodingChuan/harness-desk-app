import type { DesktopBridge } from '../../preload/index';

declare global {
  interface Window {
    desktop: DesktopBridge;
  }
}

export {};
