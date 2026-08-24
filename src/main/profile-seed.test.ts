import fsp from 'node:fs/promises';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ARTICLE_TOOLS_PACKAGE,
  PROFILE_SEED_MARKER,
  ProfileSeedManager
} from './profile-seed';

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((directory) => fsp.rm(directory, { recursive: true, force: true }))
  );
});

async function fixture(): Promise<{
  root: string;
  dshHome: string;
  seedDirectory: string;
  runtimeRoot: string;
  profileDirectory: string;
  sharedDirectory: string;
}> {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'harnessdesk-profile-seed-'));
  temporaryDirectories.push(root);
  const dshHome = path.join(root, 'dsh-home');
  const seedDirectory = path.join(root, '.cache', 'profile-seed');
  const seedProfileDirectory = path.join(seedDirectory, 'profiles', 'web');
  const seedSharedDirectory = path.join(seedDirectory, 'profiles', 'node_modules', ARTICLE_TOOLS_PACKAGE);
  const runtimeRoot = path.join(root, '.runtime');
  const runtimeNodeModules = path.join(runtimeRoot, 'harness', 'node_modules');

  await fsp.mkdir(path.join(seedProfileDirectory, 'node_modules', 'fixture-plugin'), { recursive: true });
  await fsp.writeFile(
    path.join(seedProfileDirectory, 'package.json'),
    JSON.stringify({
      name: 'dsh-profile-web',
      private: true,
      dependencies: { 'fixture-plugin': '1.0.0' },
      dsh: {
        profile: {
          bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', 'fixture-plugin']
        }
      }
    }),
    'utf8'
  );
  await fsp.writeFile(
    path.join(seedProfileDirectory, 'cordis.patch.yml'),
    [
      '- insert:',
      '    - id: repolish-article',
      "      name: 'dsh-repolish-article'",
      '      inject: [webServer, skills, sessions, tools, agents, subagents]',
      '- insert:',
      '    - id: desktop-updater',
      "      name: '@harnessdesk/desktop-updater'",
      '      inject: []',
      ''
    ].join('\n'),
    'utf8'
  );
  await fsp.writeFile(path.join(seedProfileDirectory, 'cordis.yml'), 'seed cordis\n', 'utf8');
  await fsp.writeFile(path.join(seedProfileDirectory, 'pnpm-lock.yaml'), 'seed lock\n', 'utf8');
  await fsp.writeFile(path.join(seedProfileDirectory, 'pnpm-workspace.yaml'), 'seed workspace\n', 'utf8');
  await fsp.writeFile(
    path.join(seedProfileDirectory, 'node_modules', 'fixture-plugin', 'package.json'),
    JSON.stringify({ name: 'fixture-plugin', version: '1.0.0' }),
    'utf8'
  );
  await fsp.mkdir(seedSharedDirectory, { recursive: true });
  await fsp.writeFile(
    path.join(seedSharedDirectory, 'package.json'),
    JSON.stringify({ name: ARTICLE_TOOLS_PACKAGE, version: '0.1.0' }),
    'utf8'
  );
  await fsp.writeFile(path.join(seedSharedDirectory, 'lib.js'), 'entity plugin', 'utf8');
  await fsp.mkdir(path.join(runtimeNodeModules, 'runtime-fixture'), { recursive: true });
  await fsp.writeFile(
    path.join(runtimeNodeModules, 'runtime-fixture', 'package.json'),
    JSON.stringify({ name: 'runtime-fixture', version: '1.0.0' }),
    'utf8'
  );
  await fsp.mkdir(path.join(runtimeNodeModules, '@runtime-scope', 'scoped-fixture'), { recursive: true });
  await fsp.writeFile(
    path.join(runtimeNodeModules, '@runtime-scope', 'scoped-fixture', 'package.json'),
    JSON.stringify({ name: '@runtime-scope/scoped-fixture', version: '1.0.0' }),
    'utf8'
  );
  await fsp.writeFile(
    path.join(seedDirectory, 'manifest.json'),
    `${JSON.stringify({
      schemaVersion: 1,
      profile: 'web',
      generatedAt: '2026-08-24T00:00:00.000Z',
      localPackages: [ARTICLE_TOOLS_PACKAGE]
    })}\n`,
    'utf8'
  );

  return {
    root,
    dshHome,
    seedDirectory,
    runtimeRoot,
    profileDirectory: path.join(dshHome, 'profiles', 'web'),
    sharedDirectory: path.join(dshHome, 'profiles', 'node_modules')
  };
}

function manager(data: Awaited<ReturnType<typeof fixture>>): ProfileSeedManager {
  return new ProfileSeedManager({
    dshHome: data.dshHome,
    profile: 'web',
    packaged: false,
    appPath: data.root,
    resourcesPath: path.join(data.root, 'resources'),
    runtimeRoot: data.runtimeRoot
  });
}

const pureBundles = ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'];
const desktopUpdaterPatch = [
  '# keep this default desktop entry',
  '- insert:',
  '    - id: desktop-updater',
  "      name: '@harnessdesk/desktop-updater'",
  '      inject: []',
  ''
].join('\n');

async function createPureProfile(data: Awaited<ReturnType<typeof fixture>>): Promise<void> {
  await fsp.mkdir(data.profileDirectory, { recursive: true });
  await fsp.writeFile(
    path.join(data.profileDirectory, 'package.json'),
    JSON.stringify({
      name: 'dsh-profile-web',
      private: true,
      dependencies: {},
      dsh: { profile: { bundles: pureBundles } }
    }, null, 2),
    'utf8'
  );
  await fsp.writeFile(path.join(data.profileDirectory, 'cordis.patch.yml'), desktopUpdaterPatch, 'utf8');
  await fsp.writeFile(path.join(data.profileDirectory, 'user-note.txt'), 'keep pure user data', 'utf8');
}

describe('ProfileSeedManager', () => {
  it('copies a fresh profile, materializes local plugins, and links runtime packages', async () => {
    const data = await fixture();
    const result = await manager(data).ensure();

    expect(result.status).toBe('applied');
    expect(await fsp.readFile(path.join(data.profileDirectory, 'package.json'), 'utf8')).toContain('dsh-profile-web');
    expect(await fsp.readFile(path.join(data.profileDirectory, PROFILE_SEED_MARKER), 'utf8')).toContain(
      'embedded-profile-seed'
    );
    const localPlugin = path.join(data.sharedDirectory, ARTICLE_TOOLS_PACKAGE);
    expect(await fsp.readFile(path.join(localPlugin, 'lib.js'), 'utf8')).toBe('entity plugin');
    expect((await fsp.lstat(localPlugin)).isSymbolicLink()).toBe(false);
    expect(await fsp.realpath(path.join(data.sharedDirectory, 'runtime-fixture'))).toBe(
      await fsp.realpath(path.join(data.runtimeRoot, 'harness', 'node_modules', 'runtime-fixture'))
    );
    expect(await fsp.realpath(path.join(data.sharedDirectory, '@runtime-scope', 'scoped-fixture'))).toBe(
      await fsp.realpath(path.join(data.runtimeRoot, 'harness', 'node_modules', '@runtime-scope', 'scoped-fixture'))
    );
  });

  it('skips an existing profile without replacing user content', async () => {
    const data = await fixture();
    await fsp.mkdir(data.profileDirectory, { recursive: true });
    const userFile = path.join(data.profileDirectory, 'user-note.txt');
    await fsp.writeFile(userFile, 'keep me', 'utf8');

    const result = await manager(data).ensure();

    expect(result.status).toBe('skipped-existing');
    expect(await fsp.readFile(userFile, 'utf8')).toBe('keep me');
    expect(await fsp.stat(path.join(data.profileDirectory, 'package.json')).catch(() => undefined)).toBeUndefined();
  });

  it('migrates a pure existing profile without replacing user files', async () => {
    const data = await fixture();
    await createPureProfile(data);

    const result = await manager(data).ensure();

    expect(result.status).toBe('migrated-pure');
    const packageManifest = JSON.parse(await fsp.readFile(path.join(data.profileDirectory, 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>;
      dsh: { profile: { bundles: string[] } };
    };
    expect(packageManifest.dependencies['fixture-plugin']).toBe('1.0.0');
    expect(packageManifest.dsh.profile.bundles).toEqual([...pureBundles, 'fixture-plugin']);
    const patch = await fsp.readFile(path.join(data.profileDirectory, 'cordis.patch.yml'), 'utf8');
    expect(patch).toContain('desktop-updater');
    expect((patch.match(/id: repolish-article/g) ?? []).length).toBe(1);
    expect(await fsp.readFile(path.join(data.profileDirectory, 'user-note.txt'), 'utf8')).toBe('keep pure user data');
    expect(await fsp.readFile(path.join(data.profileDirectory, 'cordis.yml'), 'utf8')).toBe('seed cordis\n');
    expect(await fsp.readFile(path.join(data.profileDirectory, 'pnpm-lock.yaml'), 'utf8')).toBe('seed lock\n');
    expect(await fsp.readFile(path.join(data.profileDirectory, 'pnpm-workspace.yaml'), 'utf8')).toBe('seed workspace\n');
    expect(await fsp.readFile(path.join(data.profileDirectory, 'node_modules', 'fixture-plugin', 'package.json'), 'utf8'))
      .toContain('fixture-plugin');
    expect(await fsp.readFile(path.join(data.profileDirectory, PROFILE_SEED_MARKER), 'utf8')).toContain('pure-profile');
  });

  it('skips a migrated pure profile on the second launch without duplicating patches', async () => {
    const data = await fixture();
    await createPureProfile(data);

    await expect(manager(data).ensure()).resolves.toMatchObject({ status: 'migrated-pure' });
    const packageBefore = await fsp.readFile(path.join(data.profileDirectory, 'package.json'), 'utf8');
    const patchBefore = await fsp.readFile(path.join(data.profileDirectory, 'cordis.patch.yml'), 'utf8');
    const second = await manager(data).ensure();

    expect(second.status).toBe('skipped-existing');
    expect(await fsp.readFile(path.join(data.profileDirectory, 'package.json'), 'utf8')).toBe(packageBefore);
    expect(await fsp.readFile(path.join(data.profileDirectory, 'cordis.patch.yml'), 'utf8')).toBe(patchBefore);
  });

  it('protects a profile with extra dependencies or patch entries', async () => {
    const data = await fixture();
    await fsp.mkdir(data.profileDirectory, { recursive: true });
    const packageContent = JSON.stringify({
      name: 'dsh-profile-web',
      private: true,
      dependencies: { 'user-plugin': '1.0.0' },
      dsh: { profile: { bundles: [...pureBundles, 'user-plugin'] } }
    }, null, 2);
    const patchContent = '- insert:\n    - id: user-plugin\n      name: user-plugin\n';
    await fsp.writeFile(path.join(data.profileDirectory, 'package.json'), packageContent, 'utf8');
    await fsp.writeFile(path.join(data.profileDirectory, 'cordis.patch.yml'), patchContent, 'utf8');
    await fsp.mkdir(path.join(data.profileDirectory, 'node_modules', 'user-plugin'), { recursive: true });
    await fsp.writeFile(path.join(data.profileDirectory, 'node_modules', 'user-plugin', 'keep.txt'), 'user package', 'utf8');

    const result = await manager(data).ensure();

    expect(result.status).toBe('skipped-existing');
    expect(await fsp.readFile(path.join(data.profileDirectory, 'package.json'), 'utf8')).toBe(packageContent);
    expect(await fsp.readFile(path.join(data.profileDirectory, 'cordis.patch.yml'), 'utf8')).toBe(patchContent);
    expect(await fsp.readFile(path.join(data.profileDirectory, 'node_modules', 'user-plugin', 'keep.txt'), 'utf8'))
      .toBe('user package');
    expect(await fsp.stat(path.join(data.profileDirectory, PROFILE_SEED_MARKER)).catch(() => undefined)).toBeUndefined();
  });

  it('does not overwrite a physical shared user package during pure migration', async () => {
    const data = await fixture();
    await createPureProfile(data);
    const physicalPackage = path.join(data.sharedDirectory, ARTICLE_TOOLS_PACKAGE);
    await fsp.mkdir(physicalPackage, { recursive: true });
    await fsp.writeFile(path.join(physicalPackage, 'user-owned.txt'), 'do not overwrite', 'utf8');

    const result = await manager(data).ensure();

    expect(result.status).toBe('migrated-pure');
    expect(await fsp.readFile(path.join(physicalPackage, 'user-owned.txt'), 'utf8')).toBe('do not overwrite');
    expect((await fsp.lstat(physicalPackage)).isSymbolicLink()).toBe(false);
  });

  it('reports missing seed resources without creating a profile', async () => {
    const data = await fixture();
    await fsp.rm(data.seedDirectory, { recursive: true, force: true });

    const result = await manager(data).ensure();

    expect(result.status).toBe('skipped-missing');
    expect(await fsp.stat(data.profileDirectory).catch(() => undefined)).toBeUndefined();
  });

  it('repairs a stale runtime junction while preserving physical packages', async () => {
    const data = await fixture();
    const staleTarget = path.join(data.root, 'stale-runtime-fixture');
    await fsp.mkdir(staleTarget, { recursive: true });
    const sharedRuntimeTarget = path.join(data.sharedDirectory, 'runtime-fixture');
    await fsp.mkdir(data.sharedDirectory, { recursive: true });
    await fsp.symlink(staleTarget, sharedRuntimeTarget, process.platform === 'win32' ? 'junction' : 'dir');

    const result = await manager(data).ensure();

    expect(result.status).toBe('applied');
    expect(await fsp.realpath(sharedRuntimeTarget)).toBe(
      await fsp.realpath(path.join(data.runtimeRoot, 'harness', 'node_modules', 'runtime-fixture'))
    );
    expect(fs.existsSync(staleTarget)).toBe(true);
  });
});
