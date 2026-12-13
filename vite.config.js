import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// Unique build identifier shared between dist/version.json and __APP_VERSION__
const APP_VERSION = String(Date.now())

/**
 * Emits dist/version.json during production builds so the client runtime
 * can detect newly deployed builds without relying on server cache headers.
 */
function versionJsonPlugin(version) {
  return {
    name: 'version-json-plugin',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ version }, null, 2),
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), versionJsonPlugin(APP_VERSION)],
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
    dedupe: ['react', 'react-dom'],
  },
  optimizeDeps: {
    include: ['react', 'react-dom', 'react-router-dom', 'zustand'],
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5001',
        changeOrigin: true,
        secure: false,
      },
    },
  },
  build: {
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        entryFileNames: 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]',
        manualChunks(id) {
          if (id.includes('node_modules')) {
            return 'vendor';
          }
        },
      },
    },
  },
})