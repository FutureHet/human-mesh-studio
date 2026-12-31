import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/human-mesh-studio/',
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
  },
});
