/**
 * Plugin-level panel store: state survives panel close, chat switches, and
 * page refreshes (via sessionStorage for serializable fields). The File object
 * itself cannot be serialized, so after a refresh the file name and uploaded
 * path are restored and the user may reselect the file or continue with the
 * previously uploaded copy.
 */
import { useSyncExternalStore } from 'react'

export type Mode = 'polish' | 'review' | 'search'
export type Phase = 'idle' | 'uploading' | 'running' | 'done' | 'error'

export interface RepolishState {
  /** Whether the panel entry is active (open or minimized). */
  open: boolean
  /** Whether the panel is collapsed to the floating mini bar. */
  minimized: boolean
  mode: Mode
  /** The mode the running task was started with (locked while running). */
  taskMode: Mode | null
  /** The browser File object (not serializable; module-lifetime only). */
  file: File | null
  /** Uploaded file name (persisted for refresh recovery). */
  fileName: string | null
  /** Absolute path of the uploaded manuscript (persisted). */
  uploadedPath: string | null
  abstract: string
  phase: Phase
  error: string
  outputs: string[]
  /** The parent session id the task was submitted from (persisted). */
  sessionId: string | null
  /** The background subagent session id executing the task (persisted). */
  childSessionId: string | null
  /** Optional user-specified output directory (e.g. Desktop) for deliverables. */
  exportDir: string
  /** Export status text shown after completion. */
  exportNote: string
}

const STORAGE_KEY = 'repolish-article:panel'

const initial: RepolishState = {
  open: false,
  minimized: false,
  mode: 'polish',
  taskMode: null,
  file: null,
  fileName: null,
  uploadedPath: null,
  abstract: '',
  phase: 'idle',
  error: '',
  outputs: [],
  sessionId: null,
  childSessionId: null,
  exportDir: '',
  exportNote: '',
}

/** Fields safe to persist across a page refresh. */
const PERSISTED_KEYS: (keyof RepolishState)[] = [
  'mode', 'taskMode', 'fileName', 'uploadedPath', 'abstract', 'phase', 'error', 'outputs', 'sessionId', 'childSessionId', 'exportDir', 'open', 'minimized',
]

function loadPersisted(): Partial<RepolishState> {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    if (raw === null) return {}
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return {}
    const out: Partial<RepolishState> = {}
    for (const key of PERSISTED_KEYS) {
      const value = (parsed as Record<string, unknown>)[key]
      if (value !== undefined) (out as Record<string, unknown>)[key] = value
    }
    return out
  } catch {
    return {}
  }
}

function persist(state: RepolishState): void {
  try {
    const record: Record<string, unknown> = {}
    for (const key of PERSISTED_KEYS) record[key] = state[key]
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(record))
  } catch { /* storage unavailable: state stays module-lifetime */ }
}

let state: RepolishState = { ...initial, ...loadPersisted() }
const listeners = new Set<() => void>()

function notify(): void {
  for (const listener of [...listeners]) {
    try { listener() } catch { /* contain listener failures */ }
  }
}

/** Update the store; serializable fields are persisted to sessionStorage. */
export function setRepolish(patch: Partial<RepolishState>): void {
  state = { ...state, ...patch }
  persist(state)
  notify()
}

export function getRepolish(): RepolishState {
  return state
}

export function subscribeRepolish(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** React binding for panel components. */
export function useRepolish(): RepolishState {
  return useSyncExternalStore(subscribeRepolish, getRepolish, getRepolish)
}

/** Open the panel (restores any previous session state). */
export function openPanel(): void {
  setRepolish({ open: true, minimized: false })
}

/** Close the panel. Closing = abandoning the task entirely: a running
 *  background subagent is cancelled and ALL task state is cleared (file,
 *  abstract, upload path, outputs), so reopening starts a fresh task. Only the
 *  mode selection is kept. */
export function closePanel(): void {
  const current = getRepolish()
  if ((current.phase === 'running' || current.phase === 'uploading') && current.childSessionId !== null) {
    void fetch(`${window.location.origin}/repolish/cancel`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId: current.childSessionId }),
    }).catch(() => { /* cancellation is best-effort */ })
  }
  setRepolish({
    open: false,
    minimized: false,
    file: null,
    fileName: null,
    uploadedPath: null,
    abstract: '',
    phase: 'idle',
    childSessionId: null,
    outputs: [],
    error: '',
  })
}

/** Collapse the panel to the floating mini bar; state is retained. */
export function minimizePanel(): void {
  setRepolish({ minimized: true })
}

/** Restore the panel from the mini bar. */
export function restorePanel(): void {
  setRepolish({ minimized: false })
}
