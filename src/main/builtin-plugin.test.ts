import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BUILTIN_PLUGIN_NAME, BuiltinPluginManager } from './builtin-plugin';

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => fsp.rm(directory, { recursive: true, force: true })));
});

async function fixture(): Promise<{ root: string; source: string; dshHome: string }> {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'harnessdesk-builtin-'));
  temporaryDirectories.push(root);
  const source = path.join(root, 'plugins', 'desktop-updater');
  const dshHome = path.join(root, 'dsh-home');
  await fsp.mkdir(source, { recursive: true });
  await fsp.writeFile(path.join(source, 'package.json'), JSON.stringify({ name: BUILTIN_PLUGIN_NAME, version: '0.1.0' }), 'utf8');
  await fsp.writeFile(path.join(source, 'client.js'), 'v0.1.0', 'utf8');
  return { root, source, dshHome };
}

function manager(data: { root: string; dshHome: string }): BuiltinPluginManager {
  return new BuiltinPluginManager({
    dshHome: data.dshHome,
    profile: 'web',
    packaged: false,
    appPath: data.root,
    resourcesPath: path.join(data.root, 'resources')
  });
}

describe('BuiltinPluginManager', () => {
  it('copies the package and creates a minimal patch for a new profile', async () => {
    const data = await fixture();
    const target = await manager(data).ensure();
    expect(JSON.parse(await fsp.readFile(path.join(target, 'package.json'), 'utf8')).name).toBe(BUILTIN_PLUGIN_NAME);
    const patch = await fsp.readFile(path.join(data.dshHome, 'profiles', 'web', 'cordis.patch.yml'), 'utf8');
    expect(patch).toContain('id: desktop-updater');
    expect(patch).toContain(`name: '${BUILTIN_PLUGIN_NAME}'`);
  });

  it('replaces a commented empty patch array instead of appending after []', async () => {
    const data = await fixture();
    const patchPath = path.join(data.dshHome, 'profiles', 'web', 'cordis.patch.yml');
    await fsp.mkdir(path.dirname(patchPath), { recursive: true });
    await fsp.writeFile(patchPath, '# profile patch layer\n[]\n', 'utf8');
    await manager(data).ensure();
    const patch = await fsp.readFile(patchPath, 'utf8');
    expect(patch).toContain('# profile patch layer');
    expect(patch.match(/id: desktop-updater/g)?.length).toBe(1);
    expect(patch).not.toMatch(/(?:^|\r?\n)\s*\[\]\s*(?:\r?\n)+\s*-\s+insert:/m);
  });

  it('is idempotent and replaces only the built-in version', async () => {
    const data = await fixture();
    const first = manager(data);
    const target = await first.ensure();
    const patchPath = path.join(data.dshHome, 'profiles', 'web', 'cordis.patch.yml');
    await fsp.appendFile(patchPath, '# user patch remains\n', 'utf8');
    const before = await fsp.readFile(patchPath, 'utf8');
    await first.ensure();
    expect(await fsp.readFile(patchPath, 'utf8')).toBe(before);
    const sourceManifest = path.join(data.root, 'plugins', 'desktop-updater', 'package.json');
    await fsp.writeFile(sourceManifest, JSON.stringify({ name: BUILTIN_PLUGIN_NAME, version: '0.2.0' }), 'utf8');
    await fsp.writeFile(path.join(data.root, 'plugins', 'desktop-updater', 'client.js'), 'v0.2.0', 'utf8');
    await first.ensure();
    expect(JSON.parse(await fsp.readFile(path.join(target, 'package.json'), 'utf8')).version).toBe('0.2.0');
    expect(await fsp.readFile(path.join(target, 'client.js'), 'utf8')).toBe('v0.2.0');
    const patch = await fsp.readFile(patchPath, 'utf8');
    expect(patch.match(/id: desktop-updater/g)?.length).toBe(1);
    expect(patch).toContain('# user patch remains');
  });
});
