import path from "path"
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import compression from 'vite-plugin-compression'

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  // 2026-12-30: local dev only. The backend's refresh cookie is SameSite=Strict, so the browser drops it when
  // localhost calls UAT directly and every page refresh logs out. Sending /api through the dev server keeps
  // it same-site. Off unless DEV_API_PROXY_TARGET is set (.env.development.local); never part of a build.
  const proxyTarget = command === 'serve' ? loadEnv(mode, process.cwd(), 'DEV_').DEV_API_PROXY_TARGET : undefined

  return {
  server: proxyTarget
    ? {
        // VITE_API_BASE_URL names this port, so fail instead of moving to another one.
        port: 5173,
        strictPort: true,
        proxy: { '/api': { target: proxyTarget, changeOrigin: true } },
      }
    : undefined,
  plugins: [
    react(),
    tailwindcss(),
    compression({
      algorithm: 'gzip',
      ext: '.gz',
    }),
    compression({
      algorithm: 'brotliCompress',
      ext: '.br',
    })
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          ui: ['@radix-ui/react-slot', '@radix-ui/react-label', 'lucide-react', 'clsx', 'tailwind-merge'],
          form: ['react-hook-form', 'zod', '@hookform/resolvers'],
          utils: ['axios', 'zustand', 'i18next', 'react-i18next'],
          maps: ['leaflet', 'react-leaflet']
        },
      },
    },
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: true,
        drop_debugger: true,
      },
    },
  },
}
})
