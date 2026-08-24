// Build the plugin's two halves with the esbuild CLI (resolved from the DSH
// checkout's pnpm store; override with the ESBUILD_BIN env var):
//  - lib/index.js   host half (Node; npm packages stay external)
//  - lib/client.js  browser client bundle (module-table externals stay require()s,
//                   wrapped in the window.__ModuleLoader__.load handoff the shell expects)
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
mkdirSync(join(here, 'lib'), { recursive: true })

// The DSH checkout's pnpm store, overridable for other installs.
const CHECKOUT = process.env.DSH_CHECKOUT
  ?? '/Users/mengchuancao/Documents/Codex/2026-08-21/https-github-com-deepseek-ai-deepseek/deepseek-harness'
const isWin = process.platform === 'win32'

/** Locate the esbuild native binary in the checkout's pnpm store (platform-aware). */
function findEsbuild() {
  if (process.env.ESBUILD_BIN !== undefined && process.env.ESBUILD_BIN !== '') return process.env.ESBUILD_BIN
  const arch = `${process.platform}-${process.arch}` // darwin-arm64 | win32-x64 | linux-x64 ...
  const pnpmDir = join(CHECKOUT, 'node_modules/.pnpm')
  try {
    const candidates = readdirSync(pnpmDir)
      .filter(name => name.startsWith(`@esbuild+${arch}@`))
      .sort()
    const latest = candidates[candidates.length - 1]
    if (latest !== undefined) {
      const bin = join(pnpmDir, latest, 'node_modules/@esbuild', arch, 'bin', isWin ? 'esbuild.exe' : 'esbuild')
      if (existsSync(bin)) return bin
    }
  } catch { /* fall through to PATH */ }
  return 'esbuild'
}

const esbuildBin = findEsbuild()

function run(args) {
  execFileSync(esbuildBin, args, { stdio: 'inherit', cwd: here })
}

const PLATFORM_EXTERNALS = [
  'react', 'react/jsx-runtime', 'react-dom', 'react-dom/client',
  '@deepseek-ai/cordis',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-runtime/client',
]

// Host half: plain Node ESM; every npm package resolves from the runtime install.
run([
  'src/index.ts',
  '--bundle', '--platform=node', '--format=esm', '--target=es2022',
  '--outfile=lib/index.js', '--sourcemap', '--packages=external',
])

// Client half: CJS bundle loaded by the browser module system.
const externalArgs = PLATFORM_EXTERNALS.flatMap(name => ['--external:' + name])
run([
  'src/client/index.tsx',
  '--bundle', '--platform=browser', '--format=cjs', '--target=es2022',
  '--outfile=lib/client.js', '--sourcemap', '--jsx=automatic',
  ...externalArgs,
  '--banner:js=var module = { exports: {} }; var exports = module.exports; window.__ModuleLoader__.load({ id: "dsh-repolish-article", factory: (require) => {',
  '--footer:js=return module.exports; } });',
])

console.log('built lib/index.js (host) and lib/client.js (browser)')
