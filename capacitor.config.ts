import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.ntech.ndroid',
  appName: 'N-Droid',
  webDir: 'dist',
  android: { allowMixedContent: false },
  plugins: { CapacitorHttp: { enabled: true } },
};

export default config;
