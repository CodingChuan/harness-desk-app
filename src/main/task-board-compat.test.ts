import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { applyTaskBoardCompat } from './task-board-compat';

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => fsp.rm(directory, { recursive: true, force: true })));
});

const KNOWN_BUNDLE = `
function mountBoard(controller) {
  const waitObserver = new MutationObserver(() => {
    ensure();
  });
  waitObserver.observe(document.body, {
    childList: true,
    subtree: true
  });
}
//#endregion
function mountSidebarEntry$1(options) {
  const waitObserver = new MutationObserver(() => {
    tryPlace();
  });
  waitObserver.observe(document.body, {
    childList: true,
    subtree: true
  });
}
//#endregion
`;

async function fixture(bundle = KNOWN_BUNDLE): Promise<{ dshHome: string; bundlePath: string }> {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'harnessdesk-task-board-'));
  temporaryDirectories.push(root);
  const packageRoot = path.join(root, 'profiles', 'web', 'node_modules', '@linxin666', 'dsh-client-ui-task-board');
  await fsp.mkdir(path.join(packageRoot, 'lib'), { recursive: true });
  await fsp.writeFile(path.join(packageRoot, 'package.json'), JSON.stringify({
    name: '@linxin666/dsh-client-ui-task-board',
    version: '0.3.0'
  }), 'utf8');
  const bundlePath = path.join(packageRoot, 'lib', 'client.js');
  await fsp.writeFile(bundlePath, bundle, 'utf8');
  return { dshHome: path.join(root), bundlePath };
}

describe('task-board startup compatibility patch', () => {
  it('inserts a DOMContentLoaded branch for both observers', async () => {
    const data = await fixture();
    const result = await applyTaskBoardCompat({ dshHome: data.dshHome, profile: 'web' });
    expect(result.state).toBe('applied');
    expect(result.replaced).toBe(2);
    const patched = await fsp.readFile(data.bundlePath, 'utf8');
    expect(patched.match(/HarnessDeskApp task-board body-ready compat v3/g)?.length).toBe(2);
    expect(patched.match(/DOMContentLoaded/g)?.length).toBe(2);
    expect(patched).toContain('if (document.body !== null)');
    expect(patched).toMatch(/subtree: true\s*\}\);\s+queueMicrotask\(ensure\);\s+return;/);
    expect(patched).toMatch(/subtree: true\s*\}\);\s+queueMicrotask\(tryPlace\);\s+return;/);
  });

  it('is idempotent after the target bundle has been patched', async () => {
    const data = await fixture();
    const first = await applyTaskBoardCompat({ dshHome: data.dshHome, profile: 'web' });
    const before = await fsp.readFile(data.bundlePath, 'utf8');
    const second = await applyTaskBoardCompat({ dshHome: data.dshHome, profile: 'web' });
    expect(first.state).toBe('applied');
    expect(second.state).toBe('already-applied');
    expect(await fsp.readFile(data.bundlePath, 'utf8')).toBe(before);
  });

  it('skips unknown bundle anchors without writing', async () => {
    const data = await fixture('function mountBoard() { /* upstream changed */ }');
    const before = await fsp.readFile(data.bundlePath, 'utf8');
    const result = await applyTaskBoardCompat({ dshHome: data.dshHome, profile: 'web' });
    expect(result.state).toBe('skipped');
    expect(result.reason).toBe('known-anchors-not-found');
    expect(await fsp.readFile(data.bundlePath, 'utf8')).toBe(before);
  });

  it('skips cleanly when the task board package is absent', async () => {
    const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'harnessdesk-task-board-missing-'));
    temporaryDirectories.push(root);
    const result = await applyTaskBoardCompat({ dshHome: root, profile: 'web' });
    expect(result.state).toBe('skipped');
    expect(result.reason).toBe('task-board-package-not-installed');
  });
});
