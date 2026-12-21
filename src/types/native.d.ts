export {};

declare global {
  interface Window {
    ndroidNative?: {
      openDownloadedInstaller(fileName: string): Promise<{ ok: boolean; error?: string }>;
      queueAutoInstall(fileName: string): Promise<{ ok: boolean; error?: string }>;
      uninstallApp(input: {
        manager: 'winget' | 'scoop' | 'choco';
        packageId: string;
      }): Promise<{ ok: boolean; error?: string; output?: string }>;
    };
  }
}
