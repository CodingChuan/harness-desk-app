import path from 'node:path';

export interface RuntimePaths {
  runtimeRoot: string;
  nodePath: string;
  dshEntry: string;
  source: 'bundled' | 'override';
}

export interface RuntimePathOptions {
  packaged: boolean;
  appPath: string;
  resourcesPath: string;
  env?: NodeJS.ProcessEnv;
}

const DSH_ENTRY_RELATIVE = path.join(
  'harness',
  'node_modules',
  '@deepseek-ai',
  'dsh',
  'lib',
  'bin.js'
);

/**
 * Resolve the only two executables that the desktop process is allowed to
 * launch. Overrides are intentionally explicit so development can use a
 * locally staged runtime without changing packaged behavior.
 */
export function resolveRuntimePaths(options: RuntimePathOptions): RuntimePaths {
  const env = options.env ?? process.env;
  const overrideNode = env.DSH_DESKTOP_NODE?.trim();
  const overrideEntry = env.DSH_DESKTOP_DSH_ENTRY?.trim();

  if (overrideNode || overrideEntry) {
    if (!overrideNode || !overrideEntry) {
      throw new Error(
        'DSH_DESKTOP_NODE and DSH_DESKTOP_DSH_ENTRY must be set together.'
      );
    }

    return {
      runtimeRoot: path.dirname(path.dirname(overrideEntry)),
      nodePath: path.resolve(overrideNode),
      dshEntry: path.resolve(overrideEntry),
      source: 'override'
    };
  }

  const runtimeRoot = options.packaged
    ? path.join(options.resourcesPath, 'runtime')
    : path.join(options.appPath, '.runtime');

  return {
    runtimeRoot,
    nodePath: path.join(runtimeRoot, 'node', process.platform === 'win32' ? 'node.exe' : 'node'),
    dshEntry: path.join(runtimeRoot, DSH_ENTRY_RELATIVE),
    source: 'bundled'
  };
}

export function getDshEntryRelativePath(): string {
  return DSH_ENTRY_RELATIVE;
}
