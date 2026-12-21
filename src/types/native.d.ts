export {};

declare global {
  interface Window {
    ndroidNative?: {
      openDownloadedInstaller(fileName: string): Promise<{ ok: boolean; error?: string }>;
      queueAutoInstall(fileName: string): Promise<{ ok: boolean; error?: string }>;
      installApp(input: {
        manager: 'winget' | 'scoop' | 'choco';
        packageId: string;
        scope: 'user' | 'machine';
        silent: boolean;
        acceptAgreements: boolean;
      }): Promise<{ ok: boolean; error?: string; output?: string }>;
      uninstallApp(input: {
        manager: 'winget' | 'scoop' | 'choco';
        packageId: string;
      }): Promise<{ ok: boolean; error?: string; output?: string }>;
    };
  }
}
