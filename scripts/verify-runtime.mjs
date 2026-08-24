import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtimeRoot = path.join(projectRoot, '.runtime');
const nodePath = path.join(runtimeRoot, 'node', 'node.exe');
const electronPath = path.join(runtimeRoot, 'electron', 'electron.exe');
const dshEntry = path.join(
  runtimeRoot,
  'harness',
  'node_modules',
  '@deepseek-ai',
  'dsh',
  'lib',
  'bin.js'
);
const dshPackage = path.join(runtimeRoot, 'harness', 'node_modules', '@deepseek-ai', 'dsh', 'package.json');
const expectedNode = 'v24.19.0';
const expectedHarness = '0.1.1-rc.2';

function findReparsePoints(root) {
  const found = [];
  const visit = (current) => {
    const stat = fs.lstatSync(current);
    if (stat.isSymbolicLink()) {
      found.push(current);
      return;
    }
    if (!stat.isDirectory()) {
      return;
    }
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      visit(path.join(current, entry.name));
    }
  };
  visit(root);
  return found;
}

if (!fs.existsSync(nodePath)) {
  throw new Error(`Missing staged Node executable: ${nodePath}`);
}
if (!fs.existsSync(electronPath)) {
  throw new Error(`Missing staged Electron executable: ${electronPath}`);
}
if (!fs.existsSync(dshEntry)) {
  throw new Error(`Missing staged Harness entry: ${dshEntry}`);
}
const nodeEntries = fs.readdirSync(path.dirname(nodePath)).sort();
const expectedNodeEntries = ['node.exe', 'runtime-metadata.json'];
if (JSON.stringify(nodeEntries) !== JSON.stringify(expectedNodeEntries)) {
  throw new Error(
    `Node runtime contains unexpected files: ${nodeEntries.join(', ')}; expected only ${expectedNodeEntries.join(', ')}`
  );
}
const reparsePoints = findReparsePoints(path.join(runtimeRoot, 'harness'));
if (reparsePoints.length > 0) {
  throw new Error(
    `Harness runtime is not self-contained; found ${reparsePoints.length} reparse point(s):\n${reparsePoints.join('\n')}`
  );
}

const nodeOutput = execFileSync(nodePath, ['--version'], {
  windowsHide: true,
  encoding: 'utf8'
}).trim();
const dshMetadata = JSON.parse(fs.readFileSync(dshPackage, 'utf8'));
if (nodeOutput !== expectedNode) {
  throw new Error(`Unexpected staged Node version: ${nodeOutput}; expected ${expectedNode}`);
}
if (dshMetadata.version !== expectedHarness) {
  throw new Error(`Unexpected staged Harness version: ${dshMetadata.version}; expected ${expectedHarness}`);
}

console.log(`Node version: ${nodeOutput}`);
console.log(`Harness version: ${dshMetadata.version}`);
console.log(`Node executable: ${nodePath}`);
console.log(`Electron executable: ${electronPath}`);
console.log(`Harness entry: ${dshEntry}`);
console.log('Node runtime is minimal: node.exe + runtime-metadata.json.');
console.log('Harness runtime is self-contained: 0 reparse points.');
console.log('Runtime verification passed.');
