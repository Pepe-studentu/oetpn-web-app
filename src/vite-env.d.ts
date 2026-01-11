/// <reference types="vite/client" />

// SharedWorker URL import types for Vite
declare module '*?sharedworker&url' {
  const workerUrl: string;
  export default workerUrl;
}

declare module '*?worker&url' {
  const workerUrl: string;
  export default workerUrl;
}

// SharedWorkerGlobalScope types (for the worker file)
interface SharedWorkerGlobalScope extends WorkerGlobalScope {
  onconnect: ((this: SharedWorkerGlobalScope, ev: MessageEvent) => any) | null;
}

declare const self: SharedWorkerGlobalScope;
