/**
 * Sidebar entry: the "科研工具" trigger, styled to match the
 * Skill Explorer row (36px row / 36px rail circle).
 * Panel open/minimize state lives in the plugin store, so switching chats or
 * closing the sidebar never loses the task; the minimized floating bar is
 * rendered alongside.
 */
import { useState } from 'react'
import type { CSSProperties, MouseEvent } from 'react'
import { IconEditOutline16 } from '@deepseek-ai/dsh-client-ui-primitives'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type { ISessions } from '@deepseek-ai/dsh-client-runtime/client'
import { RepolishPanel } from './RepolishPanel.tsx'
import { RepolishMiniBar } from './RepolishMiniBar.tsx'
import { openPanel, useRepolish } from './repolish-store.ts'

/** Composed props: the sidebar's wide flag plus this entry's injected session face. */
export interface RepolishButtonProps {
  /** Whether the sidebar renders wide content (false = 56px rail). */
  wide: boolean
  /** Session service for the current session lookup. */
  sessions: ISessions
  /** Opens the host's native directory picker; resolves the chosen path or null. */
  pickDirectory: () => Promise<string | null>
}

/** Row geometry shared with the Skill Explorer DOM entry. */
const rowStyle: CSSProperties = {
  flex: 'none',
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  width: '100%',
  height: 36,
  margin: 0,
  padding: '0 10px',
  border: 'none',
  borderRadius: 8,
  background: 'transparent',
  cursor: 'pointer',
  overflow: 'hidden',
  color: 'var(--dsw-alias-label-secondary)',
  fontFamily: 'inherit',
  fontSize: 13,
  lineHeight: 'normal',
}

/** Match the Skill Explorer icon slot (24px) so labels share the same x origin. */
const iconStyle: CSSProperties = {
  flex: 'none',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 24,
  height: 24,
}

/** Rail geometry: the same 36x36 circle and bottom gap as Skill Explorer. */
const railStyle: CSSProperties = {
  width: 36,
  height: 36,
  margin: '0 auto 12px',
  justifyContent: 'center',
  gap: 0,
  padding: 0,
  borderRadius: '50%',
}

/**
 * Render the trigger, the panel, and the minimized floating bar.
 * @param props - wide flag and sessions.
 */
export function RepolishButton({ wide, sessions, pickDirectory }: RepolishButtonProps) {
  const { open, minimized } = useRepolish()
  const [hovered, setHovered] = useState(false)
  const style: CSSProperties = {
    ...rowStyle,
    ...(!wide ? railStyle : {}),
    ...(hovered ? {
      background: 'var(--dsw-alias-interactive-bg-hover)',
      color: 'var(--dsw-alias-label-primary)',
    } : {}),
  }
  const onMouseEnter = (event: MouseEvent<HTMLButtonElement>): void => { setHovered(true) }
  const onMouseLeave = (event: MouseEvent<HTMLButtonElement>): void => { setHovered(false) }
  return (
    <>
      <button
        type="button"
        style={style}
        aria-label="科研工具"
        title="科研工具:全文润色 / 模拟评审 / 文献检索"
        onClick={() => { openPanel() }}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
      >
        <span style={iconStyle}>
          <IconEditOutline16 size={wide ? 18 : 18} />
        </span>
        {wide && <span style={{ overflow: 'hidden', whiteSpace: 'nowrap' }}>科研工具</span>}
      </button>
      <RepolishPanel
        open={open && !minimized}
        sessions={sessions}
        pickDirectory={pickDirectory}
      />
      <RepolishMiniBar />
    </>
  )
}
