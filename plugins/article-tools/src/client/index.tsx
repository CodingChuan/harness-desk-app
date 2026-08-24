/**
 * 科研论文助手 — browser half entry.
 *
 * Registers the "科研工具" entry immediately below the skill center. The
 * sidebar is a React-owned tree with no stable external slot, so the entry uses
 * a small DOM mount that waits for the shell and self-heals after React rebuilds
 * the root. It never competes with the dsh-spend footer action row.
 *
 * All communication with the host half rides the /repolish/* HTTP routes on
 * the current origin plus the existing session prompt API, so the plugin
 * needs no custom RPC surface.
 */
import type { ClientContext, ISessions } from '@deepseek-ai/dsh-client-runtime/client'
import type { ConnectionHandle } from '@deepseek-ai/dsh-client-connection/client'
import { mountSidebarEntry } from './sidebar-entry.tsx'

/** Services required by this plugin. */
export const inject = ['sessions', 'connection']

/** Plugin body: mount the DOM entry with the current session and picker face. */
export function apply(ctx: ClientContext): void {
  const sessions = ctx.get('sessions') as ISessions
  const connection = ctx.get('connection') as ConnectionHandle
  // 原生目录选择器(宿主 Finder/Explorer 对话框);取消或不可用时返回 null。
  const pickDirectory = async (): Promise<string | null> => {
    try {
      const { result } = await connection.api.host.pickDirectory({})
      return result.ok ? result.value.path : null
    } catch {
      return null
    }
  }
  const disposeSidebarEntry = mountSidebarEntry({ sessions, pickDirectory })
  ctx.effect(() => disposeSidebarEntry, 'repolish-article: sidebar entry')
}
