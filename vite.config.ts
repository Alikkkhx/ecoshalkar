import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const { VERCEL_PROJECT_PRODUCTION_URL, VERCEL_URL } = loadEnv(mode, '.', 'VERCEL_')
  const domain = VERCEL_PROJECT_PRODUCTION_URL || VERCEL_URL
  const origin = domain && /^[a-z0-9.-]+$/i.test(domain) ? 'https://' + domain : ''

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'ecoshalkar-open-graph',
        transformIndexHtml(html) {
          if (!origin) return html
          return {
            html: html.replace('content="/social-preview.jpg"', `content="${origin}/social-preview.jpg"`),
            tags: [{ tag: 'meta', attrs: { property: 'og:url', content: origin + '/' } }],
          }
        },
      },
    ],
  }
})
