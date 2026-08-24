/**
 * 科研工具助手 panel: three modes (全文润色 / 模拟评审 / 文献检索).
 *
 * All panel state lives in the plugin store (repolish-store.ts), so closing,
 * minimizing, or switching chats never loses the selected file, abstract,
 * progress, or results. Flow: pick mode → upload a manuscript (polish/review)
 * or paste an abstract (search) → prompt the current session with the matching
 * `/skill` line → while the turn runs the panel polls /repolish/last-outputs
 * → once artifacts appear the list is shown with copy / download / open
 * actions.
 */
import { useCallback, useEffect, useRef } from 'react'
import type { CSSProperties } from 'react'
import { Button, Modal, writeClipboard, IconCopyOutline16 } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ISessions } from '@deepseek-ai/dsh-client-runtime/client'
import {
  closePanel, minimizePanel, setRepolish, useRepolish,
  type Mode, type Phase,
} from './repolish-store.ts'
import { dedupeArtifactPaths } from '../artifact-paths'

interface PanelProps {
  open: boolean
  sessions: ISessions
  /** Opens the host's native directory picker; resolves the chosen path or null. */
  pickDirectory: () => Promise<string | null>
}

const MODES: { id: Mode; label: string; description: string }[] = [
  { id: 'polish', label: '全文润色', description: '逐段润色完整论文,产出纯净稿、对照稿与配套文件' },
  { id: 'review', label: '模拟评审', description: '生成 3 份精简、相互独立的审稿意见 md' },
  { id: 'search', label: '文献检索', description: '输入摘要,检索 30-40 篇相关文献并给出关联性说明,生成 md' },
]

const MODE_PROMPTS: Record<Mode, (target: string, outputDir: string) => string> = {
  polish: (path, outputDir) => [
    '/repolish-article 请对这篇论文进行全文润色。',
    `源文件: ${path}`,
    '重要:运行 scripts/delivery_guard.py prepare 时,必须使用 --output-parent 参数指向【输出目录】(见任务末尾注入的指令),让版本目录直接生成到输出目录,而不是原稿同级目录。',
    '辅助脚本与临时文件请放在 /tmp 或工作区临时目录,产物目录只保留最终交付文件(纯净稿、对照稿、md 文档)。',
    '按照 skill 方法完成润色后,调用 repolish_report 工具上报所有产物文件的绝对路径(纯净稿、对照稿、术语表等)。',
  ].join('\n'),
  review: (path, outputDir) => [
    '/nature-reviewer 请模拟 Nature 风格同行评审。',
    `论文文件: ${path}`,
    '重要执行约束:你是一次性任务,只能执行一轮回合。',
    '禁止使用 subagent 工具或任何后台/子代理/多轮机制;所有工作在当前上下文内完成。',
    '依次独立撰写 Reviewer 1、Reviewer 2、Reviewer 3;三份意见不得相互引用、比较或回应。',
    '输出合同优先于 skill 的默认报告模板。最终 Markdown 只能包含 Reviewer 1、Reviewer 2、Reviewer 3、修改等级清单四个一级标题。',
    '禁止输出 Review setup(评审设置)、执行环境声明、稿件信息前言、Cross-review synthesis(交叉综合)、Risk / unsupported claims 或其他章节。',
    '每位 Reviewer 仅包含四部分:Overall assessment(1 段)、Major concerns(最多 3 条)、Minor comments(最多 3 条)、Recommendation(1 句)。',
    '每条 Major concern 只写问题、稿件证据位置和建议修改;不要展开通用审稿方法、评审标准或重复稿件摘要。',
    '篇幅上限:每位 Reviewer 不超过 1200 个中文字符或 600 个英文单词;整份报告不超过 3600 个中文字符或 1800 个英文单词。',
    '在三位 Reviewer 后输出“# 修改等级清单”,仅按以下三级列出可执行修改项:P0 必须修改(阻断核心结论)、P1 重要修改(显著影响可信度或表达)、P2 次要修改(局部表述、格式或补充说明)。',
    '修改等级清单应合并三位 Reviewer 的重复意见,每项注明来源编号(如 R1-M1、R2-M2),最多 12 项;每项只用一句话且不超过 60 个中文字符或 35 个英文单词。',
    '将完整审稿报告保存为 markdown 文件到【输出目录】(见任务末尾注入的指令)。',
    '然后调用 repolish_report 工具上报该文件路径。',
  ].join('\n'),
  search: (abstract, outputDir) => [
    '/nature-academic-search 请根据以下研究摘要检索 30-40 篇最相关文献。',
    '要求:每篇文献用一两句话概括其与本研究的关联性;按相关度排序;包含标题、作者、年份、期刊/出处、DOI。',
    '若 MCP 检索工具不可用,使用 skill 自带的 scripts/academic_search.py(OpenAlex,无需密钥)完成检索。',
    '将完整结果整理为 markdown 文件保存到【输出目录】(见任务末尾注入的指令)。',
    '然后调用 repolish_report 工具上报该文件路径。',
    '',
    `研究摘要:\n${abstract}`,
  ].join('\n'),
}

const rowStyle: CSSProperties = { display: 'flex', alignItems: 'center', gap: 8, margin: '6px 0' }
const labelStyle: CSSProperties = { fontSize: 13, color: 'var(--dsw-alias-text-secondary, #8b8b93)', minWidth: 90 }
const valueStyle: CSSProperties = { fontSize: 13, wordBreak: 'break-all', flex: 1 }
const buttonRowStyle: CSSProperties = { display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }
const modeCardStyle = (active: boolean): CSSProperties => ({
  border: active ? '1px solid var(--dsw-alias-accent, #4d6bfe)' : '1px solid var(--dsw-alias-border, #3a3a42)',
  borderRadius: 10,
  padding: '10px 12px',
  cursor: 'pointer',
  background: active ? 'color-mix(in srgb, var(--dsw-alias-accent, #4d6bfe) 10%, transparent)' : 'transparent',
})
const modeTitleStyle: CSSProperties = { fontSize: 14, fontWeight: 600, marginBottom: 4 }
const modeDescStyle: CSSProperties = { fontSize: 12, color: 'var(--dsw-alias-text-secondary, #8b8b93)', lineHeight: 1.5 }

function basename(path: string): string {
  const at = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  return at === -1 ? path : path.slice(at + 1)
}

function origin(): string {
  return window.location.origin
}

/**
 * Render the mode picker, the input surface, the progress state, and the
 * artifact list. State is read/written through the plugin store.
 * @param props - open flag and sessions.
 */
export function RepolishPanel({ open, sessions, pickDirectory }: PanelProps) {
  const {
    mode, taskMode, file, fileName, uploadedPath, abstract, phase, error, outputs, sessionId, childSessionId, exportDir, exportNote,
  } = useRepolish()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const visibleOutputs = dedupeArtifactPaths(outputs)

  // The current session binding, derived from the list snapshot on demand.
  const currentSession = useCallback(() => {
    const state = sessions.list.getSnapshot()
    const id = state.current
    if (id === undefined) return undefined
    return sessions.binding(id)?.session
  }, [sessions])

  // Poll produced artifacts while running (keeps working while minimized:
  // the mini bar stays mounted, and remounting the panel re-enters this loop).
  useEffect(() => {
    if (phase !== 'running') return
    const timer = window.setInterval(() => {
      const sid = childSessionId ?? sessionId
      if (sid === null) return
      void fetch(`${origin()}/repolish/last-outputs?sessionId=${encodeURIComponent(sid)}`)
        .then(res => res.json() as Promise<{ ok: boolean; paths: string[]; settled?: boolean }>)
        .then((data) => {
          // 有产物 → 完成;任务已结束(settled)即使无产物也完成,避免一直"处理中"
          if (data.ok && (data.paths.length > 0 || data.settled === true)) {
            setRepolish({ outputs: data.paths, phase: 'done' })
            void exportDeliverables()
          }
        })
        .catch(() => { /* keep polling */ })
    }, 4000)
    return () => { window.clearInterval(timer) }
  }, [phase, sessionId, childSessionId])

  const outputDirRaw = exportDir.trim()
  const start = useCallback(async () => {
    const session = currentSession()
    if (session === undefined) {
      setRepolish({ error: '请先在左侧打开一个会话,再使用科研工具功能。', phase: 'error' })
      return
    }
    setRepolish({ error: '', taskMode: mode })
    // 统一产物规则:先取原稿同级目录(uploads/<sessionId>/),写进 prompt。
    let outputDir = ''
    try {
      const dirResponse = await fetch(`${origin()}/repolish/output-dir?sessionId=${encodeURIComponent(session.sessionId)}`)
      const dirResult = await dirResponse.json() as { ok: boolean; outputDir?: string }
      if (dirResult.ok && dirResult.outputDir !== undefined) outputDir = dirResult.outputDir
    } catch { /* fall through: prompt works without the hint */ }
    let prompt = ''
    if (mode === 'search') {
      if (abstract.trim() === '') {
        setRepolish({ error: '请先输入研究摘要。', phase: 'error' })
        return
      }
      prompt = MODE_PROMPTS.search(abstract.trim(), outputDir)
    } else {
      if (file === null) {
        setRepolish({ error: '请先选择要处理的论文文件(.docx / .tex / .pdf / .zip)。', phase: 'error' })
        return
      }
      setRepolish({ phase: 'uploading' })
      try {
        const dataUrl = await new Promise<string>((resolveRead, rejectRead) => {
          const reader = new FileReader()
          reader.onload = () => resolveRead(String(reader.result ?? ''))
          reader.onerror = () => rejectRead(new Error('文件读取失败'))
          reader.readAsDataURL(file)
        })
        const comma = dataUrl.indexOf(',')
        const dataBase64 = comma === -1 ? dataUrl : dataUrl.slice(comma + 1)
        const response = await fetch(`${origin()}/repolish/upload`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            sessionId: session.sessionId,
            fileName: file.name,
            dataBase64,
          }),
        })
        const result = await response.json() as { ok: boolean; path?: string; error?: string }
        if (!result.ok || result.path === undefined) {
          throw new Error(result.error ?? '上传失败')
        }
        setRepolish({ fileName: file.name, uploadedPath: result.path })
        prompt = MODE_PROMPTS[mode](result.path, outputDir)
      } catch (uploadError) {
        setRepolish({ error: uploadError instanceof Error ? uploadError.message : String(uploadError), phase: 'error' })
        return
      }
    }
    setRepolish({ sessionId: session.sessionId, phase: 'uploading' })
    try {
      const response = await fetch(`${origin()}/repolish/run`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId: session.sessionId, prompt, outputDir: outputDirRaw }),
      })
      const result = await response.json() as { ok: boolean; childSessionId?: string; outputDir?: string; error?: string }
      if (!result.ok || result.childSessionId === undefined) {
        throw new Error(result.error ?? '任务启动失败')
      }
      setRepolish({ childSessionId: result.childSessionId, phase: 'running' })
    } catch (runError) {
      setRepolish({ error: runError instanceof Error ? runError.message : String(runError), phase: 'error' })
      return
    }
  }, [currentSession, mode, file, abstract, sessionId])

  const copyPath = useCallback((path: string) => {
    void writeClipboard(path)
  }, [])

  const openPath = useCallback((path: string) => {
    void fetch(`${origin()}/repolish/open`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path, sessionId }),
    }).catch(() => {})
  }, [sessionId])

  const exportDeliverables = useCallback(async () => {
    // 留空 = 自动导出到平台默认桌面(macOS/Windows/Linux 由 host 解析)
    const dir = exportDir.trim()
    const sid = childSessionId ?? sessionId
    if (sid === null) return
    setRepolish({ exportNote: dir === '' ? '正在导出到桌面 …' : `正在导出到 ${dir} …` })
    try {
      const response = await fetch(`${origin()}/repolish/export`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId: sid, outputDir: dir }),
      })
      const result = await response.json() as {
        ok: boolean; copiedTo?: string[]; alreadyUpToDate?: string[]; error?: string
      }
      if (result.ok && (result.copiedTo?.length ?? 0) > 0) {
        setRepolish({ exportNote: `✅ 已导出 ${result.copiedTo!.length} 项` })
      } else if (result.ok) {
        // 产物已直接生成在输出目录(或已是最新):静默,不提示
        setRepolish({ exportNote: '' })
      } else {
        setRepolish({ exportNote: `⚠ 导出失败: ${result.error ?? '未知错误'}` })
      }
    } catch (exportError) {
      setRepolish({ exportNote: `⚠ 导出失败: ${exportError instanceof Error ? exportError.message : String(exportError)}` })
    }
  }, [exportDir, childSessionId, sessionId])

  const chooseDir = useCallback(async () => {
    try {
      const path = await pickDirectory()
      if (path !== null) setRepolish({ exportDir: path })
    } catch { /* picker cancelled or unavailable */ }
  }, [pickDirectory])

  const downloadPath = useCallback(async (path: string) => {
    try {
      const res = await fetch(`${origin()}/repolish/download?sessionId=${encodeURIComponent(sessionId ?? '')}&path=${encodeURIComponent(path)}`)
      if (!res.ok) {
        const body = await res.json().catch(() => null) as { error?: string } | null
        setRepolish({ error: `下载失败: ${body?.error ?? 'HTTP ' + String(res.status)}` })
        return
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = basename(path)
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (downloadError) {
      setRepolish({ error: `下载失败: ${downloadError instanceof Error ? downloadError.message : String(downloadError)}` })
    }
  }, [sessionId])

  const runningMode = taskMode ?? mode
  const modeLabel = MODES.find(m => m.id === runningMode)?.label ?? '任务'
  const phaseLabel: Record<Phase, string> = {
    idle: mode === 'search' ? '开始检索' : '开始处理',
    uploading: '上传中…',
    running: '处理中…',
    done: '再次处理',
    error: '重试',
  }

  return (
    <Modal
      open={open}
      // Esc = 最小化(任务继续后台运行);面板没有关闭 ×,关闭只能点底部"关闭"按钮
      onClose={() => { minimizePanel() }}
      title="科研工具"
      closeLabel="最小化"
      headless
      className="repolish-dialog"
    >
      {/* Widen the default 380px modal card; headless 模式自绘头部(无 ×)。 */}
      <style>{`
        .repolish-dialog {
          width: min(760px, calc(100vw - 48px)) !important;
          max-height: min(85vh, 900px);
        }
      `}</style>
      <div style={{ display: 'flex', flexDirection: 'column', maxHeight: 'min(85vh, 900px)' }}>
        <div style={{
          display: 'flex',
          alignItems: 'baseline',
          gap: 10,
          padding: '20px 24px 12px',
          flex: 'none',
        }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600, color: 'var(--dsw-alias-label-primary)' }}>
            科研工具
          </h2>
          <span style={{ fontSize: 13, color: 'var(--dsw-alias-text-secondary, #8b8b93)' }}>
            全文润色 · 模拟评审 · 文献检索
          </span>
        </div>
        <div style={{ overflowY: 'auto', minHeight: 0, padding: '0 24px 4px', flex: 1 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
        {/* Mode picker */}
        <div style={{ display: 'flex', gap: 8 }}>
          {MODES.map(m => {
            const locked = phase === 'running' || phase === 'uploading'
            return (
              <div
                key={m.id}
                role="button"
                tabIndex={0}
                aria-disabled={locked}
                style={{
                  ...modeCardStyle(mode === m.id),
                  flex: 1,
                  ...(locked ? { opacity: 0.55, cursor: 'not-allowed' } : {}),
                }}
                onClick={() => { if (!locked) setRepolish({ mode: m.id }) }}
                onKeyDown={(e) => { if (!locked && (e.key === 'Enter' || e.key === ' ')) setRepolish({ mode: m.id }) }}
              >
                <div style={modeTitleStyle}>{m.label}</div>
                <div style={modeDescStyle}>{m.description}</div>
              </div>
            )
          })}
        </div>

        {/* Input surface */}
        {mode === 'search' ? (
          <div style={rowStyle}>
            <span style={labelStyle}>研究摘要</span>
            <textarea
              value={abstract}
              onChange={e => { setRepolish({ abstract: e.target.value }) }}
              placeholder="粘贴论文摘要(中英文均可),自动检索 30-40 篇相关文献…"
              rows={6}
              style={{
                flex: 1,
                resize: 'vertical',
                borderRadius: 8,
                border: '1px solid var(--dsw-alias-border, #3a3a42)',
                background: 'transparent',
                color: 'inherit',
                padding: 8,
                fontSize: 13,
                fontFamily: 'inherit',
              }}
            />
          </div>
        ) : (
          <div style={rowStyle}>
            <span style={labelStyle}>论文文件</span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".docx,.doc,.tex,.pdf,.zip,.md"
              style={{ flex: 1, fontSize: 13 }}
              onChange={e => { setRepolish({ file: e.target.files?.[0] ?? null }) }}
            />
          </div>
        )}

        {/* Restored upload info (survives refresh / panel reopen). */}
        {mode !== 'search' && uploadedPath !== null && (
          <div style={{ ...rowStyle, margin: '4px 0' }}>
            <span style={{ fontSize: 12, color: 'var(--dsw-alias-text-secondary, #8b8b93)', wordBreak: 'break-all' }}>
              📎 已上传: {fileName ?? basename(uploadedPath)}
            </span>
          </div>
        )}

        {/* Output directory (optional) */}
        <div style={rowStyle}>
          <span style={labelStyle}>输出目录</span>
          <input
            type="text"
            value={exportDir}
            onChange={e => { setRepolish({ exportDir: e.target.value }) }}
            placeholder="留空 = 自动导出到桌面(Windows/macOS 自动识别);也可填写其他目录"
            style={{
              flex: 1,
              borderRadius: 8,
              border: '1px solid var(--dsw-alias-border, #3a3a42)',
              background: 'transparent',
              color: 'inherit',
              padding: '6px 8px',
              fontSize: 13,
              fontFamily: 'inherit',
            }}
          />
          <Button size="sm" onClick={() => { void chooseDir() }}>选择目录</Button>
        </div>
        {exportNote !== '' && (
          <div style={{ ...rowStyle, margin: '2px 0' }}>
            <span style={{ fontSize: 12, color: 'var(--dsw-alias-text-secondary, #8b8b93)', wordBreak: 'break-all' }}>
              {exportNote}
            </span>
          </div>
        )}

        {/* Progress / status */}
        {phase === 'running' && (
          <div style={{ ...rowStyle, justifyContent: 'center', padding: 8 }}>
            <span style={{ fontSize: 13 }}>⏳ 正在执行「${modeLabel}」…任务在后台子代理中运行,不占用当前聊天。可最小化窗口或切换会话,完成后面板会自动显示产物。</span>
          </div>
        )}
        {phase === 'error' && (
          <div style={{ ...rowStyle, justifyContent: 'center', padding: 8 }}>
            <span style={{ fontSize: 13, color: '#e5534b' }}>⚠ {error}</span>
          </div>
        )}

        {/* Artifact list */}
        {phase === 'done' && visibleOutputs.length > 0 && (
          <div style={{ border: '1px solid var(--dsw-alias-border, #3a3a42)', borderRadius: 10, padding: 10 }}>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>📄 产物文件({visibleOutputs.length})</div>
            {visibleOutputs.map(path => (
              <div key={path} style={{ ...rowStyle, margin: '4px 0' }}>
                <span style={{ ...valueStyle, fontFamily: 'monospace', fontSize: 12 }} title={path}>
                  {basename(path)}
                </span>
                <Button size="sm" icon={<IconCopyOutline16 size={14} />} onClick={() => { copyPath(path) }}>
                  复制路径
                </Button>
                <Button size="sm" onClick={() => { openPath(path) }}>
                  打开
                </Button>
                <Button size="sm" onClick={() => { void downloadPath(path) }}>
                  下载
                </Button>
              </div>
            ))}
          </div>
        )}

        {/* Actions */}
        <div style={buttonRowStyle}>
          <Button variant="ghost" onClick={() => { closePanel() }}>关闭</Button>
          <Button variant="ghost" onClick={() => { minimizePanel() }}>最小化</Button>
          <Button
            variant="primary"
            onClick={() => { void start() }}
            disabled={phase === 'running' || phase === 'uploading'}
          >
            {phaseLabel[phase]}
          </Button>
        </div>
      </div>
        </div>
      </div>
    </Modal>
  )
}
