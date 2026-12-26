import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'ai.regainapp.focus',
  appName: 'Freegain',
  webDir: 'dist',
  backgroundColor: '#0B0F14',
  android: {
    backgroundColor: '#0B0F14',
  },
  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
  },
};

export default config;
