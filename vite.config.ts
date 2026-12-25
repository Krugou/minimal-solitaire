import { defineConfig } from 'vite';
import pwa from './pwa-plugin.js';

// Relative base so the build works at https://<user>.github.io/<repo>/ and anywhere else.
export default defineConfig({ plugins: [pwa()], base: './' });
