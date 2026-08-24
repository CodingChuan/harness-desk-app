/**
 * Floating mini bar shown while the panel is minimized. Pinned to the
 * bottom-right of the viewport, above the dsh-spend usage pill; click restores
 * the panel. The bar reflects the current task phase so the user can switch
 * chats and still see progress at a glance.
 */
import type { CSSProperties } from 'react'
import { IconEditOutline16 } from '@deepseek-ai/dsh-client-ui-primitives'
import { restorePanel, useRepolish } from './repolish-store.ts'

const barStyle: CSSProperties = {
  position: 'fixed',
  right: 20,
  // dsh-spend uses bottom:20px and is about 32px tall; keep a 12px gap.
  bottom: 64,
  zIndex: 1200,
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  maxWidth: 320,
  padding: '8px 10px 8px 12px',
  border: '1px solid var(--dsw-alias-border-inverted, #4a4a52)',
  borderRadius: 999,
  background: 'var(--dsw-alias-bg-layer-2, #1f1f24)',
  boxShadow: 'var(--dsw-shadow-lv3, 0 8px 24px rgba(0,0,0,0.35))',
  cursor: 'pointer',
  color: 'var(--dsw-alias-label-primary, #f2f2f5)',
  fontSize: 13,
  fontFamily: 'inherit',
}

const MODE_LABEL = { polish: '全文润色', review: '模拟评审', search: '文献检索' }

function statusText(phase: string, outputs: string[], mode: string): string {
  const label = MODE_LABEL[mode] ?? '科研工具'
  switch (phase) {
    case 'running':
    case 'uploading':
      return `${label} · 处理中…`
    case 'done':
      return `${label} · 已完成(${outputs.length} 个产物)`
    case 'error':
      return `${label} · 出错,点击查看`
    default:
      return label
  }
}

/** Render the floating mini bar when minimized. */
export function RepolishMiniBar() {
  const { minimized, phase, outputs, mode } = useRepolish()
  if (!minimized) return null
  return (
    <div
      role="button"
      tabIndex={0}
      style={barStyle}
      title="点击恢复科研工具面板"
      onClick={() => { restorePanel() }}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') restorePanel() }}
    >
      <IconEditOutline16 size={16} />
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {statusText(phase, outputs, mode)}
      </span>
      {/* 无 × 按钮:误点会取消任务;关闭只能进面板点"关闭" */}
    </div>
  )
}
