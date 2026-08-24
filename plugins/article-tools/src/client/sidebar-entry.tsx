/**
 * DOM-level sidebar entry for shells that do not expose an external slot.
 *
 * The entry follows the skill center instead of competing for the shared
 * footer action row. The shell is React-owned and can rebuild its sidebar at
 * any time, so both the body observer and the root observer deliberately
 * re-check placement and reuse one React root.
 */
import { createRoot } from 'react-dom/client'
import type { ISessions } from '@deepseek-ai/dsh-client-runtime/client'
import { RepolishButton } from './RepolishButton.tsx'

const ENTRY_SELECTOR = '[data-dsh-repolish-entry]'
const SKILL_ENTRY_SELECTOR = '[data-dsh-skill-explorer-entry]'
const SIDEBAR_SELECTOR = '[data-pane="sidebar"], [class*="sidebarCol"]'

interface SidebarEntryOptions {
  sessions: ISessions
  pickDirectory: () => Promise<string | null>
}

function sidebarRoot(): HTMLElement | undefined {
  const column = document.querySelector<HTMLElement>(SIDEBAR_SELECTOR)
  if (column === null) return undefined
  const logoParent = column.querySelector<HTMLElement>('[class*="logoRow"]')?.parentElement
  if (logoParent instanceof HTMLElement) return logoParent
  return column.firstElementChild instanceof HTMLElement ? column.firstElementChild : undefined
}

function newSessionButton(root: HTMLElement): HTMLElement | undefined {
  const nested = root.querySelector<HTMLElement>('button[class*="newSession"]')
  if (nested !== null) return nested
  for (const child of Array.from(root.children)) {
    if (child instanceof HTMLElement && child.tagName === 'BUTTON') return child
  }
  return undefined
}

function isCollapsed(root: HTMLElement): boolean {
  const frame = document.querySelector<HTMLElement>('[data-dsh-frame]')
  const candidates = [frame, root, root.closest<HTMLElement>('[data-dsh-frame]')]
  if (candidates.some((element) => element?.hasAttribute('data-sidebar-collapsed'))) return true
  return candidates.some((element) => /(?:^|[-_])(?:collapsed|sidebarCollapsed)(?:$|[-_])/i.test(element?.className ?? ''))
}

function isWide(root: HTMLElement): boolean {
  if (isCollapsed(root)) return false
  const width = root.getBoundingClientRect().width
  // jsdom and shells still measuring the frame report zero; wide is the
  // useful default until a collapsed marker says otherwise.
  return width === 0 || width >= 180
}

function placementAnchor(root: HTMLElement, entry: HTMLElement): Element | null | undefined {
  const skillEntries = Array.from(root.querySelectorAll<HTMLElement>(SKILL_ENTRY_SELECTOR))
    .filter((element) => element.parentElement === root)
  const lastSkill = skillEntries[skillEntries.length - 1]
  if (lastSkill !== undefined) {
    const next = lastSkill.nextElementSibling
    return next === entry ? entry.nextElementSibling : next
  }

  const newSession = newSessionButton(root)
  if (newSession === undefined) return undefined
  const logoRow = newSession.closest<HTMLElement>('[class*="logoRow"]')
  const base = logoRow?.parentElement === root ? logoRow : newSession
  return base.nextElementSibling === entry ? entry.nextElementSibling : base.nextElementSibling
}

/** Mount once and return a disposer for the host loader. */
export function mountSidebarEntry(options: SidebarEntryOptions): () => void {
  if (typeof document === 'undefined') return () => {}
  const existing = document.querySelector<HTMLElement>(ENTRY_SELECTOR)
  if (existing !== null) return () => {}

  const entry = document.createElement('div')
  entry.dataset.dshRepolishEntry = ''
  entry.dataset.dshPlugin = 'repolish-article'
  entry.dataset.dshPart = 'sidebar-entry'
  entry.style.display = 'contents'
  const reactRoot = createRoot(entry)

  let root: HTMLElement | undefined
  let placed = false
  let waitingForBody = false
  let disposed = false
  let lastWide: boolean | undefined
  let bodyObserver: MutationObserver | undefined
  let rootObserver: MutationObserver | undefined

  const render = (): void => {
    if (disposed) return
    const wide = root === undefined ? true : isWide(root)
    if (lastWide === wide) return
    lastWide = wide
    reactRoot.render(
      <RepolishButton
        wide={wide}
        sessions={options.sessions}
        pickDirectory={options.pickDirectory}
      />,
    )
  }

  const tryPlace = (): void => {
    if (disposed) return
    if (root !== undefined && !root.isConnected) {
      rootObserver?.disconnect()
      root = undefined
      placed = false
    }
    if (placed && !document.body?.contains(entry)) {
      rootObserver?.disconnect()
      root = undefined
      placed = false
    }
    root ??= sidebarRoot()
    if (root === undefined) return
    const anchor = placementAnchor(root, entry)
    if (anchor === undefined) return
    if (entry.parentElement !== root || entry.nextElementSibling !== anchor) {
      root.insertBefore(entry, anchor)
    }
    placed = true
    render()
    rootObserver?.disconnect()
    rootObserver?.observe(root, { childList: true, subtree: true, attributes: true })
  }

  const observeBody = (): void => {
    if (disposed) return
    if (document.body === null) {
      waitingForBody = true
      document.addEventListener('DOMContentLoaded', observeBody, { once: true })
      return
    }
    waitingForBody = false
    bodyObserver = new MutationObserver(tryPlace)
    bodyObserver.observe(document.body, { childList: true, subtree: true })
    tryPlace()
  }

  rootObserver = new MutationObserver(() => {
    if (root === undefined || !root.isConnected) {
      placed = false
      tryPlace()
      return
    }
    const anchor = placementAnchor(root, entry)
    if (anchor !== undefined && (entry.parentElement !== root || entry.nextElementSibling !== anchor)) {
      placed = false
      tryPlace()
    } else {
      render()
    }
  })
  observeBody()

  return () => {
    disposed = true
    if (waitingForBody) document.removeEventListener('DOMContentLoaded', observeBody)
    bodyObserver?.disconnect()
    rootObserver?.disconnect()
    reactRoot.unmount()
    entry.remove()
  }
}
