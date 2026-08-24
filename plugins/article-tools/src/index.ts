/**
 * 科研论文助手 — host half.
 *
 * Mounts three built-in skills (repolish-article, nature-reviewer,
 * nature-academic-search) from this package's `skills/` directory, exposes the
 * browser upload/download/open endpoints under /repolish/*, and registers the
 * `repolish_report` model tool so an agent can publish produced artifact paths
 * back to the panel.
 */
import { spawn } from 'node:child_process'
import { createReadStream, statSync, cpSync, existsSync, readdirSync } from 'node:fs'
import { mkdir, writeFile, stat } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { dirname, extname, isAbsolute, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Context } from '@deepseek-ai/cordis'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { defineTool } from '@deepseek-ai/dsh-tools'
import * as SkillFilesystem from '@deepseek-ai/dsh-skill-filesystem'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { artifactPathKey, dedupeArtifactPaths } from './artifact-paths'

/** Stable Cordis plugin name (row id in the profile patch). */
export const name = 'repolish-article'

/** Services required by the host half. */
export const inject = ['webServer', 'skills', 'sessions', 'tools', 'agents', 'subagents']

/** The skills directory inside this package (resolved through the real path, symlink-proof). */
const SKILLS_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'skills')

/** Uploaded manuscripts live under <cwd>/.dsh/repolish-article/uploads/<sessionId>/. */
const REL_UPLOADS = join('.dsh', 'repolish-article', 'uploads')

/** Max upload size (base64 payload) — 128 MiB is far beyond any manuscript. */
const MAX_UPLOAD_BYTES = 128 * 1024 * 1024

/** Per-session produced artifact paths, latest first, capped. */
const producedBySession = new Map<SessionId, { at: number; path: string }[]>()
const PRODUCED_CAP = 200

/** childSessionId → parent uploads root + resolved output dir + settled flag + task start time
 *  (artifacts may live under the parent's uploads dir or the resolved output dir;
 *   per-task filtering uses startedAt). */
const childParents = new Map<SessionId, {
  uploadsRoot: string
  outputDir: string
  settled: boolean
  startedAt: number
}>()

/** 辅助/临时文件扩展名:不视为交付产物(面板列表与导出均排除)。 */
const AUX_EXT = ['.py', '.pyc', '.sh', '.tmp', '.bak', '.txt']

/** Whether a path is inside the session's working directory (loopback-trust model). */
function withinCwd(cwd: string, path: string): boolean {
  const resolved = resolve(path)
  return resolved === cwd || resolved.startsWith(cwd + sep)
}

/**
 * Whether a path may be served for download/open. A path is allowed when it
 * lies inside the session's working directory, OR inside the plugin's upload/
 * deliverables tree (.dsh/repolish-article/...), OR inside a registered task
 * output directory (e.g. the Desktop, where artifacts are now generated
 * directly). The uploads tree is matched structurally rather than through the
 * caller's cwd (a legacy subagent id may no longer resolve to its cwd).
 */
function allowedArtifactPath(cwd: string, path: string, extraRoots: readonly string[] = []): boolean {
  const resolved = resolve(path)
  if (withinCwd(cwd, resolved)) return true
  if (resolved.includes(`${sep}.dsh${sep}repolish-article${sep}`)) return true
  for (const root of extraRoots) {
    if (root !== '' && withinCwd(resolve(root), resolved)) return true
  }
  return false
}

/** Resolve the session's working directory, falling back to the dsh home dir. */
function sessionCwd(ctx: Context, sessionId: SessionId): string {
  const sessions = ctx.get('sessions') as { get(id: SessionId): { header: { cwd?: string } } | undefined } | undefined
  const header = sessions?.get(sessionId)?.header
  if (header?.cwd !== undefined && isAbsolute(header.cwd)) {
    const cwd = resolve(header.cwd)
    // Guard against legacy workspaces recorded with a trailing space: if the
    // trimmed path is a real directory, use it (trailing spaces in cwd break
    // every downstream path and confuse model file handling).
    const trimmed = cwd.replace(/[ \t]+$/u, '')
    if (trimmed !== cwd) {
      try {
        if (statSync(trimmed).isDirectory()) return trimmed
      } catch { /* trimmed path missing: keep the recorded cwd */ }
    }
    return cwd
  }
  return resolve(process.env.DSH_HOME ?? join(process.env.HOME ?? '/', '.dsh'))
}

/** Whether the given cwd is the dshHome fallback (no real session workspace). */
function isFallbackCwd(cwd: string): boolean {
  return cwd === resolve(process.env.DSH_HOME ?? join(process.env.HOME ?? '/', '.dsh'))
}

/**
 * Resolve the platform's default Desktop directory.
 * - Windows: queries the Shell "Desktop" special folder via PowerShell, which
 *   respects OneDrive redirection (fallback: USERPROFILE\Desktop).
 * - macOS / Linux: $HOME/Desktop (Linux honors XDG_DESKTOP_DIR when set).
 */
function defaultDesktopDir(): string {
  const home = process.env.HOME ?? process.env.USERPROFILE ?? ''
  if (process.platform === 'win32') {
    try {
      const out = execFileSync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', "[Environment]::GetFolderPath('Desktop')"],
        { encoding: 'utf8', windowsHide: true, timeout: 10000 },
      )
      const path = out.trim().split(/\r?\n/u)[0] ?? ''
      if (path !== '' && isAbsolute(path)) return path
    } catch { /* fall through to the conventional path */ }
    return join(home || 'C:\\Users\\default', 'Desktop')
  }
  if (process.platform === 'linux') {
    const xdg = process.env.XDG_DESKTOP_DIR
    if (xdg !== undefined && xdg !== '' && isAbsolute(xdg)) return xdg
  }
  return join(home || '/', 'Desktop')
}

/** Sanitize an uploaded file name to a plain basename. */
function safeFileName(name: string): string {
  const base = name.split(/[\\/]/u).pop() ?? 'upload'
  return base.replace(/[^\w.\- ()[\]]/gu, '_').slice(0, 200) || 'upload'
}

/** Collect and parse a JSON request body with a size cap. */
async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buffer.length
    if (total > MAX_UPLOAD_BYTES) {
      throw new Error('payload too large')
    }
    chunks.push(buffer)
  }
  const text = Buffer.concat(chunks).toString('utf8')
  const parsed: unknown = JSON.parse(text)
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('expected a JSON object body')
  }
  return parsed as Record<string, unknown>
}

/** Write a JSON response. */
function json(res: ServerResponse, status: number, value: unknown): void {
  const body = JSON.stringify(value)
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(body) })
  res.end(body)
}

/** Open a file or folder in the host OS file manager. */
function openInHost(path: string): void {
  const command = process.platform === 'darwin'
    ? ['open', [path]]
    : process.platform === 'win32'
      ? ['cmd', ['/c', 'start', '', path]]
      : ['xdg-open', [path]]
  const [program, args] = command as [string, string[]]
  const child = spawn(program, args, { stdio: 'ignore', detached: true })
  child.on('error', () => { /* non-fatal */ })
  child.unref()
}

/** Record produced artifact paths for a session (latest first, deduped). */
function recordProduced(sessionId: SessionId, paths: readonly string[]): void {
  const existing = producedBySession.get(sessionId) ?? []
  const known = new Set(existing.map(row => row.path))
  const merged = [...existing]
  for (const path of paths) {
    if (path === '' || known.has(path)) continue
    known.add(path)
    merged.unshift({ at: Date.now(), path })
  }
  producedBySession.set(sessionId, merged.slice(0, PRODUCED_CAP))
}

/**
 * Plugin body.
 * @param ctx - host context.
 */
export function apply(ctx: Context): void {
  // ── Built-in skills: one filesystem provider instance over this package's skills/ ──
  ctx.plugin(SkillFilesystem, {
    providerName: 'repolish-builtin',
    includeDefaultRoots: false,
    customSkillDirs: [SKILLS_ROOT],
    watch: false,
  })

  // ── Auto-collect produced files from mutation tools (write/edit). Two
  //  signals: the tool/call arguments carry `file_path` (works for file
  //  creation, where tool/result meta has empty diffs), and tool/result meta
  //  carries `{ diffs: [{ path, ... }] }` for edits. Together the panel sees
  //  artifacts even when the agent never calls repolish_report.
  ctx.on('session/event', (session, event) => {
    if (event.type === 'tool/call') {
      const name = event.data.name
      if (name === 'write' || name === 'edit' || name === 'str_replace_editor') {
        try {
          const args = JSON.parse(event.data.arguments) as Record<string, unknown>
          if (typeof args.file_path === 'string' && args.file_path !== '') {
            recordProduced(session.id, [args.file_path])
          }
        } catch { /* malformed arguments JSON: ignore */ }
      }
      return
    }
    if (event.type !== 'tool/result') return
    const meta = event.data.meta
    if (typeof meta !== 'object' || meta === null || Array.isArray(meta)) return
    const diffs = (meta as Record<string, unknown>).diffs
    if (!Array.isArray(diffs)) return
    const paths: string[] = []
    for (const diff of diffs) {
      if (typeof diff === 'object' && diff !== null) {
        const path = (diff as Record<string, unknown>).path
        if (typeof path === 'string' && path !== '') paths.push(path)
      }
    }
    if (paths.length > 0) recordProduced(session.id, paths)
  })

  // ── Model tool: the agent reports produced artifact paths after a task. ──
  ctx.tools.register(defineTool({
    name: 'repolish_report',
    description: 'Report the absolute file paths of every artifact produced by the current repolish/review/literature-search task, after saving them to disk. Call this once at the end of the task.',
    parameters: {
      paths: {
        type: 'array',
        items: { type: 'string' },
        required: true,
        description: 'Absolute paths of all produced artifact files (markdown/docx/tex/zip, newest first).',
      },
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    async execute(args, exec) {
      recordProduced(exec.agent.id, args.paths)
      return `recorded ${args.paths.length} artifact path(s)`
    },
  }))

  // ── Upload endpoint: POST /repolish/upload ──
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/repolish/upload',
    async handler(req, res) {
      try {
        if (req.method !== 'POST') {
          json(res, 405, { ok: false, error: 'method not allowed' })
          return
        }
        const body = await readJsonBody(req)
        const sessionId = String(body.sessionId ?? '')
        const fileName = String(body.fileName ?? '')
        const dataBase64 = String(body.dataBase64 ?? '')
        if (!/^[A-Za-z0-9-]+$/u.test(sessionId)) {
          json(res, 400, { ok: false, error: 'invalid sessionId' })
          return
        }
        if (fileName === '' || dataBase64 === '') {
          json(res, 400, { ok: false, error: 'fileName and dataBase64 are required' })
          return
        }
        const cwd = sessionCwd(ctx, sessionId as SessionId)
        // Under the dshHome fallback the upload root is dshHome itself, so
        // avoid the double-`.dsh` path and keep files under dshHome directly.
        const dir = isFallbackCwd(cwd)
          ? join(cwd, 'repolish-article', 'uploads', sessionId)
          : join(cwd, REL_UPLOADS, sessionId)
        await mkdir(dir, { recursive: true })
        const target = join(dir, safeFileName(fileName))
        await writeFile(target, Buffer.from(dataBase64, 'base64'))
        json(res, 200, { ok: true, path: target })
      } catch (error) {
        json(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) })
      }
    },
  }), 'repolish-article: upload route')

  // ── Download endpoint: GET /repolish/download?path=<absolute> ──
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/repolish/download',
    async handler(req, res) {
      try {
        const url = new URL(req.url ?? '/', 'http://localhost')
        const target = resolve(String(url.searchParams.get('path') ?? ''))
        const cwd = sessionCwd(ctx, url.searchParams.get('sessionId') as SessionId)
        const extraRoots = [...childParents.values()].map(p => p.outputDir)
        if (!allowedArtifactPath(cwd, target, extraRoots)) {
          json(res, 403, { ok: false, error: 'path outside workspace' })
          return
        }
        const info = await stat(target)
        if (!info.isFile()) {
          json(res, 404, { ok: false, error: 'not a file' })
          return
        }
        const mime = extname(target).toLowerCase() === '.md'
          ? 'text/markdown; charset=utf-8'
          : extname(target).toLowerCase() === '.pdf'
            ? 'application/pdf'
            : extname(target).toLowerCase() === '.docx'
              ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
              : 'application/octet-stream'
        const name = target.split(/[\\/]/u).pop() ?? 'download'
        res.writeHead(200, {
          'content-type': mime,
          'content-disposition': `attachment; filename="${encodeURIComponent(name)}"`,
          'content-length': String(info.size),
        })
        await new Promise<void>((resolveStream, rejectStream) => {
          const stream = createReadStream(target)
          stream.on('error', rejectStream)
          stream.on('end', resolveStream)
          stream.pipe(res)
        })
      } catch (error) {
        json(res, 404, { ok: false, error: error instanceof Error ? error.message : String(error) })
      }
    },
  }), 'repolish-article: download route')

  // ── Open endpoint: POST /repolish/open { path, sessionId } ──
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/repolish/open',
    async handler(req, res) {
      try {
        if (req.method !== 'POST') {
          json(res, 405, { ok: false, error: 'method not allowed' })
          return
        }
        const body = await readJsonBody(req)
        const path = String(body.path ?? '')
        const sessionId = String(body.sessionId ?? '')
        if (path === '') {
          json(res, 400, { ok: false, error: 'path is required' })
          return
        }
        const cwd = sessionCwd(ctx, sessionId as SessionId)
        const extraRoots = [...childParents.values()].map(p => p.outputDir)
        if (!allowedArtifactPath(cwd, path, extraRoots)) {
          json(res, 403, { ok: false, error: 'path outside workspace' })
          return
        }
        openInHost(path)
        json(res, 200, { ok: true })
      } catch (error) {
        json(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) })
      }
    },
  }), 'repolish-article: open route')

  // ── Run endpoint: POST /repolish/run { sessionId, prompt } ──
  //  Starts a one-shot background subagent for the task, so the user's chat
  //  session is not occupied. The subagent inherits the parent's workspace and
  //  sees the plugin's built-in skills (host-global registration); produced
  //  files are collected automatically from tool/result meta (or repolish_report).
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/repolish/run',
    async handler(req, res) {
      try {
        if (req.method !== 'POST') {
          json(res, 405, { ok: false, error: 'method not allowed' })
          return
        }
        const body = await readJsonBody(req)
        const sessionId = String(body.sessionId ?? '')
        const prompt = String(body.prompt ?? '')
        const rawOutputDir = String(body.outputDir ?? '')
        if (!/^[A-Za-z0-9-]+$/u.test(sessionId)) {
          json(res, 400, { ok: false, error: 'invalid sessionId' })
          return
        }
        if (prompt === '') {
          json(res, 400, { ok: false, error: 'prompt is required' })
          return
        }
        // 输出目录:空串 = 平台默认桌面;支持 ~ 前缀;解析后直接注入 prompt,
        // 让子代理把评审/检索产物直接生成到该目录。若用户的权限配置不允许
        // 写入工作区外的目录(默认 workspace-write + ask),子代理应回退到
        // 工作区上传目录生成,host 会在任务完成后自动复制到输出目录。
        const home = process.env.HOME ?? process.env.USERPROFILE ?? ''
        const resolvedOutput = rawOutputDir === ''
          ? defaultDesktopDir()
          : rawOutputDir === '~'
            ? home
            : rawOutputDir.startsWith('~/') ? join(home, rawOutputDir.slice(2))
            : rawOutputDir
        const cwdForFallback = sessionCwd(ctx, sessionId as SessionId)
        const fallbackDir = isFallbackCwd(cwdForFallback)
          ? join(cwdForFallback, 'repolish-article', 'uploads', sessionId)
          : join(cwdForFallback, REL_UPLOADS, sessionId)
        // 注入路径统一用正斜杠(LLM 处理 Windows 反斜杠路径易错;fs/bash 均接受正斜杠)
        const slashDir = resolvedOutput.replace(/\\/gu, '/')
        const slashFallback = fallbackDir.replace(/\\/gu, '/')
        const effectivePrompt = resolvedOutput === ''
          ? prompt
          : `${prompt}\n\n【输出目录】请将本次任务的最终产物文件直接保存到以下目录(不存在则创建): ${slashDir}\n`
          + `如果因权限限制无法写入该目录,请回退保存到工作区目录: ${slashFallback}(并在完成回复中注明实际保存位置)。\n`
        const agents = ctx.get('agents') as { get(id: SessionId): { id: SessionId } | undefined } | undefined
        const parent = agents?.get(sessionId as SessionId)
        if (parent === undefined) {
          json(res, 404, { ok: false, error: 'no live agent for sessionId' })
          return
        }
        const subagents = ctx.get('subagents') as {
          start(name: string, request: {
            label?: string
            prompt: { type: 'text'; text: string }[]
            parent: unknown
            signal: AbortSignal
          }): Promise<{
            id: SessionId
            result: Promise<unknown>
            dispose(): Promise<void>
          }>
        }
        const abort = new AbortController()
        const run = await subagents.start('spawn', {
          label: '科研工具任务',
          prompt: [{ type: 'text', text: effectivePrompt }],
          parent,
          signal: abort.signal,
        })
        // 后台执行:任务结束后标记 settled 并自动 dispose,释放子代理 agent
        // (避免每个任务都留下常驻子代理的泄漏)。会话记录仍保留,供历史追溯。
        void run.result.then(
          () => { childParents.get(run.id)!.settled = true; void run.dispose().catch(() => {}) },
          () => { childParents.get(run.id)!.settled = true; void run.dispose().catch(() => {}) },
        )
        // 统一产物规则:所有产物与原稿同级 —— 即 uploads/<sessionId>/ 目录
        // (上传稿所在目录;润色由 delivery_guard 自动在原稿同级建 vNN 目录,
        //  评审/检索由 prompt 明确写入该目录)。
        const cwd = sessionCwd(ctx, sessionId as SessionId)
        const outputDir = isFallbackCwd(cwd)
          ? join(cwd, 'repolish-article', 'uploads', sessionId)
          : join(cwd, REL_UPLOADS, sessionId)
        // 记录子代理 → 父会话 uploads 根,供 last-outputs 按子代理 id 查询。
        childParents.set(run.id, {
          uploadsRoot: outputDir,
          outputDir: resolvedOutput,
          settled: false,
          startedAt: Date.now(),
        })
        json(res, 200, { ok: true, childSessionId: run.id, outputDir: resolvedOutput })
      } catch (error) {
        json(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) })
      }
    },
  }), 'repolish-article: run route')

  // ── Cancel endpoint: POST /repolish/cancel { sessionId: childSessionId } ──
  //  面板关闭 = 放弃任务:取消正在运行的后台子代理。
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/repolish/cancel',
    async handler(req, res) {
      try {
        if (req.method !== 'POST') {
          json(res, 405, { ok: false, error: 'method not allowed' })
          return
        }
        const body = await readJsonBody(req)
        const sessionId = String(body.sessionId ?? '')
        if (!/^[A-Za-z0-9-]+$/u.test(sessionId)) {
          json(res, 400, { ok: false, error: 'invalid sessionId' })
          return
        }
        const agents = ctx.get('agents') as {
          get(id: SessionId): { cancel(cause: string): void; id: SessionId } | undefined
        } | undefined
        const child = agents?.get(sessionId as SessionId)
        if (child === undefined) {
          json(res, 404, { ok: false, error: 'no live agent for sessionId' })
          return
        }
        child.cancel('repolish-panel-close')
        json(res, 200, { ok: true })
      } catch (error) {
        json(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) })
      }
    },
  }), 'repolish-article: cancel route')

  // ── Output-dir endpoint: GET /repolish/output-dir?sessionId=<id> ──
  //  统一产物规则:所有产物与原稿同级(uploads/<sessionId>/)。
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/repolish/output-dir',
    handler(req, res) {
      const url = new URL(req.url ?? '/', 'http://localhost')
      const sessionId = String(url.searchParams.get('sessionId') ?? '')
      if (!/^[A-Za-z0-9-]+$/u.test(sessionId)) {
        json(res, 400, { ok: false, error: 'invalid sessionId' })
        return
      }
      const cwd = sessionCwd(ctx, sessionId as SessionId)
      const outputDir = isFallbackCwd(cwd)
        ? join(cwd, 'repolish-article', 'uploads', sessionId)
        : join(cwd, REL_UPLOADS, sessionId)
      json(res, 200, { ok: true, outputDir })
    },
  }), 'repolish-article: output-dir route')

  // ── Export endpoint: POST /repolish/export { sessionId, outputDir } ──
  //  把该会话最近的润色产物版本目录(*-repolish-article-vNN)复制到用户指定
  //  的输出目录(如桌面),让产物出现在用户原稿旁边。仅复制版本目录本身,
  //  不移动/修改源文件。输出目录由用户显式指定(loopback 信任模型)。
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/repolish/export',
    async handler(req, res) {
      try {
        if (req.method !== 'POST') {
          json(res, 405, { ok: false, error: 'method not allowed' })
          return
        }
        const body = await readJsonBody(req)
        const sessionId = String(body.sessionId ?? '')
        const outputDir = String(body.outputDir ?? '')
        if (!/^[A-Za-z0-9-]+$/u.test(sessionId)) {
          json(res, 400, { ok: false, error: 'invalid sessionId' })
          return
        }
        // 输出目录:空串 = 平台默认桌面;支持 ~ 前缀展开。
        const home = process.env.HOME ?? process.env.USERPROFILE ?? ''
        const expandedOutput = outputDir === ''
          ? defaultDesktopDir()
          : outputDir === '~'
            ? home
            : outputDir.startsWith('~/') ? join(home, outputDir.slice(2))
            : outputDir
        if (expandedOutput === '' || !isAbsolute(expandedOutput)) {
          json(res, 400, { ok: false, error: 'outputDir must be an absolute path' })
          return
        }
        // 源:该会话 uploads 目录;只导出"当次任务"生成的交付物
        // (按任务启动时间过滤:本次的 vNN 目录 + 本次的 md)。
        const mapped = childParents.get(sessionId as SessionId)
        const startedAt = mapped?.startedAt
        let uploadsRoot: string | undefined
        if (mapped !== undefined) {
          uploadsRoot = mapped.uploadsRoot
        } else {
          const cwd = sessionCwd(ctx, sessionId as SessionId)
          uploadsRoot = isFallbackCwd(cwd)
            ? join(cwd, 'repolish-article', 'uploads', sessionId)
            : join(cwd, REL_UPLOADS, sessionId)
        }
        if (uploadsRoot === undefined || !existsSync(uploadsRoot)) {
          json(res, 404, { ok: false, error: 'no deliverables found for this session' })
          return
        }
        await mkdir(expandedOutput, { recursive: true })
        const copied: string[] = []
        const skipped: string[] = []
        // 当次判定:任务启动后创建/修改的文件
        const fresh = (p: string): boolean =>
          startedAt === undefined || statSync(p).mtimeMs >= startedAt - 1000
        // 1) 本次润色版本目录(每次任务至多一个 vNN;已存在则跳过,不覆盖)
        const versionDirs = readdirSync(uploadsRoot)
          .filter(name => /-repolish-article-v\d+$/u.test(name))
          .sort()
        for (const name of versionDirs) {
          if (!fresh(join(uploadsRoot, name))) continue
          const target = join(resolve(expandedOutput), name)
          if (existsSync(target)) {
            skipped.push(target)
            continue
          }
          cpSync(join(uploadsRoot, name), target, { recursive: true })
          copied.push(target)
        }
        // 2) 本次评审/检索 md(已存在则跳过,避免覆盖)
        for (const name of readdirSync(uploadsRoot)) {
          if (!name.endsWith('.md')) continue
          const full = join(uploadsRoot, name)
          if (!fresh(full)) continue
          const target = join(resolve(expandedOutput), name)
          if (existsSync(target)) {
            skipped.push(target)
            continue
          }
          cpSync(full, target)
          copied.push(target)
        }
        if (copied.length === 0) {
          // 当次无新产物(或均已存在):幂等成功,提示已是最新
          json(res, 200, { ok: true, copiedTo: [], alreadyUpToDate: skipped })
          return
        }
        json(res, 200, { ok: true, copiedTo: copied, skipped })
      } catch (error) {
        json(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) })
      }
    },
  }), 'repolish-article: export route')

  // ── Artifacts endpoint: GET /repolish/last-outputs?sessionId=<id> ──
  //  返回:工具收集的产物 + 版本目录(vNN)内的全部交付文件 + 原稿同级目录
  //  下的 md(评审/检索产物)。docx 由 bash+python 生成,工具收集拿不到,
  //  所以必须合并版本目录扫描,面板才能展示纯净稿/对照稿。
  //  sessionId 可以是子代理 id(面板轮询传 childSessionId);uploads 目录按
  //  父会话命名,因此通过 childParents 映射解析到父会话的 uploads 根。
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/repolish/last-outputs',
    handler(req, res) {
      const url = new URL(req.url ?? '/', 'http://localhost')
      const sessionId = String(url.searchParams.get('sessionId') ?? '')
      const agents = ctx.get('agents') as { get(id: SessionId): unknown } | undefined
      const rowsAll = producedBySession.get(sessionId as SessionId) ?? []
      const taskStart = childParents.get(sessionId as SessionId)?.startedAt
      // 过滤临时/中间文件(以下划线开头)与辅助脚本(.py/.sh/.txt 等)
      const isTemp = (p: string): boolean => {
        const base = p.split(sep).pop() ?? ''
        return base.startsWith('_') || AUX_EXT.some(ext => base.toLowerCase().endsWith(ext))
      }
      const rows = (taskStart === undefined ? rowsAll : rowsAll.filter(row => row.at >= taskStart - 1000))
        .filter(row => !isTemp(row.path))
      const paths = dedupeArtifactPaths(rows.map(row => row.path))
      const seen = new Set(paths.map(artifactPathKey))
      const push = (path: string): void => {
        const key = artifactPathKey(path)
        if (!seen.has(key) && !isTemp(path)) {
          seen.add(key)
          paths.push(path)
        }
      }
      // 解析 uploads 根:子代理 id → 父会话的 uploads;否则按 sessionId 自身解析
      let uploadsRoot: string | undefined
      let startedAt: number | undefined
      const mapped = childParents.get(sessionId as SessionId)
      if (mapped !== undefined) {
        uploadsRoot = mapped.uploadsRoot
        startedAt = mapped.startedAt
      } else {
        const cwd = sessionCwd(ctx, sessionId as SessionId)
        uploadsRoot = isFallbackCwd(cwd)
          ? join(cwd, 'repolish-article', 'uploads', sessionId)
          : join(cwd, REL_UPLOADS, sessionId)
      }
      // 只展示本次任务的产物:任务启动后新增/修改的文件(有映射时)
      const fresh = (p: string): boolean =>
        startedAt === undefined || statSync(p).mtimeMs >= startedAt - 1000
      // 扫描一个目录:当次的 vNN 版本目录 + 当次的 md
      const scanRoot = (root: string): void => {
        if (!existsSync(root)) return
        const isAux = (name: string): boolean =>
          name === '.repolish-work' || name === '.repolish-guard.json'
          || name === '__pycache__' || AUX_EXT.some(ext => name.toLowerCase().endsWith(ext))
        const versionDirs = readdirSync(root)
          .filter(name => /-repolish-article-v\d+$/u.test(name))
          .filter(name => fresh(join(root, name)))
          .sort()
        const latest = versionDirs[versionDirs.length - 1]
        if (latest !== undefined) {
          const walk = (dir: string): void => {
            for (const entry of readdirSync(dir, { withFileTypes: true })) {
              if (isAux(entry.name)) continue
              const full = join(dir, entry.name)
              if (entry.isDirectory()) walk(full)
              else push(full)
            }
          }
          walk(join(root, latest))
        }
        for (const name of readdirSync(root)) {
          if (!name.endsWith('.md')) continue
          const full = join(root, name)
          if (fresh(full)) push(full)
        }
      }
      if (uploadsRoot !== undefined) scanRoot(uploadsRoot)
      // 输出目录(评审/检索/润色可能直接生成在这里)
      if (mapped !== undefined && mapped.outputDir !== '' && mapped.outputDir !== uploadsRoot) {
        scanRoot(mapped.outputDir)
      }
      // 排序:docx 优先(主产物),其次 md,其余最后
      const rank = (p: string): number => p.toLowerCase().endsWith('.docx') ? 0 : p.toLowerCase().endsWith('.md') ? 1 : 2
      paths.sort((a, b) => rank(a) - rank(b))
      const mappedSettled = childParents.get(sessionId as SessionId)?.settled
      const settled = mappedSettled === true
        || (mappedSettled === undefined && agents.get(sessionId as SessionId) === undefined)
      json(res, 200, { ok: true, paths, settled })
    },
  }), 'repolish-article: artifacts route')
}
