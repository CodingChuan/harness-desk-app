import { createHash } from 'node:crypto';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AppUpdater,
  AppUpdateError,
  compareVersions,
  parseUpdateSourceConfig,
  selectRelease
} from './app-updater';

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => fsp.rm(directory, { recursive: true, force: true })));
});

async function fixtureConfig(provider: 'github' | 'gitee' = 'github'): Promise<{ directory: string; configPath: string; tempDirectory: string }> {
  const directory = await fsp.mkdtemp(path.join(os.tmpdir(), 'harnessdesk-updater-'));
  temporaryDirectories.push(directory);
  const configPath = path.join(directory, 'update-source.json');
  await fsp.writeFile(configPath, JSON.stringify({
    provider,
    owner: 'owner',
    repo: 'repo',
    channel: 'stable',
    checkOnStartup: true,
    assetPattern: 'HarnessDeskApp-{version}-x64.exe',
    checksumPattern: 'HarnessDeskApp-{version}-x64.exe.sha256'
  }), 'utf8');
  return { directory, configPath, tempDirectory: path.join(directory, 'downloads') };
}

describe('desktop updater version and release helpers', () => {
  it('compares stable and prerelease SemVer values', () => {
    expect(compareVersions('v1.2.0', '1.1.9')).toBeGreaterThan(0);
    expect(compareVersions('1.2.0-beta.2', '1.2.0-beta.10')).toBeLessThan(0);
    expect(compareVersions('1.2.0', '1.2.0-rc.1')).toBeGreaterThan(0);
  });

  it('selects the highest eligible release and filters stable prereleases', () => {
    const releases = [
      { tag_name: 'v1.3.0-beta.1', prerelease: true },
      { tag_name: 'v1.2.0', prerelease: false },
      { tag_name: 'v1.4.0', draft: true },
      { tag_name: 'v1.1.0', prerelease: false }
    ];
    expect(selectRelease(releases, '1.0.0', 'stable')?.version).toBe('1.2.0');
    expect(selectRelease(releases, '1.0.0', 'beta')?.version).toBe('1.3.0-beta.1');
    expect(selectRelease(releases, '1.2.0', 'stable')).toBeUndefined();
  });

  it('rejects placeholders and unsafe asset naming in source config', () => {
    expect(() => parseUpdateSourceConfig({
      provider: 'github', owner: 'REPLACE_WITH_GITHUB_OWNER', repo: 'repo', channel: 'stable', assetPattern: 'HarnessDeskApp-{version}-x64.exe'
    })).toThrowError(AppUpdateError);
    expect(() => parseUpdateSourceConfig({
      provider: 'github', owner: 'owner', repo: 'repo', channel: 'stable', assetPattern: 'other.exe'
    })).toThrowError(AppUpdateError);
  });

  it('accepts the Gitee provider with the same safe repository validation', () => {
    expect(parseUpdateSourceConfig({
      provider: 'gitee',
      owner: 'mengchuanc',
      repo: 'harness-desk-app',
      channel: 'stable',
      checkOnStartup: true,
      assetPattern: 'HarnessDeskApp-{version}-x64.exe',
      checksumPattern: 'HarnessDeskApp-{version}-x64.exe.sha256'
    })).toEqual({
      provider: 'gitee',
      owner: 'mengchuanc',
      repo: 'harness-desk-app',
      channel: 'stable',
      checkOnStartup: true,
      assetPattern: 'HarnessDeskApp-{version}-x64.exe',
      checksumPattern: 'HarnessDeskApp-{version}-x64.exe.sha256'
    });
    expect(() => parseUpdateSourceConfig({
      provider: 'gitlab',
      owner: 'owner',
      repo: 'repo',
      channel: 'stable',
      assetPattern: 'HarnessDeskApp-{version}-x64.exe'
    })).toThrowError(AppUpdateError);
  });

  it('reports malformed Gitee release JSON with a provider-specific error', async () => {
    const fixture = await fixtureConfig('gitee');
    const updater = new AppUpdater({
      appVersion: '1.0.0', packaged: true, configPath: fixture.configPath, tempDirectory: fixture.tempDirectory,
      fetcher: async (input) => {
        expect(String(input)).toContain('https://gitee.com/api/v5/repos/owner/repo/releases?page=1&per_page=100');
        return new Response(JSON.stringify({ releases: [] }), { status: 200 });
      }
    });
    const status = await updater.check();
    expect(status.state).toBe('error');
    expect(status.errorCode).toBe('UPDATE_CHECK_FAILED');
    expect(status.message).toContain('Gitee');
    expect(status.message).not.toContain('GitHub');
  });

  it('rejects a Gitee API redirect that lands on an unknown host', async () => {
    const fixture = await fixtureConfig('gitee');
    const updater = new AppUpdater({
      appVersion: '1.0.0', packaged: true, configPath: fixture.configPath, tempDirectory: fixture.tempDirectory,
      fetcher: async () => {
        const response = new Response('[]', { status: 200 });
        Object.defineProperty(response, 'url', { value: 'https://downloads.example.invalid/releases' });
        return response;
      }
    });
    const status = await updater.check();
    expect(status.state).toBe('error');
    expect(status.errorCode).toBe('INVALID_DOWNLOAD_URL');
  });

  it('reports a Gitee HTTP error without treating it as a GitHub failure', async () => {
    const fixture = await fixtureConfig('gitee');
    const updater = new AppUpdater({
      appVersion: '1.0.0', packaged: true, configPath: fixture.configPath, tempDirectory: fixture.tempDirectory,
      fetcher: async () => new Response('service unavailable', { status: 503 })
    });
    const status = await updater.check();
    expect(status.state).toBe('error');
    expect(status.errorCode).toBe('UPDATE_CHECK_FAILED');
    expect(status.message).toContain('Gitee');
    expect(status.message).not.toContain('GitHub');
  });
});

describe('AppUpdater', () => {
  it('does not attempt installation in development mode', async () => {
    const fixture = await fixtureConfig();
    let launched = false;
    const updater = new AppUpdater({
      appVersion: '1.0.0', packaged: false, configPath: fixture.configPath, tempDirectory: fixture.tempDirectory,
      launchInstaller: () => { launched = true }
    });
    const status = await updater.check();
    expect(status.state).toBe('error');
    expect(status.errorCode).toBe('DEVELOPMENT_MODE');
    await updater.install();
    expect(launched).toBe(false);
  });

  it('checks, downloads and installs a matching NSIS asset', async () => {
    const fixture = await fixtureConfig();
    const requests: string[] = [];
    let launchedPath = '';
    let quit = false;
    const updater = new AppUpdater({
      appVersion: '1.0.0', packaged: true, configPath: fixture.configPath, tempDirectory: fixture.tempDirectory,
      fetcher: async (input) => {
        const url = String(input);
        requests.push(url);
        if (url.includes('/releases')) {
          return new Response(JSON.stringify([{
            tag_name: 'v1.1.0', name: 'First release', html_url: 'https://github.com/owner/repo/releases/tag/v1.1.0',
            assets: [{ name: 'HarnessDeskApp-1.1.0-x64.exe', browser_download_url: 'https://github.com/owner/repo/releases/download/v1.1.0/HarnessDeskApp-1.1.0-x64.exe' }]
          }]), { status: 200, headers: { 'content-type': 'application/json' } });
        }
        return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-length': '3' } });
      },
      launchInstaller: (installerPath) => { launchedPath = installerPath },
      quit: () => { quit = true }
    });
    expect((await updater.check()).state).toBe('available');
    expect((await updater.download()).state).toBe('downloaded');
    expect((await updater.install()).state).toBe('installing');
    expect(path.basename(launchedPath)).toBe('HarnessDeskApp-1.1.0-x64.exe');
    expect(quit).toBe(true);
    expect(requests.some((url) => url.includes('/releases'))).toBe(true);
  });

  it('checks, downloads and installs a Gitee x64 asset with checksum verification', async () => {
    const fixture = await fixtureConfig('gitee');
    const requests: string[] = [];
    const payload = new Uint8Array([1, 2, 3]);
    const checksum = createHash('sha256').update(payload).digest('hex');
    let launchedPath = '';
    let quit = false;
    const updater = new AppUpdater({
      appVersion: '1.0.0', packaged: true, configPath: fixture.configPath, tempDirectory: fixture.tempDirectory,
      fetcher: async (input) => {
        const url = new URL(String(input));
        requests.push(url.toString());
        if (url.pathname.endsWith('/releases')) {
          return new Response(JSON.stringify([{
            tag_name: 'v1.1.0', name: 'Gitee release', html_url: 'https://gitee.com/owner/repo/releases/tag/v1.1.0',
            assets: [
              {
                name: 'HarnessDeskApp-1.1.0-x64.exe',
                browser_download_url: 'https://attachments.gitee.com/owner/repo/attach_files/1/HarnessDeskApp-1.1.0-x64.exe'
              },
              {
                name: 'HarnessDeskApp-1.1.0-x64.exe.sha256',
                download_url: 'https://gitee.com/owner/repo/attach_files/2/HarnessDeskApp-1.1.0-x64.exe.sha256'
              }
            ]
          }]), { status: 200, headers: { 'content-type': 'application/json' } });
        }
        if (url.pathname.endsWith('.sha256')) {
          return new Response(`${checksum}  HarnessDeskApp-1.1.0-x64.exe\n`, { status: 200 });
        }
        return new Response(payload, { status: 200, headers: { 'content-length': String(payload.byteLength) } });
      },
      launchInstaller: (installerPath) => { launchedPath = installerPath },
      quit: () => { quit = true }
    });
    expect((await updater.check()).state).toBe('available');
    expect(requests[0]).toContain('https://gitee.com/api/v5/repos/owner/repo/releases?page=1&per_page=100');
    expect(requests.some((url) => url.includes('api.github.com'))).toBe(false);
    expect((await updater.download()).state).toBe('downloaded');
    expect(requests.some((url) => url.endsWith('.sha256'))).toBe(true);
    expect((await updater.install()).state).toBe('installing');
    expect(path.basename(launchedPath)).toBe('HarnessDeskApp-1.1.0-x64.exe');
    expect(quit).toBe(true);
  });

  it('rejects an unknown Gitee checksum host without replacing an existing installer', async () => {
    const fixture = await fixtureConfig('gitee');
    const oldInstaller = path.join(fixture.tempDirectory, 'HarnessDeskApp-1.1.0-x64.exe');
    await fsp.mkdir(fixture.tempDirectory, { recursive: true });
    await fsp.writeFile(oldInstaller, 'old installer', 'utf8');
    const updater = new AppUpdater({
      appVersion: '1.0.0', packaged: true, configPath: fixture.configPath, tempDirectory: fixture.tempDirectory,
      fetcher: async (input) => {
        const url = new URL(String(input));
        if (url.pathname.endsWith('/releases')) {
          return new Response(JSON.stringify([{
            tag_name: 'v1.1.0',
            assets: [
              {
                name: 'HarnessDeskApp-1.1.0-x64.exe',
                browser_download_url: 'https://gitee.com/owner/repo/attach_files/1/HarnessDeskApp-1.1.0-x64.exe'
              },
              {
                name: 'HarnessDeskApp-1.1.0-x64.exe.sha256',
                browser_download_url: 'https://downloads.example.invalid/HarnessDeskApp-1.1.0-x64.exe.sha256'
              }
            ]
          }]), { status: 200 });
        }
        return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
      }
    });
    expect((await updater.check()).state).toBe('available');
    const status = await updater.download();
    expect(status.state).toBe('error');
    expect(status.errorCode).toBe('INVALID_DOWNLOAD_URL');
    expect(await fsp.readFile(oldInstaller, 'utf8')).toBe('old installer');
    await expect(fsp.stat(`${oldInstaller}.download`)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('cleans the partial Gitee installer after a checksum mismatch', async () => {
    const fixture = await fixtureConfig('gitee');
    const updater = new AppUpdater({
      appVersion: '1.0.0', packaged: true, configPath: fixture.configPath, tempDirectory: fixture.tempDirectory,
      fetcher: async (input) => {
        const url = new URL(String(input));
        if (url.pathname.endsWith('/releases')) {
          return new Response(JSON.stringify([{
            tag_name: 'v1.1.0',
            assets: [
              {
                name: 'HarnessDeskApp-1.1.0-x64.exe',
                browser_download_url: 'https://gitee.com/owner/repo/attach_files/1/HarnessDeskApp-1.1.0-x64.exe'
              },
              {
                name: 'HarnessDeskApp-1.1.0-x64.exe.sha256',
                browser_download_url: 'https://gitee.com/owner/repo/attach_files/2/HarnessDeskApp-1.1.0-x64.exe.sha256'
              }
            ]
          }]), { status: 200 });
        }
        if (url.pathname.endsWith('.sha256')) {
          return new Response(`${'0'.repeat(64)}  HarnessDeskApp-1.1.0-x64.exe\n`, { status: 200 });
        }
        return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
      }
    });
    expect((await updater.check()).state).toBe('available');
    const status = await updater.download();
    expect(status.state).toBe('error');
    expect(status.errorCode).toBe('CHECKSUM_MISMATCH');
    await expect(fsp.stat(path.join(fixture.tempDirectory, 'HarnessDeskApp-1.1.0-x64.exe'))).rejects.toMatchObject({ code: 'ENOENT' });
    await expect(fsp.stat(path.join(fixture.tempDirectory, 'HarnessDeskApp-1.1.0-x64.exe.download'))).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('refuses a release without the exact x64 asset', async () => {
    const fixture = await fixtureConfig();
    const updater = new AppUpdater({
      appVersion: '1.0.0', packaged: true, configPath: fixture.configPath, tempDirectory: fixture.tempDirectory,
      fetcher: async () => new Response(JSON.stringify([{
        tag_name: 'v1.1.0', assets: [{ name: 'HarnessDeskApp-1.1.0-arm64.exe', browser_download_url: 'https://github.com/owner/repo/download/arm64' }]
      }]), { status: 200 })
    });
    const status = await updater.check();
    expect(status.state).toBe('error');
    expect(status.errorCode).toBe('RELEASE_ASSET_MISSING');
  });
});
