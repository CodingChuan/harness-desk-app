/**
 * 科研工具插件一键安装(macOS / Linux / Windows 共用核心)。
 *
 * 自动完成(全部幂等,重复运行安全):
 *   1. 构建插件(client bundle + host lib)
 *   2. 应用 ui-sidebar 补丁(可选增强:按钮独占一行;已应用则跳过)
 *   3. 重建 ui-sidebar client bundle
 *   4. 链接插件到 profile node_modules(Win 用 junction,无需管理员)
 *   5. 注册 cordis.patch.yml(幂等)
 *   6. 重启 dsh web(macOS 走 launchd;Windows 杀掉占用端口的进程后提示手动重启)
 *
 * 用法: node install.mjs
 * 环境变量: DSH_CHECKOUT / DSH_HOME / DSH_PROFILE / PLUGIN_DIR /
 *           NODE_BIN / NO_PATCH=1 / NO_RESTART=1 / ESBUILD_BIN
 */
import { execFileSync, spawn } from 'node:child_process'
import {
  existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const isWin = process.platform === 'win32'

const log = (...args) => console.log('[install]', ...args)
const warn = (...args) => console.warn('[install][warn]', ...args)
const fail = (msg) => { console.error('[install][error]', msg); process.exit(1) }

const noPatch = process.env.NO_PATCH === '1'
const noRestart = process.env.NO_RESTART === '1'

// ── 路径解析 ──────────────────────────────────────────────────────────────
const pluginDir = process.env.PLUGIN_DIR ?? here
const dshHome = process.env.DSH_HOME ?? join(homedir(), '.dsh')
const profileName = process.env.DSH_PROFILE ?? 'web'
const profileDir = join(dshHome, 'profiles', profileName)
const profileModules = join(dshHome, 'profiles', 'node_modules')
const patchFile = join(pluginDir, 'patches', 'ui-sidebar-footer-primary.diff')
const pluginLink = join(profileModules, 'dsh-repolish-article')

// DSH checkout 探测:环境变量优先,否则常见位置。
function detectCheckout() {
  if (process.env.DSH_CHECKOUT !== undefined && process.env.DSH_CHECKOUT !== '') {
    return process.env.DSH_CHECKOUT
  }
  const candidates = [
    join(homedir(), 'Documents/Codex/2026-08-21/https-github-com-deepseek-ai-deepseek/deepseek-harness'),
    join(homedir(), 'deepseek-harness'),
    join(homedir(), 'Documents/deepseek-harness'),
  ]
  for (const cand of candidates) {
    if (existsSync(join(cand, 'apps/cli/src/bin.ts'))) return cand
  }
  return undefined
}
const checkout = detectCheckout()
if (checkout === undefined) fail('找不到 DSH checkout,请设置环境变量 DSH_CHECKOUT')
if (!existsSync(profileDir)) fail(`profile 目录不存在: ${profileDir}`)
log(`DSH checkout: ${checkout}`)
log(`profile: ${profileDir}`)

// ── 1. 构建插件 ───────────────────────────────────────────────────────────
log('构建插件…')
try {
  execFileSync(process.execPath, [join(pluginDir, 'build.mjs')], { stdio: 'inherit', cwd: pluginDir })
} catch (error) {
  fail(`插件构建失败: ${error.message}`)
}
if (!existsSync(join(pluginDir, 'lib/client.js'))) fail('构建产物缺失: lib/client.js')

// ── 2. ui-sidebar 补丁(可选增强)──────────────────────────────────────────
const sidebarSlots = join(checkout, 'packages/client/ui-sidebar/src/client/contract/slots.ts')
if (noPatch) {
  log('跳过 ui-sidebar 补丁(NO_PATCH=1),按钮将显示在共享行')
} else if (!existsSync(sidebarSlots)) {
  warn('未找到 ui-sidebar 源码,跳过补丁(按钮将显示在共享行)')
} else if (readFileSync(sidebarSlots, 'utf8').includes('sidebar.footer.primary')) {
  log('ui-sidebar 补丁已应用,跳过')
} else {
  log('应用 ui-sidebar 补丁(独占一行增强)…')
  if (!existsSync(patchFile)) fail(`补丁文件不存在: ${patchFile}`)
  try {
    execFileSync('git', ['apply', '--check', patchFile], { cwd: checkout, stdio: 'pipe' })
    execFileSync('git', ['apply', patchFile], { cwd: checkout, stdio: 'pipe' })
  } catch (error) {
    fail(`补丁应用失败: ${error.message}(可设置 NO_PATCH=1 跳过)`)
  }
  // 重建 ui-sidebar client bundle(tsdown,平台无关探测)
  const sidebarDir = join(checkout, 'packages/client/ui-sidebar')
  try {
    const pnpmDir = join(checkout, 'node_modules/.pnpm')
    const tsdownDirs = readdirSync(pnpmDir).filter(name => name.startsWith('tsdown@')).sort()
    const latest = tsdownDirs[tsdownDirs.length - 1]
    if (latest !== undefined) {
      const tsdownCli = join(pnpmDir, latest, 'node_modules/tsdown/dist/run.mjs')
      log('重建 ui-sidebar client bundle…')
      execFileSync(process.execPath, [tsdownCli], { stdio: 'inherit', cwd: sidebarDir })
    } else {
      warn('未找到 tsdown,跳过 ui-sidebar bundle 重建;请手动运行 pnpm run build 或 dev:web')
    }
  } catch (error) {
    warn(`ui-sidebar bundle 重建失败(可稍后手动重建): ${error.message}`)
  }
}

// ── 3. 链接插件到 profile node_modules ────────────────────────────────────
mkdirSync(profileModules, { recursive: true })
let linkExists = false
try { linkExists = existsSync(pluginLink) || lstatSync(pluginLink).isSymbolicLink() } catch { /* not exists */ }
if (linkExists) {
  // 已存在:先移除再重建(Windows junction 不可覆盖)
  try { execFileSync(isWin ? 'rmdir' : 'rm', isWin ? [pluginLink] : ['-rf', pluginLink], { stdio: 'pipe' }) } catch { /* ignore */ }
}
try {
  symlinkSync(pluginDir, pluginLink, isWin ? 'junction' : 'dir')
  log(`插件已链接: ${pluginLink}`)
} catch (error) {
  fail(`创建插件链接失败: ${error.message}(Windows 可用管理员 PowerShell 运行,或手动执行 mklink /J)`)
}
// 让插件包内部能解析 @deepseek-ai/* 依赖(真实路径向上查找)
const pluginNodeModules = join(pluginDir, 'node_modules')
if (!existsSync(pluginNodeModules)) {
  try {
    symlinkSync(profileModules, pluginNodeModules, isWin ? 'junction' : 'dir')
    log('已建立插件 node_modules 链接(依赖解析)')
  } catch (error) {
    warn(`插件 node_modules 链接失败: ${error.message}`)
  }
}

// ── 4. 注册 cordis.patch.yml(幂等)────────────────────────────────────────
const patchYml = join(profileDir, 'cordis.patch.yml')
const block = `# 科研工具插件(dsh-repolish-article):host 行注册后,其 dsh.client 声明
# 自动把浏览器半区纳入 window.__DSH_BOOT__ 插件图。
- insert:
    - id: repolish-article
      name: 'dsh-repolish-article'
      inject: [webServer, skills, sessions, tools, agents, subagents]
`
const patchText = existsSync(patchYml) ? readFileSync(patchYml, 'utf8') : ''
if (patchText.includes('repolish-article')) {
  // 已注册:若旧注册缺少 agents/subagents(后台子代理必需),自动修复
  if (patchText.includes('repolish-article') && !patchText.includes('agents, subagents')) {
    const repaired = patchText.replace(
      /inject:\s*\[webServer,\s*skills,\s*sessions,\s*tools\]/u,
      'inject: [webServer, skills, sessions, tools, agents, subagents]',
    )
    if (repaired !== patchText) {
      writeFileSync(patchYml, repaired, 'utf8')
      log('cordis.patch.yml 旧注册已自动补全 agents/subagents 依赖')
    } else {
      log('cordis.patch.yml 已注册,跳过(未找到需修复的旧 inject)')
    }
  } else {
    log('cordis.patch.yml 已注册,跳过')
  }
} else {
  log('注册 cordis.patch.yml…')
  let content = patchText
  const trimmed = content.trim()
  const semanticText = content
    .split(/\r?\n/u)
    .map(line => line.replace(/\s*#.*$/u, '').trim())
    .filter(Boolean)
    .join('\n')
  if (semanticText === '') {
    // A profile may contain only explanatory comments before the first entry.
    // Keep those comments and append the sequence item so the YAML remains valid.
    content = content.replace(/\s*$/u, '') + '\n' + block
  } else if (semanticText === '[]') {
    // A newly generated profile includes explanatory comments before `[]`.
    // Preserve those comments and replace only the empty array marker.
    content = content.replace(/\[\s*\]\s*$/u, '') + block
  } else if (trimmed.endsWith(']')) {
    content = trimmed.slice(0, -1).replace(/\s*$/, '') + '\n' + block + ']\n'
  } else {
    fail('cordis.patch.yml 顶层不是数组,请手动添加以下内容:\n' + block)
  }
  writeFileSync(patchYml, content, 'utf8')
  log('cordis.patch.yml 已更新')
}

// ── 5. 重启 dsh web ───────────────────────────────────────────────────────
if (noRestart) {
  log('跳过重启(NO_RESTART=1);请手动重启 dsh web 后刷新浏览器')
} else if (isWin) {
  // Windows:杀掉占用 3080 端口的进程,然后提示手动重启(启动方式因安装而异)
  try {
    const netstat = execFileSync('netstat', ['-ano'], { encoding: 'utf8' })
    const pids = new Set()
    for (const line of netstat.split(/\r?\n/)) {
      if (line.includes(':3080') && line.includes('LISTENING')) {
        const pid = line.trim().split(/\s+/).pop()
        if (pid !== undefined && pid !== '') pids.add(pid)
      }
    }
    for (const pid of pids) {
      try { execFileSync('taskkill', ['/F', '/PID', pid], { stdio: 'pipe' }) } catch { /* ignore */ }
    }
    log(`已结束占用 3080 端口的进程(${[...pids].join(', ') || '无'})`)
  } catch { /* netstat unavailable */ }
  warn('请手动重启 dsh web(或重新打开 DeepSeek Harness),然后刷新浏览器')
} else {
  // macOS:launchd 服务存在 → 延迟重启。直接 kickstart -k 会立刻杀掉
  // 承载当前进程的服务(例如 agent 会话宿主),导致本脚本被中断;改为
  // 脚本退出后由独立子进程执行(sleep 5 后 kickstart)。
  try {
    const uid = process.getuid?.()
    const label = `gui/${uid}/ai.deepseek.harness.web`
    execFileSync('launchctl', ['print', label], { stdio: 'pipe' })
    log(`计划重启 dsh web(launchd: ${label},5 秒后自动执行)…`)
    const child = spawn('sh', ['-c', `sleep 5 && launchctl kickstart -k ${JSON.stringify(label)}`], {
      stdio: 'ignore',
      detached: true,
    })
    child.unref()
  } catch {
    warn('未检测到 launchd 服务,请手动重启 dsh web 后刷新浏览器')
  }
}

log('完成!浏览器刷新 http://127.0.0.1:3080 查看效果(侧边栏底部"科研工具")')
