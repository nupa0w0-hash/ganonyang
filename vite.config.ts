import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve, relative, sep } from 'node:path'

function filesIn(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(directory, entry.name)
    return entry.isDirectory() ? filesIn(path) : [path]
  })
}

export default defineConfig({
  base: './',
  build: { emptyOutDir: false },
  optimizeDeps: {
    include: ['react', 'react-dom/client', 'lucide-react', 'fflate'],
    esbuildOptions: {
      plugins: [
        {
          name: 'explicit-relative-js',
          setup(build) {
            // Explicit filenames can be resolved without enumerating parent directories.
            build.onResolve({ filter: /^\.{1,2}\/.*\.m?js$/ }, (args) => {
              const file = resolve(args.resolveDir, args.path)
              if (existsSync(file)) return { path: file }
            })
          },
        },
      ],
    },
  },
  plugins: [
    react(),
    {
      name: 'ganonyang-offline-shell',
      apply: 'build',
      writeBundle(options, bundle) {
        const out = resolve(options.dir ?? 'dist')
        const sw = resolve(out, 'sw.js')
        const source = readFileSync(sw, 'utf8')
        const digest = createHash('sha256').update(source)
        const publicDir = resolve('public')
        const staticPaths = filesIn(publicDir).map((path) => relative(publicDir, path).split(sep).join('/'))
        const urls = Array.from(new Set([...Object.keys(bundle), ...staticPaths]))
          .filter((path) => path !== 'sw.js')
          .sort()
          .map((path) => {
            digest.update(path).update(readFileSync(resolve(out, path)))
            return './' + path
          })
        writeFileSync(
          sw,
          source
            .replace('__BUILD_VERSION__', digest.digest('hex').slice(0, 16))
            .replace(/\/\* PRECACHE \*\/ \[[^\n]+\]/, JSON.stringify(urls)),
        )
      },
    },
  ],
})
