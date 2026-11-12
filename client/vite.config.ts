import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // 5391/5001 so PeakForm can run alongside ShapeShift (5173/5000), Portfolio and CoffeShopWebsite.
    port: 5391,
    strictPort: true,
    // Same-origin API calls so auth cookies work without CORS juggling.
    proxy: {
      '/api': 'http://localhost:5001',
      '/uploads': 'http://localhost:5001',
    },
  },
})
