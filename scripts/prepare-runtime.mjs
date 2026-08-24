import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtimeRoot = path.join(projectRoot, '.runtime');
const nodeVersion = 'v24.19.0';
const nodeArchiveName = `node-${nodeVersion}-win-x64.zip`;
const nodeBaseUrl = `https://nodejs.org/dist/${nodeVersion}`;
const electronVersion = '43.4.1';
const electronArchiveName = `electron-v${electronVersion}-win32-x64.zip`;
const electronBaseUrl = `https://github.com/electron/electron/releases/download/v${electronVersion}`;
const dshVersion = '0.1.1-rc.2';
const nodeStage = path.join(runtimeRoot, 'node');
const electronStage = path.join(runtimeRoot, 'electron');
const harnessStage = path.join(runtimeRoot, 'harness');
const nodeExecutable = path.join(nodeStage, 'node.exe');
const electronExecutable = path.join(electronStage, 'electron.exe');
const dshEntry = path.join(
  harnessStage,
  'node_modules',
  '@deepseek-ai',
  'dsh',
  'lib',
  'bin.js'
);

function powershellLiteral(value) {
  return `'${value.replaceAll("'", "''")}'`;
}

async function downloadFile(url, destination) {
  if (process.platform === 'win32') {
    const command = [
      "$ProgressPreference = 'SilentlyContinue'",
      `Invoke-WebRequest -UseBasicParsing -Uri ${powershellLiteral(url)} -OutFile ${powershellLiteral(destination)}`
    ].join('; ');
    execFileSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', command],
      { stdio: 'inherit', windowsHide: true }
    );
    return;
  }

  const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok) {
    throw new Error(`Download failed (${response.status}): ${url}`);
  }
  await fsp.writeFile(destination, Buffer.from(await response.arrayBuffer()));
}

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

async function stageNode() {
  if (fs.existsSync(nodeExecutable)) {
    const allowed = new Set(['node.exe', 'runtime-metadata.json']);
    for (const entry of await fsp.readdir(nodeStage)) {
      if (!allowed.has(entry)) {
        await fsp.rm(path.join(nodeStage, entry), { recursive: true, force: true });
      }
    }
    console.log(`Minimal Node runtime already staged: ${nodeExecutable}`);
    return;
  }

  const tempRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'harnessdesk-node-'));
  const archivePath = path.join(tempRoot, nodeArchiveName);
  const extractRoot = path.join(tempRoot, 'extract');
  try {
    console.log(`Downloading ${nodeBaseUrl}/${nodeArchiveName}`);
    const checksumsPath = path.join(tempRoot, 'SHASUMS256.txt');
    await downloadFile(`${nodeBaseUrl}/${nodeArchiveName}`, archivePath);
    await downloadFile(`${nodeBaseUrl}/SHASUMS256.txt`, checksumsPath);
    const archive = await fsp.readFile(archivePath);
    const checksums = await fsp.readFile(checksumsPath, 'utf8');
    const checksumLine = checksums
      .split(/\r?\n/)
      .find((line) => line.includes(nodeArchiveName));
    const expected = checksumLine?.trim().split(/\s+/)[0]?.toLowerCase();
    if (!expected) {
      throw new Error(`No official checksum was found for ${nodeArchiveName}.`);
    }
    const actual = sha256(archive);
    if (actual !== expected) {
      throw new Error(`Checksum mismatch for ${nodeArchiveName}: ${actual} !== ${expected}`);
    }
    await fsp.mkdir(extractRoot, { recursive: true });
    const tar = process.platform === 'win32' ? 'tar.exe' : 'tar';
    execFileSync(tar, ['-xf', archivePath, '-C', extractRoot], {
      stdio: 'inherit',
      windowsHide: true
    });
    const extracted = path.join(extractRoot, `node-${nodeVersion}-win-x64`);
    if (!fs.existsSync(path.join(extracted, 'node.exe'))) {
      throw new Error(`The Node archive did not contain node.exe: ${extracted}`);
    }
    await fsp.rm(nodeStage, { recursive: true, force: true });
    await fsp.mkdir(nodeStage, { recursive: true });
    await fsp.copyFile(path.join(extracted, 'node.exe'), nodeExecutable);
    await fsp.writeFile(
      path.join(nodeStage, 'runtime-metadata.json'),
      `${JSON.stringify({ version: nodeVersion, archive: nodeArchiveName, sha256: expected }, null, 2)}\n`,
      'utf8'
    );
    console.log(`Staged minimal Node ${nodeVersion} at ${nodeStage}`);
  } finally {
    await fsp.rm(tempRoot, { recursive: true, force: true });
  }
}

async function stageElectron() {
  if (fs.existsSync(electronExecutable)) {
    console.log(`Electron runtime already staged: ${electronExecutable}`);
    return;
  }

  const tempRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'harnessdesk-electron-'));
  const archivePath = path.join(tempRoot, electronArchiveName);
  const extractRoot = path.join(tempRoot, 'extract');
  try {
    console.log(`Downloading ${electronBaseUrl}/${electronArchiveName}`);
    await downloadFile(`${electronBaseUrl}/${electronArchiveName}`, archivePath);
    await fsp.mkdir(extractRoot, { recursive: true });
    const tar = process.platform === 'win32' ? 'tar.exe' : 'tar';
    execFileSync(tar, ['-xf', archivePath, '-C', extractRoot], {
      stdio: 'inherit',
      windowsHide: true
    });
    if (!fs.existsSync(path.join(extractRoot, 'electron.exe'))) {
      throw new Error(`The Electron archive did not contain electron.exe: ${archivePath}`);
    }
    await fsp.rm(electronStage, { recursive: true, force: true });
    await fsp.cp(extractRoot, electronStage, { recursive: true });
    console.log(`Staged Electron ${electronVersion} at ${electronStage}`);
  } finally {
    await fsp.rm(tempRoot, { recursive: true, force: true });
  }
}

function npmCommand() {
  return process.platform === 'win32' ? 'npm.cmd' : 'npm';
}

function runNpm(args) {
  if (process.platform === 'win32') {
    const quoteCmdArg = (arg) => {
      const value = String(arg);
      if (/^[A-Za-z0-9_@.+:/=\\-]+$/.test(value)) {
        return value;
      }
      return `"${value.replaceAll('"', '\\"')}"`;
    };
    const command = [npmCommand(), ...args.map(quoteCmdArg)].join(' ');
    execFileSync(process.env.ComSpec ?? 'cmd.exe', ['/d', '/s', '/c', command], {
      stdio: 'inherit',
      windowsHide: true
    });
    return;
  }
  execFileSync(npmCommand(), args, { stdio: 'inherit' });
}

async function stageHarness() {
  await fsp.rm(harnessStage, { recursive: true, force: true });
  await fsp.mkdir(harnessStage, { recursive: true });
  await fsp.writeFile(
    path.join(harnessStage, 'package.json'),
    `${JSON.stringify({ name: 'harnessdesk-runtime', private: true }, null, 2)}\n`,
    'utf8'
  );
  console.log(`Installing @deepseek-ai/dsh@${dshVersion} into ${harnessStage}`);
  runNpm([
    'install',
    '--prefix',
    harnessStage,
    '--omit=dev',
    '--no-package-lock',
    '--legacy-peer-deps',
    `@deepseek-ai/dsh@${dshVersion}`
  ]);
  console.log('Installing Harness runtime peer dependencies into the physical staging tree');
  runNpm(['install', '--prefix', harnessStage, '--omit=dev', '--no-package-lock']);
  if (!fs.existsSync(dshEntry)) {
    throw new Error(`The staged Harness package did not contain the expected entry: ${dshEntry}`);
  }
  console.log(`Staged DeepSeek Harness ${dshVersion} at ${dshEntry}`);
}

async function main() {
  await fsp.mkdir(runtimeRoot, { recursive: true });
  await stageNode();
  await stageElectron();
  await stageHarness();
  await fsp.writeFile(
    path.join(runtimeRoot, 'runtime-manifest.json'),
    `${JSON.stringify({
      nodeVersion,
      nodeArchiveName,
      electronVersion,
      electronArchiveName,
      dshVersion,
      platform: 'win32',
      architecture: 'x64'
    }, null, 2)}\n`,
    'utf8'
  );
  console.log('Runtime preparation completed.');
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
