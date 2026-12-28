import { defineConfig } from 'vite';
// Relative base so the site works from any GitHub Pages path.
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 1200 }, worker: { format: 'es' }, server: { port: 5178, strictPort: true, watch: { ignored: ['data', 'photos', 'docs', '.venv', 'pipeline', 'dist'].map(d => `${import.meta.dirname}/${d}/**`) } } });
