/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly DEV: boolean;
  readonly PROD: boolean;
  readonly MODE: string;
  readonly STAGING?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
