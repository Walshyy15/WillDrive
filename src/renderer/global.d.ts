import type { WillDriveAPI } from '../preload/index';

declare global {
  interface Window {
    willdrive: WillDriveAPI;
  }
}

export {};
