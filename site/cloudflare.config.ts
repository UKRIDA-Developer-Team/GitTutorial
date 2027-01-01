import { defineConfig } from 'cf/config';

export default defineConfig(({ mode }) => ({
  worker: {
    name: mode === 'development' ? 'gittutorial-dev' : 'gittutorial',
    compatibilityDate: '2026-08-04',
    compatibilityFlags: ['nodejs_compat'],
  },
}));
