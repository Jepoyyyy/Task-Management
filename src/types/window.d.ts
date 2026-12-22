import type { RtmBridgeApi } from '@shared/contracts';

declare global {
  interface Window {
    rtm?: RtmBridgeApi;
  }
}

export {};
