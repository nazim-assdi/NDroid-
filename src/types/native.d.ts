export {};

declare global {
  interface Window {
    ndroidNative?: {
      openDownloadedInstaller(fileName: string): Promise<{ ok: boolean; error?: string }>;
    };
  }
}
