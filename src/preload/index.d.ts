import type { ZentrixApi } from "../shared/types";

declare global {
  interface Window {
    zentrix: ZentrixApi;
  }
}

export {};
