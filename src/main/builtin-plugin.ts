import fsp from 'node:fs/promises';
import fs from 'node:fs';
import path from 'node:path';
import type { RuntimeLogger } from './runtime-controller';

export const BUILTIN_PLUGIN_NAME = '@harnessdesk/desktop-updater';
export const BUILTIN_PLUGIN_ID = 'desktop-updater';

export interface BuiltinPluginManagerOptions {
  dshHome: string;
  profile: string;
  packaged: boolean;
  appPath: string;
  resourcesPath: string;
  logger?: RuntimeLogger;
}

export class BuiltinPluginError extends Error {
  public readonly code: string;

  public constructor(code: string, message: string) {
    super(message);
    this.name = 'BuiltinPluginError';
    this.code = code;
  }
}

const noopLogger: RuntimeLogger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined
};

function packageDirectory(root: string): string {
  return path.join(root, '@harnessdesk', 'desktop-updater');
}

function patchEntry(lineEnding = '\n'): string {
  return [
    `- insert:`,
    `    - id: ${BUILTIN_PLUGIN_ID}`,
    `      name: '${BUILTIN_PLUGIN_NAME}'`,
    `      inject: []`,
    ''
  ].join(lineEnding);
}

function hasBuiltinPatch(content: string): boolean {
  return new RegExp(`(?:id:\\s*${BUILTIN_PLUGIN_ID}|name:\\s*['"]?${BUILTIN_PLUGIN_NAME.replace('/', '\\/')}['"]?)`).test(content);
}

function hasYamlArrayRoot(content: string): boolean {
  const withoutComments = content
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*#.*$/, '').replace(/\s+#.*$/, '').trim())
    .filter((line) => line !== '');
  return withoutComments.length === 0 || withoutComments[0].startsWith('-') || withoutComments[0].startsWith('[');
}

async function atomicWrite(filePath: string, content: string): Promise<void> {
  const temporary = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fsp.writeFile(temporary, content, 'utf8');
  try {
    await fsp.rename(temporary, filePath);
  } catch (error) {
    await fsp.rm(temporary, { force: true }).catch(() => undefined);
    throw error;
  }
}

export class BuiltinPluginManager {
  private readonly dshHome: string;
  private readonly profile: string;
  private readonly packaged: boolean;
  private readonly appPath: string;
  private readonly resourcesPath: string;
  private readonly logger: RuntimeLogger;

  public constructor(options: BuiltinPluginManagerOptions) {
    this.dshHome = path.resolve(options.dshHome);
    this.profile = options.profile;
    this.packaged = options.packaged;
    this.appPath = options.appPath;
    this.resourcesPath = options.resourcesPath;
    this.logger = options.logger ?? noopLogger;
    if (!/^[A-Za-z0-9_.-]+$/.test(this.profile)) {
      throw new BuiltinPluginError('INVALID_PROFILE', '内置插件 Profile 名称无效。');
    }
  }

  public getSourceDirectory(): string {
    return this.packaged
      ? path.join(this.resourcesPath, 'built-in-plugins', 'desktop-updater')
      : path.join(this.appPath, 'plugins', 'desktop-updater');
  }

  public getTargetDirectory(): string {
    return packageDirectory(path.join(this.dshHome, 'profiles', 'node_modules'));
  }

  public getPatchPath(): string {
    return path.join(this.dshHome, 'profiles', this.profile, 'cordis.patch.yml');
  }

  /** Install the fixed built-in package and patch exactly once per Profile. */
  public async ensure(): Promise<string> {
    const sourceDirectory = this.getSourceDirectory();
    const targetDirectory = this.getTargetDirectory();
    const sourceManifest = await this.readManifest(sourceDirectory);
    if (sourceManifest.name !== BUILTIN_PLUGIN_NAME) {
      throw new BuiltinPluginError('BUILTIN_SOURCE_INVALID', '内置更新插件包名不匹配。');
    }
    await this.installPackage(sourceDirectory, targetDirectory, sourceManifest.version);
    await this.ensurePatch();
    this.logger.info('Built-in desktop updater ensured.', {
      packageName: BUILTIN_PLUGIN_NAME,
      version: sourceManifest.version,
      profile: this.profile
    });
    return targetDirectory;
  }

  private async readManifest(directory: string): Promise<{ name?: string; version?: string }> {
    const manifestPath = path.join(directory, 'package.json');
    try {
      const value = JSON.parse(await fsp.readFile(manifestPath, 'utf8')) as unknown;
      if (typeof value !== 'object' || value === null) throw new Error('not an object');
      return value as { name?: string; version?: string };
    } catch (error) {
      throw new BuiltinPluginError(
        'BUILTIN_SOURCE_MISSING',
        `内置更新插件资源不完整：${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  private async installPackage(sourceDirectory: string, targetDirectory: string, version?: string): Promise<void> {
    const targetManifestPath = path.join(targetDirectory, 'package.json');
    let targetVersion: string | undefined;
    try {
      const existing = JSON.parse(await fsp.readFile(targetManifestPath, 'utf8')) as { name?: string; version?: string };
      if (existing.name !== BUILTIN_PLUGIN_NAME) {
        throw new BuiltinPluginError('BUILTIN_TARGET_CONFLICT', 'Profile 中已有同名但非内置的插件目录。');
      }
      targetVersion = existing.version;
    } catch (error) {
      if (error instanceof BuiltinPluginError) throw error;
    }
    if (targetVersion === version && fs.existsSync(path.join(targetDirectory, 'client.js'))) {
      return;
    }

    const parent = path.dirname(targetDirectory);
    await fsp.mkdir(parent, { recursive: true });
    const stagedDirectory = path.join(parent, `.desktop-updater-stage-${process.pid}-${Date.now()}`);
    await fsp.rm(stagedDirectory, { recursive: true, force: true });
    await fsp.cp(sourceDirectory, stagedDirectory, { recursive: true, force: true });
    const backupDirectory = path.join(parent, `.desktop-updater-backup-${process.pid}-${Date.now()}`);
    let movedOld = false;
    try {
      if (fs.existsSync(targetDirectory)) {
        const stats = await fsp.lstat(targetDirectory);
        if (stats.isSymbolicLink()) {
          throw new BuiltinPluginError('BUILTIN_TARGET_CONFLICT', '拒绝覆盖 Profile 中的内置插件链接。');
        }
        await fsp.rm(backupDirectory, { recursive: true, force: true });
        await fsp.rename(targetDirectory, backupDirectory);
        movedOld = true;
      }
      await fsp.rename(stagedDirectory, targetDirectory);
      if (movedOld) await fsp.rm(backupDirectory, { recursive: true, force: true });
    } catch (error) {
      await fsp.rm(stagedDirectory, { recursive: true, force: true }).catch(() => undefined);
      if (movedOld && !fs.existsSync(targetDirectory)) {
        await fsp.rename(backupDirectory, targetDirectory).catch(() => undefined);
      }
      throw error;
    }
  }

  private async ensurePatch(): Promise<void> {
    const patchPath = this.getPatchPath();
    await fsp.mkdir(path.dirname(patchPath), { recursive: true });
    let content = '';
    try {
      content = await fsp.readFile(patchPath, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    if (hasBuiltinPatch(content)) return;
    if (!hasYamlArrayRoot(content)) {
      throw new BuiltinPluginError('BUILTIN_PATCH_INVALID', 'Profile 的 cordis.patch.yml 不是合法的数组补丁层。');
    }
    const trimmed = content.trimEnd();
    const lineEnding = content.includes('\r\n') ? '\r\n' : '\n';
    const entry = patchEntry(lineEnding);
    const lines = trimmed.split(/\r?\n/);
    const lastLine = lines[lines.length - 1]?.trim() ?? '';
    // A freshly created DSH profile may contain comments followed by `[]`.
    // Replacing that root value is required: appending a block sequence after
    // `[]` would produce invalid YAML and prevent every patch from loading.
    if (lastLine === '[]') {
      lines.pop();
      const prefix = lines.join(lineEnding).trimEnd();
      return await atomicWrite(patchPath, prefix === '' ? entry : `${prefix}${lineEnding}${entry}`);
    }
    const next = trimmed === '' ? entry : `${trimmed}${lineEnding}${entry}`;
    await atomicWrite(patchPath, next);
  }
}
