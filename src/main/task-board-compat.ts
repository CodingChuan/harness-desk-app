import fsp from 'node:fs/promises';
import fs from 'node:fs';
import path from 'node:path';
import type { RuntimeLogger } from './runtime-controller';

const PACKAGE_NAME = '@linxin666/dsh-client-ui-task-board';
const BUNDLE_RELATIVE_PATH = path.join('node_modules', '@linxin666', 'dsh-client-ui-task-board', 'lib', 'client.js');
const PACKAGE_RELATIVE_PATH = path.join('node_modules', '@linxin666', 'dsh-client-ui-task-board', 'package.json');
const COMPAT_MARKER = 'HarnessDeskApp task-board body-ready compat v3';

export type TaskBoardCompatState = 'applied' | 'already-applied' | 'skipped' | 'error';

export interface TaskBoardCompatResult {
  state: TaskBoardCompatState;
  packagePath: string;
  bundlePath?: string;
  version?: string;
  replaced?: number;
  reason?: string;
}

export interface TaskBoardCompatOptions {
  dshHome: string;
  profile: string;
  logger?: RuntimeLogger;
}

const noopLogger: RuntimeLogger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined
};

const OBSERVE_BODY_PATTERN = /^(?<indent>[ \t]*)waitObserver\.observe\(document\.body,\s*\{\s*childList:\s*true,\s*subtree:\s*true\s*\}\);/gm;

function packagePath(options: TaskBoardCompatOptions): string {
  return path.join(options.dshHome, 'profiles', options.profile, PACKAGE_RELATIVE_PATH);
}

function bundlePath(options: TaskBoardCompatOptions): string {
  return path.join(options.dshHome, 'profiles', options.profile, BUNDLE_RELATIVE_PATH);
}

function functionRegion(source: string, functionPattern: RegExp): { start: number; end: number } | undefined {
  const match = functionPattern.exec(source);
  if (!match || match.index === undefined) return undefined;
  const end = source.indexOf('//#endregion', match.index);
  if (end === -1) return undefined;
  return { start: match.index, end };
}

function observerReplacement(indent: string, readyCallback: 'ensure' | 'tryPlace'): string {
  return [
    `${indent}/* ${COMPAT_MARKER} */`,
    `${indent}const observeBody = () => {`,
    `${indent}  if (document.body !== null) {`,
    `${indent}    waitObserver.observe(document.body, {`,
    `${indent}      childList: true,`,
    `${indent}      subtree: true`,
    `${indent}    });`,
    `${indent}    queueMicrotask(${readyCallback});`,
    `${indent}    return;`,
    `${indent}  }`,
    `${indent}  document.addEventListener("DOMContentLoaded", observeBody, { once: true });`,
    `${indent}};`,
    `${indent}observeBody();`
  ].join('\n');
}

function patchObserverRegion(region: string, readyCallback: 'ensure' | 'tryPlace'): { source: string; replaced: number } {
  const matches = [...region.matchAll(OBSERVE_BODY_PATTERN)];
  if (matches.length !== 1) return { source: region, replaced: -1 };
  const currentMarker = `/* ${COMPAT_MARKER} */`;
  const declarationCount = region.match(/const observeBody = \(\) => \{/g)?.length ?? 0;
  const hasReadyCallback = new RegExp(
    `waitObserver\\.observe\\(document\\.body,[\\s\\S]*?\\}\\);\\s*queueMicrotask\\(${readyCallback}\\);\\s*return;`
  ).test(region);
  if (region.split(currentMarker).length - 1 === 1 && declarationCount === 1 && hasReadyCallback) {
    return { source: region, replaced: 0 };
  }

  // Migrate the first-generation patch in an already-running profile. It
  // wrapped the observer in its own observeBody function; replace that whole
  // wrapper so the v2 patch does not become nested after an app upgrade.
  const legacyMarker = region.match(/^(?<indent>[ \t]*)\/\* HarnessDeskApp task-board body-ready compat(?: v2| v3)? \*\/[ \t]*$/m);
  if (legacyMarker?.index !== undefined) {
    const wrapperEndToken = 'observeBody();';
    const wrapperEnd = region.lastIndexOf(wrapperEndToken);
    if (wrapperEnd <= legacyMarker.index) return { source: region, replaced: -1 };
    const indent = legacyMarker.groups?.indent ?? '';
    const replacement = observerReplacement(indent, readyCallback);
    return {
      source: `${region.slice(0, legacyMarker.index)}${replacement}${region.slice(wrapperEnd + wrapperEndToken.length)}`,
      replaced: 1
    };
  }

  const match = matches[0];
  const indent = match.groups?.indent ?? '';
  const replacement = observerReplacement(indent, readyCallback);
  return {
    source: `${region.slice(0, match.index)}${replacement}${region.slice(match.index + match[0].length)}`,
    replaced: 1
  };
}

function patchKnownRegions(source: string): { source: string; replaced: number } | undefined {
  const regions = [
    { bounds: functionRegion(source, /function\s+mountBoard\s*\(/), readyCallback: 'ensure' as const },
    { bounds: functionRegion(source, /function\s+mountSidebarEntry(?:\$1)?\s*\(/), readyCallback: 'tryPlace' as const }
  ];
  if (regions.some(({ bounds }) => bounds === undefined)) return undefined;
  const ordered = regions as [
    { bounds: { start: number; end: number }; readyCallback: 'ensure' },
    { bounds: { start: number; end: number }; readyCallback: 'tryPlace' }
  ];
  let nextSource = source;
  let replaced = 0;
  // Apply from the end so the first region's offsets remain valid.
  for (const region of ordered.slice().sort((left, right) => right.bounds.start - left.bounds.start)) {
    const current = nextSource.slice(region.bounds.start, region.bounds.end);
    const patched = patchObserverRegion(current, region.readyCallback);
    if (patched.replaced < 0) return undefined;
    nextSource = `${nextSource.slice(0, region.bounds.start)}${patched.source}${nextSource.slice(region.bounds.end)}`;
    replaced += patched.replaced;
  }
  return { source: nextSource, replaced };
}

async function atomicReplace(filePath: string, content: string): Promise<void> {
  const temporary = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fsp.writeFile(temporary, content, 'utf8');
  try {
    await fsp.rename(temporary, filePath);
  } catch (error) {
    await fsp.rm(temporary, { force: true }).catch(() => undefined);
    throw error;
  }
}

function result(options: TaskBoardCompatOptions, state: TaskBoardCompatState, reason?: string): TaskBoardCompatResult {
  return {
    state,
    packagePath: packagePath(options),
    bundlePath: bundlePath(options),
    ...(reason ? { reason } : {})
  };
}

/** Apply the narrowly-scoped DOM-ready workaround without blocking startup. */
export async function applyTaskBoardCompat(options: TaskBoardCompatOptions): Promise<TaskBoardCompatResult> {
  const logger = options.logger ?? noopLogger;
  const manifestPath = packagePath(options);
  const sourcePath = bundlePath(options);
  if (!/^[A-Za-z0-9_.-]+$/.test(options.profile)) {
    return result(options, 'skipped', 'invalid-profile');
  }
  if (!fs.existsSync(manifestPath) || !fs.existsSync(sourcePath)) {
    return result(options, 'skipped', 'task-board-package-not-installed');
  }
  try {
    const manifest = JSON.parse(await fsp.readFile(manifestPath, 'utf8')) as { name?: unknown; version?: unknown };
    if (manifest.name !== PACKAGE_NAME) {
      return result(options, 'skipped', 'package-name-mismatch');
    }
    const version = typeof manifest.version === 'string' ? manifest.version : undefined;
    const source = await fsp.readFile(sourcePath, 'utf8');
    const patched = patchKnownRegions(source);
    if (patched === undefined) {
      logger.warn('Task board compatibility patch skipped: known anchors did not match.', {
        packageName: PACKAGE_NAME,
        version: version ?? 'unknown'
      });
      return { ...result(options, 'skipped', 'known-anchors-not-found'), ...(version ? { version } : {}) };
    }
    if (patched.replaced === 0) {
      return { ...result(options, 'already-applied'), ...(version ? { version } : {}) };
    }
    await atomicReplace(sourcePath, patched.source);
    return {
      ...result(options, 'applied'),
      ...(version ? { version } : {}),
      replaced: patched.replaced
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    logger.warn('Task board compatibility patch failed; continuing startup.', {
      packageName: PACKAGE_NAME,
      reason
    });
    return { ...result(options, 'error', reason) };
  }
}
