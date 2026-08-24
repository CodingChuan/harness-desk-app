import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cacheRoot = path.join(projectRoot, '.cache');
const outputDirectory = path.join(cacheRoot, 'profile-seed');
const stagingDirectory = path.join(cacheRoot, `.profile-seed-stage-${process.pid}-${Date.now()}`);
const profileName = 'web';
const articleToolsPackage = 'dsh-repolish-article';
const defaultSource = path.join(
  process.env.APPDATA ?? path.join(os.homedir(), 'AppData', 'Roaming'),
  'HarnessDeskApp-Dev',
  'dsh-home',
  'profiles',
  profileName
);
const sourceDirectory = path.resolve(process.env.HARNESSDESK_PROFILE_SOURCE?.trim() || defaultSource);
const excludedProfileEntries = [
  'sessions',
  'storages',
  '.credentials.yaml',
  '.anonymous-user-id',
  'personal-model-settings',
  'pet-state',
  'agent-preset'
];

function packagePath(root, packageName) {
  const parts = packageName.split('/');
  if (parts.some((part) => !part || part === '.' || part === '..' || part.includes('\\'))) {
    throw new Error(`Invalid package name: ${packageName}`);
  }
  return path.join(root, ...parts);
}

async function requiredPath(filePath, label) {
  try {
    await fsp.lstat(filePath);
  } catch (error) {
    throw new Error(`${label} is missing: ${filePath}`, { cause: error });
  }
}

async function copyMaterialized(source, destination, options = {}) {
  await fsp.cp(source, destination, {
    recursive: true,
    force: false,
    dereference: true,
    filter: options.filter
  });
}

async function findReparsePoints(root) {
  const found = [];
  const visit = async (current) => {
    const stats = await fsp.lstat(current);
    if (stats.isSymbolicLink()) {
      found.push(current);
      return;
    }
    if (!stats.isDirectory()) {
      return;
    }
    for (const entry of await fsp.readdir(current)) {
      await visit(path.join(current, entry));
    }
  };
  await visit(root);
  return found;
}

async function snapshotTree(root) {
  const entries = [];
  const visit = async (current) => {
    const stats = await fsp.lstat(current);
    const relative = path.relative(root, current).replaceAll(path.sep, '/');
    if (stats.isSymbolicLink()) {
      entries.push(`${relative}|reparse|${await fsp.realpath(current)}`);
      return;
    }
    if (stats.isDirectory()) {
      entries.push(`${relative}|directory`);
      for (const entry of await fsp.readdir(current)) {
        await visit(path.join(current, entry));
      }
      return;
    }
    entries.push(`${relative}|file|${stats.size}|${stats.mtimeMs}`);
  };
  await visit(root);
  entries.sort();
  const serialized = entries.join('\n');
  return {
    entries: entries.length,
    sha256: crypto.createHash('sha256').update(serialized).digest('hex'),
    serialized
  };
}

async function readJson(filePath, label) {
  await requiredPath(filePath, label);
  try {
    return JSON.parse(await fsp.readFile(filePath, 'utf8'));
  } catch (error) {
    throw new Error(`${label} is not valid JSON: ${filePath}`, { cause: error });
  }
}

async function readPackageVersion(nodeModules, packageName) {
  const manifestPath = path.join(packagePath(nodeModules, packageName), 'package.json');
  try {
    const manifest = await readJson(manifestPath, `${packageName} package manifest`);
    return typeof manifest.version === 'string' ? manifest.version : 'unknown';
  } catch {
    return 'unknown';
  }
}

async function copyProfile(stageRoot, profileManifest) {
  const destinationProfile = path.join(stageRoot, 'profiles', profileName);
  const sourceNodeModules = path.join(sourceDirectory, 'node_modules');
  await requiredPath(path.join(sourceDirectory, 'package.json'), 'Profile package.json');
  await requiredPath(path.join(sourceDirectory, 'cordis.patch.yml'), 'Profile cordis.patch.yml');
  await requiredPath(sourceNodeModules, 'Profile node_modules');

  await fsp.mkdir(destinationProfile, { recursive: true });
  await copyMaterialized(
    path.join(sourceDirectory, 'package.json'),
    path.join(destinationProfile, 'package.json')
  );
  await copyMaterialized(
    path.join(sourceDirectory, 'cordis.patch.yml'),
    path.join(destinationProfile, 'cordis.patch.yml')
  );
  await copyMaterialized(sourceNodeModules, path.join(destinationProfile, 'node_modules'));

  const optionalLayout = path.join(sourceDirectory, 'skin-center-active.json');
  if (fs.existsSync(optionalLayout)) {
    await copyMaterialized(optionalLayout, path.join(destinationProfile, 'skin-center-active.json'));
    profileManifest.layout = ['skin-center-active.json'];
  } else {
    profileManifest.layout = [];
  }
}

async function copyLocalPlugin(stageRoot) {
  const sourceSharedNodeModules = path.join(path.dirname(sourceDirectory), 'node_modules');
  const sourceJunction = packagePath(sourceSharedNodeModules, articleToolsPackage);
  await requiredPath(sourceJunction, `${articleToolsPackage} shared profile entry`);
  const resolvedSource = await fsp.realpath(sourceJunction);
  const destination = packagePath(path.join(stageRoot, 'profiles', 'node_modules'), articleToolsPackage);
  await fsp.mkdir(path.dirname(destination), { recursive: true });
  await copyMaterialized(resolvedSource, destination, {
    filter: (entry) => {
      const relative = path.relative(resolvedSource, entry);
      if (!relative) return true;
      const first = relative.split(path.sep)[0];
      return !new Set(['node_modules', '.git', '.git.embedded-backup', '.cache', '.runtime']).has(first);
    }
  });
  return {
    name: articleToolsPackage,
    version: await readPackageVersion(path.dirname(destination), articleToolsPackage),
    source: 'plugins/article-tools',
    materializedFrom: 'development-profile-junction'
  };
}

async function assertExcluded(stageRoot) {
  for (const entry of excludedProfileEntries) {
    const candidate = path.join(stageRoot, 'profiles', profileName, entry);
    if (fs.existsSync(candidate)) {
      throw new Error(`Excluded user data was copied into the profile seed: ${entry}`);
    }
  }
}

async function main() {
  const sourceManifest = await readJson(path.join(sourceDirectory, 'package.json'), 'Profile package manifest');
  const sourceNodeModules = path.join(sourceDirectory, 'node_modules');
  const sourceSnapshotBefore = await snapshotTree(sourceDirectory);
  const dependencies = sourceManifest.dependencies && typeof sourceManifest.dependencies === 'object'
    ? sourceManifest.dependencies
    : {};
  const bundles = sourceManifest.dsh?.profile?.bundles;
  if (!Array.isArray(bundles) || bundles.length === 0) {
    throw new Error('Profile package manifest has no dsh.profile.bundles list.');
  }

  await fsp.mkdir(cacheRoot, { recursive: true });
  await fsp.rm(stagingDirectory, { recursive: true, force: true });
  await fsp.mkdir(stagingDirectory, { recursive: true });

  const profileManifest = {
    schemaVersion: 1,
    profile: profileName,
    generatedAt: new Date().toISOString(),
    source: 'development-profile:web',
    sourceOverride: Boolean(process.env.HARNESSDESK_PROFILE_SOURCE?.trim()),
    sourceSnapshot: {
      entries: sourceSnapshotBefore.entries,
      sha256: sourceSnapshotBefore.sha256
    },
    files: ['package.json', 'cordis.patch.yml', 'node_modules'],
    layout: [],
    excluded: excludedProfileEntries,
    runtimeLinks: {
      source: 'runtimeRoot/harness/node_modules',
      strategy: 'junction-on-windows-or-directory-symlink'
    },
    dependencies: Object.fromEntries(
      await Promise.all(
        Object.entries(dependencies).map(async ([name, requested]) => [
          name,
          {
            requested,
            resolved: await readPackageVersion(sourceNodeModules, name)
          }
        ])
      )
    ),
    bundles,
    localPackages: []
  };

  await copyProfile(stagingDirectory, profileManifest);
  const localPlugin = await copyLocalPlugin(stagingDirectory);
  const sourceSnapshotAfter = await snapshotTree(sourceDirectory);
  if (sourceSnapshotBefore.sha256 !== sourceSnapshotAfter.sha256) {
    throw new Error(
      `Source profile changed during seed generation (before=${sourceSnapshotBefore.entries}/${sourceSnapshotBefore.sha256}, after=${sourceSnapshotAfter.entries}/${sourceSnapshotAfter.sha256}).`
    );
  }
  profileManifest.localPackages = [localPlugin.name];
  profileManifest.plugins = [
    ...Object.keys(dependencies).map((name) => ({
      name,
      version: profileManifest.dependencies[name].resolved
    })),
    localPlugin
  ];
  const builtinManifestPath = path.join(projectRoot, 'plugins', 'desktop-updater', 'package.json');
  if (fs.existsSync(builtinManifestPath)) {
    const builtinManifest = await readJson(builtinManifestPath, 'Built-in updater manifest');
    profileManifest.plugins.push({
      name: builtinManifest.name,
      version: builtinManifest.version,
      source: 'plugins/desktop-updater',
      managedBy: 'HarnessDeskApp'
    });
  }

  await assertExcluded(stagingDirectory);
  const reparsePoints = await findReparsePoints(stagingDirectory);
  if (reparsePoints.length > 0) {
    throw new Error(
      `Profile seed still contains ${reparsePoints.length} reparse point(s):\n${reparsePoints.slice(0, 10).join('\n')}`
    );
  }
  await fsp.writeFile(
    path.join(stagingDirectory, 'manifest.json'),
    `${JSON.stringify(profileManifest, null, 2)}\n`,
    'utf8'
  );

  await fsp.rm(outputDirectory, { recursive: true, force: true });
  await fsp.rename(stagingDirectory, outputDirectory);
  console.log(`Profile seed prepared from ${profileManifest.source}.`);
  console.log(`Profile seed output: ${outputDirectory}`);
  console.log(`Profile seed bundles: ${bundles.length}`);
  console.log(`Profile seed local packages: ${profileManifest.localPackages.join(', ')}`);
}

main()
  .catch(async (error) => {
    await fsp.rm(stagingDirectory, { recursive: true, force: true }).catch(() => undefined);
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
