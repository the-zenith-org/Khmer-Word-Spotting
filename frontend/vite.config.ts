
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const pdfjsWasmDir = path.resolve(__dirname, 'node_modules/pdfjs-dist/wasm')

function pdfjsWasmPlugin(): Plugin {
  const mountPath = '/pdfjs/wasm/'

  const getMimeType = (filename: string) => {
    if (filename.endsWith('.wasm')) return 'application/wasm'
    if (filename.endsWith('.js') || filename.endsWith('.mjs')) return 'text/javascript'
    return 'application/octet-stream'
  }

  return {
    name: 'pdfjs-wasm-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = req.url?.split('?')[0] ?? ''
        if (!rawUrl.startsWith(mountPath)) return next()

        const requested = rawUrl.slice(mountPath.length)
        const safeName = path.basename(requested)
        if (!safeName || safeName !== requested) {
          res.statusCode = 400
          res.end('Invalid asset path')
          return
        }

        const filePath = path.join(pdfjsWasmDir, safeName)
        if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
          res.statusCode = 404
          res.end('Not found')
          return
        }

        res.setHeader('Content-Type', getMimeType(safeName))
        fs.createReadStream(filePath).pipe(res)
      })
    },
    generateBundle() {
      if (!fs.existsSync(pdfjsWasmDir)) return
      for (const entry of fs.readdirSync(pdfjsWasmDir)) {
        if (!entry.endsWith('.wasm') && !entry.endsWith('.js')) continue
        const filePath = path.join(pdfjsWasmDir, entry)
        this.emitFile({
          type: 'asset',
          fileName: `pdfjs/wasm/${entry}`,
          source: fs.readFileSync(filePath),
        })
      }
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), pdfjsWasmPlugin()],
  server: {
    host: true,
    port: 5173,
    watch: {
      usePolling: true,
    },
  },
})

