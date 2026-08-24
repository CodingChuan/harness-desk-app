import { createHash } from 'node:crypto';
import fsp from 'node:fs/promises';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import type { AppUpdateStatus } from '../shared/contracts';
import type { RuntimeLogger } from './runtime-controller';

const REQUEST_TIMEOUT_MS = 15_000;
const MAX_DOWNLOAD_BYTES = 1_024 * 1024 * 1024;
const GITHUB_HOSTS = new Set(['api.github.com', 'github.com', 'objects.githubusercontent.com']);
const GITEE_HOST = 'gitee.com';

export type UpdateChannel = 'stable' | 'beta';
export type UpdateProvider = 'github' | 'gitee';

export interface UpdateSourceConfig {
  provider: UpdateProvider;
  owner: string;
  repo: string;
  channel: UpdateChannel;
  checkOnStartup: boolean;
  assetPattern: string;
  checksumPattern?: string;
}

export interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
  size?: number;
}

export interface GitHubRelease {
  tag_name: string;
  name?: string | null;
  draft?: boolean;
  prerelease?: boolean;
  html_url?: string | null;
  assets?: GitHubReleaseAsset[];
}

export interface ReleaseCandidate {
  release: GitHubRelease;
  version: string;
}

export type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export interface AppUpdaterOptions {
  appVersion: string;
  packaged: boolean;
  configPath: string;
  tempDirectory: string;
  logger?: RuntimeLogger;
  fetcher?: FetchLike;
  launchInstaller?: (installerPath: string) => Promise<void> | void;
  quit?: () => void;
}

export class AppUpdateError extends Error {
  public readonly code: string;

  public constructor(code: string, message: string) {
    super(message);
    this.name = 'AppUpdateError';
    this.code = code;
  }
}

export interface ParsedVersion {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
}

/** Parse the release versions accepted by the public updater contract. */
export function parseVersion(value: string): ParsedVersion | undefined {
  const match = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(
    value.trim()
  );
  if (!match) {
    return undefined;
  }
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split('.') : []
  };
}

function compareIdentifiers(left: string, right: string): number {
  const leftNumeric = /^\d+$/.test(left);
  const rightNumeric = /^\d+$/.test(right);
  if (leftNumeric && rightNumeric) {
    return Number(left) - Number(right);
  }
  if (leftNumeric !== rightNumeric) {
    return leftNumeric ? -1 : 1;
  }
  return left < right ? -1 : left > right ? 1 : 0;
}

/** Compare two SemVer values (leading v and build metadata are ignored). */
export function compareVersions(left: string, right: string): number {
  const a = parseVersion(left);
  const b = parseVersion(right);
  if (!a || !b) {
    throw new AppUpdateError('INVALID_VERSION', '更新版本号格式无效。');
  }
  for (const key of ['major', 'minor', 'patch'] as const) {
    if (a[key] !== b[key]) {
      return a[key] - b[key];
    }
  }
  if (a.prerelease.length === 0 && b.prerelease.length === 0) return 0;
  if (a.prerelease.length === 0) return 1;
  if (b.prerelease.length === 0) return -1;
  for (let index = 0; index < Math.max(a.prerelease.length, b.prerelease.length); index += 1) {
    if (a.prerelease[index] === undefined) return -1;
    if (b.prerelease[index] === undefined) return 1;
    const result = compareIdentifiers(a.prerelease[index], b.prerelease[index]);
    if (result !== 0) return result;
  }
  return 0;
}

function isPlaceholder(value: string): boolean {
  return /^(?:REPLACE_WITH|YOUR_|CHANGE_ME|example(?:-|_)?)/i.test(value.trim());
}

function validateRepositoryPart(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '' || isPlaceholder(value)) {
    throw new AppUpdateError('UPDATE_SOURCE_UNCONFIGURED', `更新源尚未配置 ${field}。`);
  }
  const normalized = value.trim();
  if (!/^[A-Za-z0-9_.-]+$/.test(normalized)) {
    throw new AppUpdateError('UPDATE_SOURCE_INVALID', `更新源 ${field} 格式无效。`);
  }
  return normalized;
}

export function parseUpdateSourceConfig(value: unknown): UpdateSourceConfig {
  if (typeof value !== 'object' || value === null) {
    throw new AppUpdateError('UPDATE_SOURCE_INVALID', '更新源配置必须是 JSON 对象。');
  }
  const raw = value as Record<string, unknown>;
  if (raw.provider !== 'github' && raw.provider !== 'gitee') {
    throw new AppUpdateError('UPDATE_SOURCE_INVALID', '更新源 provider 必须是 github 或 gitee。');
  }
  const owner = validateRepositoryPart(raw.owner, 'owner');
  const repo = validateRepositoryPart(raw.repo, 'repo');
  const channel = raw.channel === 'beta' ? 'beta' : raw.channel === 'stable' ? 'stable' : undefined;
  if (!channel) {
    throw new AppUpdateError('UPDATE_SOURCE_INVALID', '更新通道必须是 stable 或 beta。');
  }
  if (raw.checkOnStartup !== undefined && typeof raw.checkOnStartup !== 'boolean') {
    throw new AppUpdateError('UPDATE_SOURCE_INVALID', 'checkOnStartup 必须是布尔值。');
  }
  if (typeof raw.assetPattern !== 'string' || raw.assetPattern !== 'HarnessDeskApp-{version}-x64.exe') {
    throw new AppUpdateError('UPDATE_SOURCE_INVALID', '资产命名约束必须是 HarnessDeskApp-{version}-x64.exe。');
  }
  const checksumPattern = raw.checksumPattern;
  if (checksumPattern !== undefined && checksumPattern !== 'HarnessDeskApp-{version}-x64.exe.sha256') {
    throw new AppUpdateError('UPDATE_SOURCE_INVALID', 'checksumPattern 格式无效。');
  }
  return {
    provider: raw.provider,
    owner,
    repo,
    channel,
    checkOnStartup: raw.checkOnStartup !== false,
    assetPattern: raw.assetPattern,
    ...(checksumPattern ? { checksumPattern } : {})
  };
}

export function loadUpdateSourceConfig(configPath: string): UpdateSourceConfig {
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as unknown;
  } catch (error) {
    throw new AppUpdateError(
      'UPDATE_SOURCE_READ_FAILED',
      `无法读取更新源配置：${error instanceof Error ? error.message : String(error)}`
    );
  }
  return parseUpdateSourceConfig(parsed);
}

function releaseVersion(release: GitHubRelease): string | undefined {
  const tag = typeof release.tag_name === 'string' ? release.tag_name.trim() : '';
  return parseVersion(tag) ? tag.replace(/^v/i, '') : undefined;
}

export function selectRelease(
  releases: readonly GitHubRelease[],
  currentVersion: string,
  channel: UpdateChannel
): ReleaseCandidate | undefined {
  if (!parseVersion(currentVersion)) {
    throw new AppUpdateError('INVALID_VERSION', '当前桌面版本号格式无效。');
  }
  return releases
    .filter((release) => release.draft !== true && (channel === 'beta' || release.prerelease !== true))
    .map((release) => ({ release, version: releaseVersion(release) }))
    .filter((candidate): candidate is ReleaseCandidate => candidate.version !== undefined)
    .filter((candidate) => compareVersions(candidate.version, currentVersion) > 0)
    .sort((left, right) => compareVersions(right.version, left.version))[0];
}

function providerLabel(provider: UpdateProvider): string {
  return provider === 'gitee' ? 'Gitee' : 'GitHub';
}

function isAllowedHost(hostname: string, provider: UpdateProvider): boolean {
  const normalized = hostname.toLowerCase();
  if (provider === 'github') {
    return GITHUB_HOSTS.has(normalized);
  }
  return normalized === GITEE_HOST || normalized.endsWith(`.${GITEE_HOST}`);
}

function ensureHttps(urlValue: string, provider: UpdateProvider): URL {
  let url: URL;
  try {
    url = new URL(urlValue);
  } catch {
    throw new AppUpdateError('INVALID_DOWNLOAD_URL', '更新下载地址无效。');
  }
  if (url.protocol !== 'https:' || !isAllowedHost(url.hostname, provider)) {
    throw new AppUpdateError(
      'INVALID_DOWNLOAD_URL',
      `更新下载地址必须使用 ${providerLabel(provider)} 官方 HTTPS 域名。`
    );
  }
  return url;
}

function assetName(pattern: string, version: string): string {
  return pattern.replace('{version}', version);
}

function findAsset(release: GitHubRelease, name: string): GitHubReleaseAsset | undefined {
  return (release.assets ?? []).find((asset) => asset.name === name);
}

function invalidReleaseFormat(provider: UpdateProvider, detail: string): AppUpdateError {
  return new AppUpdateError(
    'UPDATE_CHECK_FAILED',
    `${providerLabel(provider)} 更新服务返回格式无效：${detail}`
  );
}

function normalizeReleaseAssets(value: unknown, provider: UpdateProvider, releaseIndex: number): GitHubReleaseAsset[] {
  if (!Array.isArray(value)) {
    throw invalidReleaseFormat(provider, `第 ${releaseIndex + 1} 个 Release 缺少 assets 数组。`);
  }
  return value.map((asset, assetIndex) => {
    if (typeof asset !== 'object' || asset === null) {
      throw invalidReleaseFormat(provider, `第 ${releaseIndex + 1} 个 Release 的第 ${assetIndex + 1} 个附件无效。`);
    }
    const raw = asset as Record<string, unknown>;
    const name = typeof raw.name === 'string' ? raw.name.trim() : '';
    const browserDownloadUrl = typeof raw.browser_download_url === 'string'
      ? raw.browser_download_url
      : typeof raw.download_url === 'string'
        ? raw.download_url
        : '';
    if (!name || !browserDownloadUrl) {
      throw invalidReleaseFormat(provider, `第 ${releaseIndex + 1} 个 Release 的附件字段无效。`);
    }
    if (raw.size !== undefined && (typeof raw.size !== 'number' || !Number.isFinite(raw.size) || raw.size < 0)) {
      throw invalidReleaseFormat(provider, `第 ${releaseIndex + 1} 个 Release 的附件大小无效。`);
    }
    return {
      name,
      browser_download_url: browserDownloadUrl,
      ...(raw.size !== undefined ? { size: raw.size } : {})
    };
  });
}

function normalizeReleases(value: unknown, provider: UpdateProvider): GitHubRelease[] {
  if (!Array.isArray(value)) {
    throw invalidReleaseFormat(provider, '顶层结果不是数组。');
  }
  return value.map((release, releaseIndex) => {
    if (typeof release !== 'object' || release === null) {
      throw invalidReleaseFormat(provider, `第 ${releaseIndex + 1} 个 Release 无效。`);
    }
    const raw = release as Record<string, unknown>;
    const tagName = typeof raw.tag_name === 'string' ? raw.tag_name.trim() : '';
    if (!tagName) {
      throw invalidReleaseFormat(provider, `第 ${releaseIndex + 1} 个 Release 缺少 tag_name。`);
    }
    for (const field of ['draft', 'prerelease'] as const) {
      if (raw[field] !== undefined && typeof raw[field] !== 'boolean') {
        throw invalidReleaseFormat(provider, `第 ${releaseIndex + 1} 个 Release 的 ${field} 字段无效。`);
      }
    }
    if (raw.name !== undefined && raw.name !== null && typeof raw.name !== 'string') {
      throw invalidReleaseFormat(provider, `第 ${releaseIndex + 1} 个 Release 的 name 字段无效。`);
    }
    const htmlUrl = raw.html_url ?? raw.url;
    if (htmlUrl !== undefined && htmlUrl !== null && typeof htmlUrl !== 'string') {
      throw invalidReleaseFormat(provider, `第 ${releaseIndex + 1} 个 Release 的 html_url 字段无效。`);
    }
    return {
      tag_name: tagName,
      ...(raw.name !== undefined ? { name: raw.name as string | null } : {}),
      ...(raw.draft !== undefined ? { draft: raw.draft as boolean } : {}),
      ...(raw.prerelease !== undefined ? { prerelease: raw.prerelease as boolean } : {}),
      ...(htmlUrl !== undefined ? { html_url: htmlUrl as string | null } : {}),
      assets: normalizeReleaseAssets(raw.assets, provider, releaseIndex)
    };
  });
}

function releaseApiUrl(config: UpdateSourceConfig): URL {
  const base = config.provider === 'gitee'
    ? `https://gitee.com/api/v5/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/releases`
    : `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/releases`;
  const url = ensureHttps(base, config.provider);
  if (config.provider === 'gitee') {
    url.searchParams.set('page', '1');
    url.searchParams.set('per_page', '100');
  } else {
    url.searchParams.set('per_page', '30');
  }
  return url;
}

function safeTempPath(directory: string, name: string): string {
  const root = path.resolve(directory);
  const candidate = path.resolve(root, path.basename(name));
  if (candidate !== root && !candidate.startsWith(`${root}${path.sep}`)) {
    throw new AppUpdateError('INVALID_DOWNLOAD_PATH', '更新文件路径无效。');
  }
  return candidate;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export class AppUpdater {
  private readonly appVersion: string;
  private readonly packaged: boolean;
  private readonly tempDirectory: string;
  private readonly logger: RuntimeLogger;
  private readonly fetcher: FetchLike;
  private readonly launchInstaller: (installerPath: string) => Promise<void>;
  private readonly quit?: () => void;
  private readonly listeners = new Set<(status: AppUpdateStatus) => void>();
  private readonly config?: UpdateSourceConfig;
  private readonly configError?: AppUpdateError;
  private state: AppUpdateStatus;
  private candidate?: ReleaseCandidate;
  private installerPath?: string;

  public constructor(options: AppUpdaterOptions) {
    this.appVersion = options.appVersion;
    this.packaged = options.packaged;
    this.tempDirectory = path.resolve(options.tempDirectory);
    this.logger = options.logger ?? { info: () => undefined, warn: () => undefined, error: () => undefined };
    this.fetcher = options.fetcher ?? fetch;
    this.launchInstaller = async (installerPath) => {
      if (options.launchInstaller) {
        await options.launchInstaller(installerPath);
        return;
      }
      await new Promise<void>((resolve, reject) => {
        const child = spawn(installerPath, [], { detached: true, stdio: 'ignore', windowsHide: true });
        child.once('error', reject);
        child.once('spawn', () => {
          child.unref();
          resolve();
        });
      });
    };
    this.quit = options.quit;
    try {
      this.config = loadUpdateSourceConfig(options.configPath);
    } catch (error) {
      this.configError = error instanceof AppUpdateError
        ? error
        : new AppUpdateError('UPDATE_SOURCE_INVALID', errorMessage(error));
    }
    const channel = this.config?.channel ?? 'stable';
    this.state = this.config
      ? {
          state: 'up-to-date',
          message: '尚未检查更新。',
          currentVersion: this.appVersion,
          channel
        }
      : {
          state: 'unconfigured',
          message: this.configError?.code === 'UPDATE_SOURCE_UNCONFIGURED'
            ? '尚未配置版本更新源。'
            : '版本更新源配置无效。',
          currentVersion: this.appVersion,
          channel,
          errorCode: this.configError?.code
        };
  }

  public getState(): AppUpdateStatus {
    return { ...this.state };
  }

  public shouldCheckOnStartup(): boolean {
    return this.config?.checkOnStartup === true;
  }

  public subscribe(listener: (status: AppUpdateStatus) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public async check(silent = false): Promise<AppUpdateStatus> {
    if (!this.packaged) {
      return this.fail('DEVELOPMENT_MODE', '开发模式不可安装更新。', silent);
    }
    if (!this.config) {
      return this.getState();
    }
    this.candidate = undefined;
    this.installerPath = undefined;
    this.setState({ state: 'checking', message: '正在检查版本更新。', errorCode: undefined });
    try {
      const releases = await this.fetchReleases(this.config);
      const candidate = selectRelease(releases, this.appVersion, this.config.channel);
      if (!candidate) {
        this.setState({ state: 'up-to-date', message: '当前已是最新版本。', latestVersion: undefined, releaseName: undefined, releaseUrl: undefined, assetName: undefined, progress: undefined });
        return this.getState();
      }
      const expectedAsset = assetName(this.config.assetPattern, candidate.version);
      const asset = findAsset(candidate.release, expectedAsset);
      if (!asset) {
        throw new AppUpdateError('RELEASE_ASSET_MISSING', `Release 缺少资产 ${expectedAsset}。`);
      }
      ensureHttps(asset.browser_download_url, this.config.provider);
      this.candidate = candidate;
      this.setState({
        state: 'available',
        message: `发现新版本 ${candidate.version}。`,
        latestVersion: candidate.version,
        releaseName: candidate.release.name ?? undefined,
        releaseUrl: typeof candidate.release.html_url === 'string' ? candidate.release.html_url : undefined,
        assetName: expectedAsset,
        progress: undefined,
        errorCode: undefined
      });
    } catch (error) {
      const normalized = error instanceof AppUpdateError
        ? error
        : new AppUpdateError('UPDATE_CHECK_FAILED', '更新检查失败，请稍后重试。');
      this.logger.warn('Desktop update check failed.', { code: normalized.code, message: normalized.message, silent });
      this.setState({ state: 'error', message: normalized.message, errorCode: normalized.code, progress: undefined });
    }
    return this.getState();
  }

  public async download(): Promise<AppUpdateStatus> {
    if (!this.packaged) {
      return this.fail('DEVELOPMENT_MODE', '开发模式不可安装更新。', false);
    }
    if (!this.config) {
      return this.getState();
    }
    if (!this.candidate) {
      await this.check();
    }
    if (!this.candidate) {
      return this.getState();
    }
    const version = this.candidate.version;
    const expectedName = assetName(this.config.assetPattern, version);
    const asset = findAsset(this.candidate.release, expectedName);
    if (!asset) {
      return this.fail('RELEASE_ASSET_MISSING', `Release 缺少资产 ${expectedName}。`, false);
    }
    const url = ensureHttps(asset.browser_download_url, this.config.provider);
    const destination = safeTempPath(this.tempDirectory, expectedName);
    const partial = `${destination}.download`;
    this.setState({ state: 'downloading', message: '正在下载桌面端安装包。', progress: 0, errorCode: undefined });
    try {
      await fsp.mkdir(this.tempDirectory, { recursive: true });
      await fsp.rm(partial, { force: true });
      const response = await this.fetchWithTimeout(url, undefined, this.config.provider);
      if (!response.ok) {
        throw new AppUpdateError('DOWNLOAD_FAILED', `下载失败（HTTP ${response.status}）。`);
      }
      const total = Number(response.headers.get('content-length') ?? asset.size ?? 0);
      if (Number.isFinite(total) && total > MAX_DOWNLOAD_BYTES) {
        throw new AppUpdateError('DOWNLOAD_TOO_LARGE', '更新安装包超过允许大小。');
      }
      let written = 0;
      const handle = await fsp.open(partial, 'w');
      try {
        if (response.body) {
          const reader = response.body.getReader();
          while (true) {
            const chunk = await reader.read();
            if (chunk.done) break;
            if (!chunk.value) continue;
            written += chunk.value.byteLength;
            if (written > MAX_DOWNLOAD_BYTES) {
              throw new AppUpdateError('DOWNLOAD_TOO_LARGE', '更新安装包超过允许大小。');
            }
            await handle.write(chunk.value);
            const progress = total > 0 ? Math.min(99, Math.round((written / total) * 100)) : undefined;
            this.setState({ progress });
          }
        } else {
          const content = new Uint8Array(await response.arrayBuffer());
          if (content.byteLength > MAX_DOWNLOAD_BYTES) {
            throw new AppUpdateError('DOWNLOAD_TOO_LARGE', '更新安装包超过允许大小。');
          }
          written = content.byteLength;
          await handle.write(content);
        }
      } finally {
        await handle.close();
      }
      if (written === 0) {
        throw new AppUpdateError('DOWNLOAD_EMPTY', '更新安装包为空。');
      }
      const checksumAsset = this.config.checksumPattern
        ? findAsset(this.candidate.release, assetName(this.config.checksumPattern, version))
        : undefined;
      if (checksumAsset) {
        await this.verifyChecksum(partial, checksumAsset, this.config.provider);
      }
      await fsp.rm(destination, { force: true });
      await fsp.rename(partial, destination);
      this.installerPath = destination;
      this.setState({ state: 'downloaded', message: '更新安装包已下载，可以安装。', progress: 100, errorCode: undefined });
    } catch (error) {
      await fsp.rm(partial, { force: true }).catch(() => undefined);
      const normalized = error instanceof AppUpdateError
        ? error
        : new AppUpdateError('DOWNLOAD_FAILED', '更新下载失败，请稍后重试。');
      this.logger.warn('Desktop update download failed.', { code: normalized.code, message: normalized.message });
      this.setState({ state: 'error', message: normalized.message, errorCode: normalized.code, progress: undefined });
    }
    return this.getState();
  }

  public async install(beforeInstall?: () => Promise<void> | void): Promise<AppUpdateStatus> {
    if (!this.packaged) {
      return this.fail('DEVELOPMENT_MODE', '开发模式不可安装更新。', false);
    }
    if (!this.installerPath || !fs.existsSync(this.installerPath)) {
      return this.fail('UPDATE_NOT_DOWNLOADED', '请先下载更新安装包。', false);
    }
    this.setState({ state: 'installing', message: '正在停止 Harness 并启动安装程序。', errorCode: undefined });
    try {
      await beforeInstall?.();
      await this.launchInstaller(this.installerPath);
      this.quit?.();
    } catch (error) {
      const normalized = new AppUpdateError('INSTALL_FAILED', '更新安装程序启动失败，请保留当前版本。');
      this.logger.error('Desktop update install failed.', { code: normalized.code, message: errorMessage(error) });
      this.setState({ state: 'error', message: normalized.message, errorCode: normalized.code });
    }
    return this.getState();
  }

  private setState(patch: Partial<AppUpdateStatus>): void {
    this.state = { ...this.state, ...patch };
    const snapshot = this.getState();
    for (const listener of this.listeners) {
      try {
        listener(snapshot);
      } catch {
        // A renderer listener must never break update bookkeeping.
      }
    }
  }

  private fail(code: string, message: string, _silent: boolean): AppUpdateStatus {
    this.setState({ state: 'error', message, errorCode: code, progress: undefined });
    return this.getState();
  }

  private async fetchReleases(config: UpdateSourceConfig): Promise<GitHubRelease[]> {
    const url = releaseApiUrl(config);
    const response = await this.fetchWithTimeout(url, {
      headers: {
        accept: config.provider === 'gitee' ? 'application/json' : 'application/vnd.github+json',
        'user-agent': 'HarnessDeskApp-updater'
      }
    }, config.provider);
    if (!response.ok) {
      throw new AppUpdateError(
        'UPDATE_CHECK_FAILED',
        `${providerLabel(config.provider)} 更新服务返回 HTTP ${response.status}。`
      );
    }
    return normalizeReleases(await response.json(), config.provider);
  }

  private async fetchWithTimeout(url: URL, init: RequestInit | undefined, provider: UpdateProvider): Promise<Response> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await this.fetcher(url, { ...init, signal: controller.signal });
      if (response.url) {
        ensureHttps(response.url, provider);
      }
      return response;
    } catch (error) {
      if (controller.signal.aborted) {
        throw new AppUpdateError('UPDATE_TIMEOUT', '更新服务响应超时。');
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  private async verifyChecksum(
    filePath: string,
    checksumAsset: GitHubReleaseAsset,
    provider: UpdateProvider
  ): Promise<void> {
    const url = ensureHttps(checksumAsset.browser_download_url, provider);
    const response = await this.fetchWithTimeout(url, undefined, provider);
    if (!response.ok) {
      throw new AppUpdateError('CHECKSUM_FAILED', '无法下载更新校验文件。');
    }
    const text = await response.text();
    const expected = /\b[a-f0-9]{64}\b/i.exec(text)?.[0]?.toLowerCase();
    if (!expected) {
      throw new AppUpdateError('CHECKSUM_FAILED', '更新校验文件格式无效。');
    }
    const hash = createHash('sha256');
    for await (const chunk of fs.createReadStream(filePath)) {
      hash.update(chunk as Buffer);
    }
    if (hash.digest('hex').toLowerCase() !== expected) {
      throw new AppUpdateError('CHECKSUM_MISMATCH', '更新安装包校验失败，已取消安装。');
    }
  }
}
