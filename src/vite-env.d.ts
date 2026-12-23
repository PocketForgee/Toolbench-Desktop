/// <reference types="vite/client" />

/** package.json version, set by vite.config.ts. */
declare const __APP_VERSION__: string;

/** True only in the Windows bundle, so what is behind it never reaches the phone. */
declare const __PC__: boolean;
