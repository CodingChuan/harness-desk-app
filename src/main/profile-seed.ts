import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import type { RuntimeLogger } from './runtime-controller';

export const PROFILE_SEED_MARKER = '.harnessdesk-profile-seed.json';
export const PROFILE_SEED_SCHEMA_VERSION = 1;
export const ARTICLE_TOOLS_PACKAGE = 'dsh-repolish-article';

const PURE_PROFILE_BUNDLES = [
  '@deepseek-ai/dsh-base',
  '@deepseek-ai/dsh-web-app'
] as const;
const DESKTOP_UPDATER_IDS = new Set(['desktop-updater', '@harnessdesk/desktop-updater']);

export interface ProfileSeedManagerOptions {
  dshHome: string;
  profile: string;
  packaged: boolean;
  appPath: string;
  resourcesPath: string;
  runtimeRoot: string;
  logger?: RuntimeLogger;
}

export type ProfileSeedStatus = 'applied' | 'migrated-pure' | 'skipped-existing' | 'skipped-missing';

export interface ProfileSeedResult {
  status: ProfileSeedStatus;
  profileDirectory: string;
  sharedNodeModulesDirectory: string;
  localPackages: string[];
  runtimeLinks: number;
  reason?: string;
}

export interface ProfileSeedManifest {
  schemaVersion?: number;
  profile?: string;
  generatedAt?: string;
  localPackages?: string[];
}

type JsonObject = Record<string, unknown>;

interface SeedResources {
  seedDirectory: string;
  seedProfileDirectory: string;
  seedSharedDirectory: string;
  manifest: ProfileSeedManifest;
  packageManifest: JsonObject;
}

interface PureProfileInspection {
  pure: boolean;
  reason: string;
}

export class ProfileSeedError extends Error {
  public readonly code: string;

  public constructor(code: string, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'ProfileSeedError';
    this.code = code;
  }
}

const noopLogger: RuntimeLogger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined
};

function isReparsePoint(stats: fs.Stats): boolean {
  return stats.isSymbolicLink();
}

async function lstatOrUndefined(filePath: string): Promise<fs.Stats | undefined> {
  try {
    return await fsp.lstat(filePath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return undefined;
    }
    throw error;
  }
}

async function pathExists(filePath: string): Promise<boolean> {
  return (await lstatOrUndefined(filePath)) !== undefined;
}

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function readJsonObject(filePath: string): Promise<JsonObject | undefined> {
  try {
    const value: unknown = JSON.parse(await fsp.readFile(filePath, 'utf8'));
    return isJsonObject(value) ? value : undefined;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return undefined;
    }
    return undefined;
  }
}

async function loadSeedResources(
  seedDirectory: string,
  profile: string
): Promise<SeedResources> {
  const seedProfileDirectory = path.join(seedDirectory, 'profiles', profile);
  const manifestPath = path.join(seedDirectory, 'manifest.json');
  const manifestValue: unknown = JSON.parse(await fsp.readFile(manifestPath, 'utf8'));
  if (!isJsonObject(manifestValue)) {
    throw new Error('Profile seed manifest is not an object.');
  }
  const manifest = manifestValue as ProfileSeedManifest;
  if (manifest.schemaVersion !== PROFILE_SEED_SCHEMA_VERSION || manifest.profile !== profile) {
    throw new Error('Profile seed manifest schema or profile does not match.');
  }
  const packageManifest = await readJsonObject(path.join(seedProfileDirectory, 'package.json'));
  if (!packageManifest) {
    throw new Error('Profile seed package.json is missing or invalid.');
  }
  const seedDsh = isJsonObject(packageManifest.dsh) ? packageManifest.dsh : undefined;
  const seedProfile = seedDsh && isJsonObject(seedDsh.profile) ? seedDsh.profile : undefined;
  if (
    !isJsonObject(packageManifest.dependencies)
    || !seedProfile
    || !Array.isArray(seedProfile.bundles)
  ) {
    throw new Error('Profile seed package.json has an invalid dependency or bundle structure.');
  }
  return {
    seedDirectory,
    seedProfileDirectory,
    seedSharedDirectory: path.join(seedDirectory, 'profiles', 'node_modules'),
    manifest,
    packageManifest
  };
}

function stripYamlComments(content: string): string {
  return content
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+#.*$/, '').replace(/^\s*#.*$/, ''))
    .join('\n');
}

function patchEntryBlocks(content: string): string[][] | undefined {
  const lines = stripYamlComments(content)
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/, ''))
    .filter((line) => line.trim().length > 0);
  if (lines.length === 0) {
    return [];
  }
  if (lines.length === 1 && lines[0].trim() === '[]') {
    return [];
  }
  if (!lines.every((line) => line.trimStart() !== line || line.startsWith('- '))) {
    return undefined;
  }
  const blocks: string[][] = [];
  let current: string[] | undefined;
  for (const line of lines) {
    if (line.startsWith('- ')) {
      if (current) {
        blocks.push(current);
      }
      current = [line];
      continue;
    }
    if (!current) {
      return undefined;
    }
    current.push(line);
  }
  if (current) {
    blocks.push(current);
  }
  return blocks;
}

function entryValue(lines: string[], key: string): string | undefined {
  const pattern = new RegExp(`^\\s*(?:-\\s*)?${key}:\\s*['\"]?([^'\"\\s]+)`);
  for (const line of lines) {
    const match = line.match(pattern);
    if (match) {
      return match[1];
    }
  }
  return undefined;
}

function patchContainsArticle(content: string): boolean {
  const normalized = stripYamlComments(content);
  return /(?:^|\n)\s*(?:-\s*)?id:\s*['"]?repolish-article(?:['"]|\s|$)/m.test(normalized)
    || /(?:^|\n)\s*(?:-\s*)?name:\s*['"]?dsh-repolish-article(?:['"]|\s|$)/m.test(normalized);
}

function patchContainsOnlyDefaultContent(content: string): boolean {
  const blocks = patchEntryBlocks(content);
  if (!blocks) {
    return false;
  }
  return blocks.every((block) => {
    const first = block[0].trim();
    if (!first.startsWith('- insert:')) {
      return false;
    }
    const inlineValue = first.slice('- insert:'.length).trim();
    if (inlineValue && inlineValue !== '[]') {
      return false;
    }
    if (inlineValue === '[]') {
      return true;
    }
    const ids = block
      .map((line) => entryValue([line], 'id'))
      .filter((value): value is string => value !== undefined);
    const names = block
      .map((line) => entryValue([line], 'name'))
      .filter((value): value is string => value !== undefined);
    return (ids.length > 0 || names.length > 0)
      && ids.every((value) => DESKTOP_UPDATER_IDS.has(value))
      && names.every((value) => DESKTOP_UPDATER_IDS.has(value));
  });
}

function extractArticlePatch(seedPatch: string): string {
  const lines = seedPatch.split(/\r?\n/);
  let start = -1;
  for (let index = 0; index < lines.length; index += 1) {
    if (!/^-\s+insert:\s*$/.test(lines[index])) {
      continue;
    }
    let end = index + 1;
    while (end < lines.length && !/^-\s+insert:\s*$/.test(lines[end])) {
      end += 1;
    }
    if (lines.slice(index, end).some((candidate) => {
      return /\bid:\s*['"]?repolish-article(?:['"]|\s|$)/.test(candidate);
    })) {
      start = index;
      break;
    }
  }
  if (start >= 0) {
    let end = start + 1;
    while (end < lines.length && !/^-\s+insert:\s*$/.test(lines[end])) {
      end += 1;
    }
    const block = lines.slice(start, end).join('\n').trimEnd();
    if (block.length > 0) {
      return block;
    }
  }
  return [
    '- insert:',
    '    - id: repolish-article',
    "      name: 'dsh-repolish-article'",
    '      inject: [webServer, skills, sessions, tools, agents, subagents]'
  ].join('\n');
}

function appendArticlePatch(existing: string | undefined, seedPatch: string | undefined): string {
  const current = existing ?? '';
  if (patchContainsArticle(current)) {
    return current;
  }
  const articlePatch = extractArticlePatch(seedPatch ?? '');
  const emptyArray = /(^|\n)([ \t]*)\[\][ \t]*(?=\n|$)/.exec(current);
  if (emptyArray) {
    const prefix = current.slice(0, emptyArray.index + emptyArray[1].length);
    const suffixStart = emptyArray.index + emptyArray[0].length;
    return `${prefix}${articlePatch}${current.slice(suffixStart)}`;
  }
  const trimmed = current.trimEnd();
  return trimmed.length > 0 ? `${trimmed}\n${articlePatch}\n` : `${articlePatch}\n`;
}

function mergeProfilePackage(existing: JsonObject, seed: JsonObject): JsonObject {
  const existingDependencies = isJsonObject(existing.dependencies) ? existing.dependencies : {};
  const seedDependencies = isJsonObject(seed.dependencies) ? seed.dependencies : {};
  const existingDsh = isJsonObject(existing.dsh) ? existing.dsh : {};
  const seedDsh = isJsonObject(seed.dsh) ? seed.dsh : {};
  const existingProfile = isJsonObject(existingDsh.profile) ? existingDsh.profile : {};
  const seedProfile = isJsonObject(seedDsh.profile) ? seedDsh.profile : {};
  const existingBundles = Array.isArray(existingProfile.bundles) ? existingProfile.bundles : [];
  const seedBundles = Array.isArray(seedProfile.bundles) ? seedProfile.bundles : [];
  const bundles = [...existingBundles, ...seedBundles].filter(
    (bundle, index, all) => typeof bundle === 'string' && all.indexOf(bundle) === index
  );
  return {
    ...existing,
    dependencies: { ...seedDependencies, ...existingDependencies },
    dsh: {
      ...seedDsh,
      ...existingDsh,
      profile: {
        ...seedProfile,
        ...existingProfile,
        bundles
      }
    }
  };
}

async function atomicWriteText(filePath: string, content: string): Promise<void> {
  const parent = path.dirname(filePath);
  await fsp.mkdir(parent, { recursive: true });
  const temporary = path.join(parent, `.${path.basename(filePath)}-seed-write-${process.pid}-${Date.now()}`);
  const backup = path.join(parent, `.${path.basename(filePath)}-seed-backup-${process.pid}-${Date.now()}`);
  let backedUp = false;
  try {
    await fsp.writeFile(temporary, content, 'utf8');
    try {
      await fsp.rename(filePath, backup);
      backedUp = true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error;
      }
    }
    await fsp.rename(temporary, filePath);
    if (backedUp) {
      await fsp.rm(backup, { force: true });
    }
  } catch (error) {
    await fsp.rm(temporary, { force: true }).catch(() => undefined);
    if (backedUp) {
      await fsp.rm(filePath, { force: true }).catch(() => undefined);
      await fsp.rename(backup, filePath).catch(() => undefined);
    }
    throw error;
  } finally {
    await fsp.rm(backup, { force: true }).catch(() => undefined);
  }
}

async function copyMissingSeedFile(source: string, target: string): Promise<boolean> {
  if (!(await pathExists(source)) || (await pathExists(target))) {
    return false;
  }
  const parent = path.dirname(target);
  await fsp.mkdir(parent, { recursive: true });
  const staging = path.join(parent, `.${path.basename(target)}-seed-copy-${process.pid}-${Date.now()}`);
  await fsp.rm(staging, { recursive: true, force: true });
  try {
    await fsp.cp(source, staging, { recursive: true, force: false, dereference: true });
    const reparse = await containsReparsePoint(staging);
    if (reparse) {
      throw new ProfileSeedError('SEED_REPARSE_POINT', `Profile seed contains a reparse point: ${reparse}`);
    }
    try {
      await fsp.rename(staging, target);
      return true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST' || (await pathExists(target))) {
        return false;
      }
      throw error;
    }
  } finally {
    await fsp.rm(staging, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function inspectPureProfile(profileDirectory: string): Promise<PureProfileInspection> {
  const profileStats = await lstatOrUndefined(profileDirectory);
  if (!profileStats || !profileStats.isDirectory() || isReparsePoint(profileStats)) {
    return { pure: false, reason: 'profile-is-not-a-regular-directory' };
  }
  if (await pathExists(path.join(profileDirectory, PROFILE_SEED_MARKER))) {
    return { pure: false, reason: 'profile-seed-marker-exists' };
  }
  const packageStats = await lstatOrUndefined(path.join(profileDirectory, 'package.json'));
  if (!packageStats || !packageStats.isFile()) {
    return { pure: false, reason: 'profile-package-missing-or-not-a-file' };
  }
  const packageManifest = await readJsonObject(path.join(profileDirectory, 'package.json'));
  if (!packageManifest) {
    return { pure: false, reason: 'profile-package-invalid' };
  }
  if (!isJsonObject(packageManifest.dependencies) || Object.keys(packageManifest.dependencies).length !== 0) {
    return { pure: false, reason: 'profile-has-dependencies' };
  }
  for (const dependencyField of ['devDependencies', 'peerDependencies', 'optionalDependencies']) {
    if (isJsonObject(packageManifest[dependencyField]) && Object.keys(packageManifest[dependencyField]).length > 0) {
      return { pure: false, reason: 'profile-has-additional-dependencies' };
    }
  }
  const dsh = isJsonObject(packageManifest.dsh) ? packageManifest.dsh : undefined;
  const profile = dsh && isJsonObject(dsh.profile) ? dsh.profile : undefined;
  const bundles = profile && Array.isArray(profile.bundles) ? profile.bundles : undefined;
  if (
    !bundles
    || bundles.length !== PURE_PROFILE_BUNDLES.length
    || new Set(bundles).size !== PURE_PROFILE_BUNDLES.length
    || bundles.some((bundle) => !PURE_PROFILE_BUNDLES.includes(bundle as typeof PURE_PROFILE_BUNDLES[number]))
  ) {
    return { pure: false, reason: 'profile-has-custom-bundles' };
  }
  if (await pathExists(path.join(profileDirectory, 'node_modules'))) {
    return { pure: false, reason: 'profile-node-modules-exists' };
  }
  const patchPath = path.join(profileDirectory, 'cordis.patch.yml');
  if (await pathExists(patchPath)) {
    const patchStats = await lstatOrUndefined(patchPath);
    if (!patchStats || !patchStats.isFile()) {
      return { pure: false, reason: 'profile-patch-is-not-a-file' };
    }
    let patch: string;
    try {
      patch = await fsp.readFile(patchPath, 'utf8');
    } catch {
      return { pure: false, reason: 'profile-patch-unreadable' };
    }
    if (!patchContainsOnlyDefaultContent(patch)) {
      return { pure: false, reason: 'profile-has-custom-patch' };
    }
  }
  return { pure: true, reason: 'profile-is-pure-default' };
}

async function readTextState(filePath: string): Promise<{ exists: boolean; content?: string }> {
  const stats = await lstatOrUndefined(filePath);
  if (!stats) {
    return { exists: false };
  }
  if (!stats.isFile()) {
    throw new ProfileSeedError('PROFILE_SEED_FILE_TYPE', `Profile 文件不是普通文件：${filePath}`);
  }
  return { exists: true, content: await fsp.readFile(filePath, 'utf8') };
}

async function restoreTextState(
  filePath: string,
  state: { exists: boolean; content?: string }
): Promise<void> {
  if (state.exists) {
    await atomicWriteText(filePath, state.content ?? '');
  } else {
    await fsp.rm(filePath, { force: true });
  }
}

async function restoreTextStateIfUnchanged(
  filePath: string,
  expectedContent: string,
  state: { exists: boolean; content?: string }
): Promise<void> {
  const current = await readTextState(filePath);
  if (current.exists && current.content !== expectedContent) {
    return;
  }
  if (!current.exists && expectedContent.length > 0) {
    return;
  }
  await restoreTextState(filePath, state);
}

async function isProfileDirectoryPresent(profileDirectory: string): Promise<boolean> {
  const stats = await lstatOrUndefined(profileDirectory);
  if (!stats) {
    return false;
  }

  // Any existing directory may contain user data that is not represented by a
  // package.json yet. Never replace it during a first-launch migration.
  return true;
}

function samePath(left: string, right: string): boolean {
  const normalizedLeft = path.resolve(left);
  const normalizedRight = path.resolve(right);
  return process.platform === 'win32'
    ? normalizedLeft.toLowerCase() === normalizedRight.toLowerCase()
    : normalizedLeft === normalizedRight;
}

function packagePath(root: string, packageName: string): string {
  const parts = packageName.split('/');
  if (
    parts.length === 0 ||
    parts.some((part) => part.length === 0 || part === '.' || part === '..' || part.includes('\\'))
  ) {
    throw new ProfileSeedError('INVALID_SEED_PACKAGE', `Profile seed 包名无效：${packageName}`);
  }
  return path.join(root, ...parts);
}

async function removeReparsePoint(filePath: string): Promise<void> {
  await fsp.rm(filePath, { recursive: true, force: true });
}

async function installEntityPackage(sourceDirectory: string, targetDirectory: string): Promise<boolean> {
  const existing = await lstatOrUndefined(targetDirectory);
  if (existing) {
    if (!isReparsePoint(existing)) {
      return false;
    }
    // A reparse point is generated wiring, not user package contents. Remove
    // only the link itself; never follow it while cleaning up.
    await removeReparsePoint(targetDirectory);
  }

  const parent = path.dirname(targetDirectory);
  await fsp.mkdir(parent, { recursive: true });
  const staging = path.join(parent, `.${path.basename(targetDirectory)}-seed-${process.pid}-${Date.now()}`);
  await fsp.rm(staging, { recursive: true, force: true });
  try {
    await fsp.cp(sourceDirectory, staging, { recursive: true, force: false, dereference: true });
    const reparse = await containsReparsePoint(staging);
    if (reparse) {
      throw new ProfileSeedError('SEED_LOCAL_REPARSE_POINT', `本地插件 seed 仍包含 reparse point：${reparse}`);
    }
    await fsp.rename(staging, targetDirectory);
    return true;
  } catch (error) {
    await fsp.rm(staging, { recursive: true, force: true }).catch(() => undefined);
    throw error;
  }
}

async function ensureRuntimeLink(sourceDirectory: string, targetDirectory: string): Promise<'linked' | 'repaired' | 'preserved' | 'existing'> {
  const existing = await lstatOrUndefined(targetDirectory);
  if (existing) {
    if (!isReparsePoint(existing)) {
      return 'preserved';
    }
    try {
      const resolved = await fsp.realpath(targetDirectory);
      if (samePath(resolved, sourceDirectory)) {
        return 'existing';
      }
    } catch {
      // A broken generated link is safe to replace below.
    }
    await removeReparsePoint(targetDirectory);
  }

  await fsp.mkdir(path.dirname(targetDirectory), { recursive: true });
  const type: fs.symlink.Type = process.platform === 'win32' ? 'junction' : 'dir';
  try {
    await fsp.symlink(sourceDirectory, targetDirectory, type);
    return existing ? 'repaired' : 'linked';
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST' && (await lstatOrUndefined(targetDirectory))) {
      return 'preserved';
    }
    throw error;
  }
}

async function ensureRuntimeLinks(runtimeRoot: string, sharedDirectory: string): Promise<number> {
  const candidates = [
    path.join(runtimeRoot, 'harness', 'node_modules'),
    path.join(runtimeRoot, 'node_modules')
  ];
  const runtimeNodeModules = candidates.find((candidate) => fs.existsSync(candidate));
  if (!runtimeNodeModules) {
    return 0;
  }

  await fsp.mkdir(sharedDirectory, { recursive: true });
  let linked = 0;
  const entries = await fsp.readdir(runtimeNodeModules, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === '.bin' || entry.name.startsWith('.')) {
      continue;
    }
    const source = path.join(runtimeNodeModules, entry.name);
    if (entry.name.startsWith('@') && entry.isDirectory()) {
      const scopeEntries = await fsp.readdir(source, { withFileTypes: true });
      for (const scopedEntry of scopeEntries) {
        if (scopedEntry.name.startsWith('.')) {
          continue;
        }
        const scopedSource = path.join(source, scopedEntry.name);
        const scopedTarget = path.join(sharedDirectory, entry.name, scopedEntry.name);
        const result = await ensureRuntimeLink(scopedSource, scopedTarget);
        if (result === 'linked' || result === 'repaired') {
          linked += 1;
        }
      }
      continue;
    }
    if (!entry.isDirectory()) {
      continue;
    }
    const result = await ensureRuntimeLink(source, path.join(sharedDirectory, entry.name));
    if (result === 'linked' || result === 'repaired') {
      linked += 1;
    }
  }
  return linked;
}

async function containsReparsePoint(root: string): Promise<string | undefined> {
  const stats = await lstatOrUndefined(root);
  if (!stats) {
    return undefined;
  }
  if (isReparsePoint(stats)) {
    return root;
  }
  if (!stats.isDirectory()) {
    return undefined;
  }
  const entries = await fsp.readdir(root);
  for (const entry of entries) {
    const found = await containsReparsePoint(path.join(root, entry));
    if (found) {
      return found;
    }
  }
  return undefined;
}

export class ProfileSeedManager {
  private readonly dshHome: string;
  private readonly profile: string;
  private readonly packaged: boolean;
  private readonly appPath: string;
  private readonly resourcesPath: string;
  private readonly runtimeRoot: string;
  private readonly logger: RuntimeLogger;

  public constructor(options: ProfileSeedManagerOptions) {
    this.dshHome = path.resolve(options.dshHome);
    this.profile = options.profile;
    this.packaged = options.packaged;
    this.appPath = path.resolve(options.appPath);
    this.resourcesPath = path.resolve(options.resourcesPath);
    this.runtimeRoot = path.resolve(options.runtimeRoot);
    this.logger = options.logger ?? noopLogger;
    if (!/^[A-Za-z0-9_.-]+$/.test(this.profile)) {
      throw new ProfileSeedError('INVALID_PROFILE', 'Profile 名称无效。');
    }
  }

  public getSeedDirectory(): string {
    return this.packaged
      ? path.join(this.resourcesPath, 'profile-seed')
      : path.join(this.appPath, '.cache', 'profile-seed');
  }

  public getProfileDirectory(): string {
    return path.join(this.dshHome, 'profiles', this.profile);
  }

  public getSharedNodeModulesDirectory(): string {
    return path.join(this.dshHome, 'profiles', 'node_modules');
  }

  public async ensure(): Promise<ProfileSeedResult> {
    const profileDirectory = this.getProfileDirectory();
    const sharedNodeModulesDirectory = this.getSharedNodeModulesDirectory();
    const emptyResult = (status: ProfileSeedStatus, reason: string): ProfileSeedResult => ({
      status,
      profileDirectory,
      sharedNodeModulesDirectory,
      localPackages: [],
      runtimeLinks: 0,
      reason
    });

    const profilePresent = await pathExists(profileDirectory);
    let pureProfile = false;
    if (profilePresent) {
      const inspection = await inspectPureProfile(profileDirectory);
      if (!inspection.pure) {
        this.logger.info('Profile seed skipped because the Profile is user-owned.', {
          profile: this.profile,
          reason: inspection.reason
        });
        return emptyResult('skipped-existing', inspection.reason);
      }
      pureProfile = true;
    }

    const seedDirectory = this.getSeedDirectory();
    let resources: SeedResources;
    try {
      resources = await loadSeedResources(seedDirectory, this.profile);
    } catch (error) {
      this.logger.warn('Profile seed resources are unavailable; existing startup will continue.', {
        profile: this.profile,
        reason: error instanceof Error ? error.message : String(error)
      });
      return emptyResult('skipped-missing', 'seed-resources-missing');
    }

    if (pureProfile) {
      return this.migratePureProfile(resources, profileDirectory, sharedNodeModulesDirectory);
    }

    const localPackages = (resources.manifest.localPackages ?? [ARTICLE_TOOLS_PACKAGE]).slice();
    const parentDirectory = path.dirname(profileDirectory);
    await fsp.mkdir(parentDirectory, { recursive: true });
    const stagingDirectory = path.join(parentDirectory, `.${this.profile}-profile-seed-${process.pid}-${Date.now()}`);
    await fsp.rm(stagingDirectory, { recursive: true, force: true });
    let committed = false;
    try {
      await fsp.cp(resources.seedProfileDirectory, stagingDirectory, {
        recursive: true,
        force: false,
        dereference: true
      });
      const reparse = await containsReparsePoint(stagingDirectory);
      if (reparse) {
        throw new ProfileSeedError('SEED_REPARSE_POINT', `Profile seed contains a reparse point: ${reparse}`);
      }
      await fsp.writeFile(
        path.join(stagingDirectory, PROFILE_SEED_MARKER),
        `${JSON.stringify({
          schemaVersion: PROFILE_SEED_SCHEMA_VERSION,
          source: 'embedded-profile-seed',
          generatedAt: resources.manifest.generatedAt ?? null
        }, null, 2)}\n`,
        'utf8'
      );

      if (await isProfileDirectoryPresent(profileDirectory)) {
        return emptyResult('skipped-existing', 'profile-directory-created-during-seed');
      }
      for (const packageName of localPackages) {
        const sourceDirectory = packagePath(resources.seedSharedDirectory, packageName);
        if (!(await pathExists(sourceDirectory))) {
          throw new ProfileSeedError('SEED_LOCAL_PLUGIN_MISSING', `Profile seed 本地插件缺失：${packageName}`);
        }
        await installEntityPackage(sourceDirectory, packagePath(sharedNodeModulesDirectory, packageName));
      }
      const runtimeLinks = await ensureRuntimeLinks(this.runtimeRoot, sharedNodeModulesDirectory);
      if (await isProfileDirectoryPresent(profileDirectory)) {
        return emptyResult('skipped-existing', 'profile-directory-created-during-seed');
      }
      await fsp.rename(stagingDirectory, profileDirectory);
      committed = true;
      this.logger.info('Profile seed applied.', {
        profile: this.profile,
        localPackages,
        runtimeLinks
      });
      return {
        status: 'applied',
        profileDirectory,
        sharedNodeModulesDirectory,
        localPackages,
        runtimeLinks
      };
    } catch (error) {
      if (committed) {
        this.logger.warn('Profile seed was committed but shared dependency wiring failed.', {
          profile: this.profile,
          reason: error instanceof Error ? error.message : String(error)
        });
      }
      if (error instanceof ProfileSeedError) {
        throw error;
      }
      throw new ProfileSeedError(
        'PROFILE_SEED_FAILED',
        `Profile seed 初始化失败：${error instanceof Error ? error.message : String(error)}`,
        { cause: error }
      );
    } finally {
      if (!committed) {
        await fsp.rm(stagingDirectory, { recursive: true, force: true }).catch(() => undefined);
      }
    }
  }

  private async migratePureProfile(
    resources: SeedResources,
    profileDirectory: string,
    sharedNodeModulesDirectory: string
  ): Promise<ProfileSeedResult> {
    const packageFile = path.join(profileDirectory, 'package.json');
    const patchFile = path.join(profileDirectory, 'cordis.patch.yml');
    const markerFile = path.join(profileDirectory, PROFILE_SEED_MARKER);
    const packageState = await readTextState(packageFile);
    const patchState = await readTextState(patchFile);
    if (!packageState.exists || !packageState.content) {
      throw new ProfileSeedError('PROFILE_SEED_PURE_PACKAGE_MISSING', '纯净 Profile 的 package.json 不可读。');
    }

    let existingPackage: JsonObject;
    try {
      const parsed: unknown = JSON.parse(packageState.content);
      if (!isJsonObject(parsed)) {
        throw new Error('package.json is not an object.');
      }
      existingPackage = parsed;
    } catch (error) {
      throw new ProfileSeedError(
        'PROFILE_SEED_PURE_PACKAGE_INVALID',
        `纯净 Profile 的 package.json 无法解析：${error instanceof Error ? error.message : String(error)}`,
        { cause: error }
      );
    }

    const mergedPackage = `${JSON.stringify(mergeProfilePackage(existingPackage, resources.packageManifest), null, 2)}\n`;
    const seedPatchState = await readTextState(path.join(resources.seedProfileDirectory, 'cordis.patch.yml'));
    const currentPatch = patchState.content ?? '';
    const mergedPatch = appendArticlePatch(currentPatch, seedPatchState.content);
    const localPackages = (resources.manifest.localPackages ?? [ARTICLE_TOOLS_PACKAGE]).slice();
    const createdFiles: string[] = [];
    const createdLocalPackages: string[] = [];
    let packageChanged = false;
    let patchChanged = false;
    let markerChanged = false;
    let markerContent = '';
    try {
      await fsp.mkdir(profileDirectory, { recursive: true });
      const profileNodeModulesSource = path.join(resources.seedProfileDirectory, 'node_modules');
      const profileNodeModulesTarget = path.join(profileDirectory, 'node_modules');
      if (!(await pathExists(profileNodeModulesSource))) {
        throw new ProfileSeedError('SEED_PROFILE_NODE_MODULES_MISSING', 'Profile seed 的 node_modules 缺失。');
      }
      if (await copyMissingSeedFile(profileNodeModulesSource, profileNodeModulesTarget)) {
        createdFiles.push(profileNodeModulesTarget);
      }

      for (const fileName of ['cordis.yml', 'pnpm-lock.yaml', 'pnpm-workspace.yaml']) {
        const target = path.join(profileDirectory, fileName);
        if (await copyMissingSeedFile(path.join(resources.seedProfileDirectory, fileName), target)) {
          createdFiles.push(target);
        }
      }

      for (const packageName of localPackages) {
        const sourceDirectory = packagePath(resources.seedSharedDirectory, packageName);
        if (!(await pathExists(sourceDirectory))) {
          throw new ProfileSeedError('SEED_LOCAL_PLUGIN_MISSING', `Profile seed 本地插件缺失：${packageName}`);
        }
        if (await installEntityPackage(sourceDirectory, packagePath(sharedNodeModulesDirectory, packageName))) {
          createdLocalPackages.push(packageName);
        }
      }
      const runtimeLinks = await ensureRuntimeLinks(this.runtimeRoot, sharedNodeModulesDirectory);

      if (mergedPackage !== packageState.content) {
        await atomicWriteText(packageFile, mergedPackage);
        packageChanged = true;
      }
      if (mergedPatch !== currentPatch) {
        await atomicWriteText(patchFile, mergedPatch);
        patchChanged = true;
      }
      if (await pathExists(markerFile)) {
        throw new ProfileSeedError('PROFILE_SEED_CONCURRENT_MARKER', 'Profile seed marker 在迁移期间出现。');
      }
      markerContent = `${JSON.stringify({
        schemaVersion: PROFILE_SEED_SCHEMA_VERSION,
        source: 'embedded-profile-seed',
        migration: 'pure-profile',
        generatedAt: resources.manifest.generatedAt ?? null
      }, null, 2)}\n`;
      await atomicWriteText(markerFile, markerContent);
      markerChanged = true;
      this.logger.info('Pure Profile migrated with the embedded Profile seed.', {
        profile: this.profile,
        localPackages,
        runtimeLinks
      });
      return {
        status: 'migrated-pure',
        profileDirectory,
        sharedNodeModulesDirectory,
        localPackages,
        runtimeLinks,
        reason: 'profile-was-pure-default'
      };
    } catch (error) {
      if (markerChanged) {
        await restoreTextStateIfUnchanged(markerFile, markerContent, { exists: false }).catch(() => undefined);
      }
      if (patchChanged) {
        await restoreTextStateIfUnchanged(patchFile, mergedPatch, patchState).catch(() => undefined);
      }
      if (packageChanged) {
        await restoreTextStateIfUnchanged(packageFile, mergedPackage, packageState).catch(() => undefined);
      }
      for (const filePath of createdFiles.reverse()) {
        await fsp.rm(filePath, { recursive: true, force: true }).catch(() => undefined);
      }
      for (const packageName of createdLocalPackages.reverse()) {
        await fsp.rm(packagePath(sharedNodeModulesDirectory, packageName), { recursive: true, force: true }).catch(() => undefined);
      }
      if (error instanceof ProfileSeedError) {
        throw error;
      }
      throw new ProfileSeedError(
        'PROFILE_SEED_MIGRATION_FAILED',
        `纯净 Profile 迁移失败：${error instanceof Error ? error.message : String(error)}`,
        { cause: error }
      );
    }
  }
}
