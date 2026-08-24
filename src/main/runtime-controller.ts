import {
  execFile,
  spawn,
  type ChildProcessByStdio
} from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { Readable } from 'node:stream';
import type { RuntimeFailure, RuntimeStatus } from '../shared/contracts';
import type { RuntimePaths } from './runtime-paths';

const START_TIMEOUT_MS = 60_000;
const HTTP_POLL_INTERVAL_MS = 250;
const STOP_GRACE_MS = 5_000;
const LOG_MAX_BYTES = 5 * 1024 * 1024;
type HarnessChild = ChildProcessByStdio<null, Readable, Readable>;

export interface HarnessEndpoint {
  url: string;
  origin: string;
  port: number;
}

export interface RuntimeLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
}

export interface RuntimeControllerOptions {
  runtimePaths: RuntimePaths;
  dshHome: string;
  logsDir: string;
  logger?: RuntimeLogger;
  onStatus?: (status: RuntimeStatus) => void;
}

export class RuntimeControllerError extends Error {
  public readonly code: string;

  public constructor(code: string, message: string) {
    super(message);
    this.name = 'RuntimeControllerError';
    this.code = code;
  }
}

const noopLogger: RuntimeLogger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined
};

/** Keep child-process output useful while preventing common secret formats from entering logs. */
export function redactSensitiveText(value: string): string {
  return value
    .replace(
      /(api[-_ ]?key|access[-_ ]?token|refresh[-_ ]?token|authorization|password|secret)\s*[:=]\s*[^\s,;]+/gi,
      '$1=[REDACTED]'
    )
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
    .replace(/\bsk-[A-Za-z0-9_-]{12,}\b/g, 'sk-[REDACTED]');
}

/** Extract a URL from a Harness readiness line without trusting its host. */
export function parseReadyUrl(line: string): URL | undefined {
  const candidates = line.match(
    /https?:\/\/(?:\[[^\]]+\]|[A-Za-z0-9._:-]+)(?::\d+)?(?:[/?#][^\s"'<>]*)?/gi
  );

  if (!candidates) {
    return undefined;
  }

  for (const candidate of candidates) {
    try {
      return new URL(candidate.replace(/[),.;]+$/, ''));
    } catch {
      // Continue to the next candidate if a log line contains malformed text.
    }
  }

  return undefined;
}

export function isLoopbackUrl(value: URL | string): boolean {
  let url: URL;
  try {
    url = typeof value === 'string' ? new URL(value) : value;
  } catch {
    return false;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return false;
  }

  if (url.username || url.password || !url.port) {
    return false;
  }

  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '::1';
}

export function normalizeRuntimeError(error: unknown): RuntimeFailure {
  if (error instanceof RuntimeControllerError) {
    return { code: error.code, message: redactSensitiveText(error.message) };
  }

  const message = error instanceof Error ? error.message : String(error);
  return {
    code: 'RUNTIME_ERROR',
    message: redactSensitiveText(message || 'Harness runtime failed.')
  };
}

class RotatingSessionLog {
  private readonly filePath: string;
  private readonly maxBytes: number;
  private byteCount = 0;
  private writeQueue: Promise<void> = Promise.resolve();

  public constructor(directory: string, pid: number, maxBytes = LOG_MAX_BYTES) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    this.filePath = path.join(directory, `harness-${stamp}-${pid}.log`);
    this.maxBytes = maxBytes;
  }

  public append(stream: 'stdout' | 'stderr', chunk: Buffer | string): void {
    const line = `[${new Date().toISOString()}] [${stream}] ${redactSensitiveText(
      chunk.toString()
    )}`;
    this.writeQueue = this.writeQueue.then(async () => {
      await fsp.mkdir(path.dirname(this.filePath), { recursive: true });
      const bytes = Buffer.byteLength(line, 'utf8');
      if (this.byteCount + bytes > this.maxBytes) {
        const rotated = `${this.filePath}.1`;
        await fsp.rm(rotated, { force: true });
        try {
          await fsp.rename(this.filePath, rotated);
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
            throw error;
          }
        }
        this.byteCount = 0;
      }
      await fsp.appendFile(this.filePath, line, 'utf8');
      this.byteCount += bytes;
    });
  }

  public async close(): Promise<void> {
    await this.writeQueue;
  }
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function waitForHttpReady(url: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastError = 'No response received.';

  while (Date.now() < deadline) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2_000);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (response.status < 500) {
        return;
      }
      lastError = `HTTP ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    } finally {
      clearTimeout(timeout);
    }
    await delay(HTTP_POLL_INTERVAL_MS);
  }

  throw new RuntimeControllerError(
    'HTTP_READY_TIMEOUT',
    `Harness did not become ready at ${url}: ${lastError}`
  );
}

function createEndpoint(url: URL): HarnessEndpoint {
  if (!isLoopbackUrl(url)) {
    throw new RuntimeControllerError(
      'NON_LOOPBACK_ENDPOINT',
      `Harness reported a non-loopback endpoint: ${url.origin}`
    );
  }

  const port = Number(url.port);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new RuntimeControllerError('INVALID_ENDPOINT', 'Harness reported an invalid port.');
  }

  return {
    url: url.toString(),
    origin: url.origin,
    port
  };
}

function stopProcessTree(child: HarnessChild): Promise<void> {
  if (!child.pid) {
    return Promise.resolve();
  }

  if (process.platform !== 'win32') {
    try {
      child.kill('SIGKILL');
    } catch {
      // The process may already have exited.
    }
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    execFile(
      'taskkill',
      ['/PID', String(child.pid), '/T', '/F'],
      { windowsHide: true },
      () => resolve()
    );
  });
}

export class RuntimeController {
  private readonly runtimePaths: RuntimePaths;
  private readonly dshHome: string;
  private readonly logsDir: string;
  private readonly logger: RuntimeLogger;
  private readonly onStatus?: (status: RuntimeStatus) => void;
  private child?: HarnessChild;
  private exitPromise?: Promise<void>;
  private sessionLog?: RotatingSessionLog;
  private endpoint?: HarnessEndpoint;
  private stopping = false;
  private status: RuntimeStatus = { state: 'idle', message: 'Harness 尚未启动。' };

  public constructor(options: RuntimeControllerOptions) {
    this.runtimePaths = options.runtimePaths;
    this.dshHome = options.dshHome;
    this.logsDir = options.logsDir;
    this.logger = options.logger ?? noopLogger;
    this.onStatus = options.onStatus;
  }

  public getStatus(): RuntimeStatus {
    return this.status;
  }

  public getEndpoint(): HarnessEndpoint | undefined {
    return this.endpoint;
  }

  public async start(): Promise<HarnessEndpoint> {
    if (this.child) {
      if (this.endpoint) {
        return this.endpoint;
      }
      throw new RuntimeControllerError('ALREADY_STARTING', 'Harness is already starting.');
    }

    this.stopping = false;
    this.endpoint = undefined;
    this.setStatus({ state: 'starting', message: '正在启动 Harness…' });

    await fsp.mkdir(this.dshHome, { recursive: true });
    await fsp.mkdir(this.logsDir, { recursive: true });

    if (!fs.existsSync(this.runtimePaths.nodePath)) {
      throw new RuntimeControllerError(
        'NODE_RUNTIME_MISSING',
        `Bundled Node runtime was not found: ${this.runtimePaths.nodePath}`
      );
    }
    if (!fs.existsSync(this.runtimePaths.dshEntry)) {
      throw new RuntimeControllerError(
        'HARNESS_RUNTIME_MISSING',
        `DeepSeek Harness entry was not found: ${this.runtimePaths.dshEntry}`
      );
    }

    const child = spawn(
      this.runtimePaths.nodePath,
      [this.runtimePaths.dshEntry, 'web', '--host', '127.0.0.1', '--port', '0', '--no-open'],
      {
        cwd: this.dshHome,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: {
          ...process.env,
          DSH_HOME: this.dshHome,
          DSH_DESKTOP_MODE: '1'
        }
      }
    );
    this.child = child;
    this.sessionLog = new RotatingSessionLog(this.logsDir, child.pid ?? 0);
    this.logger.info('Harness child process started.', {
      pid: child.pid,
      runtimeSource: this.runtimePaths.source
    });

    this.exitPromise = new Promise((resolve) => {
      child.once('close', () => resolve());
    });

    return new Promise<HarnessEndpoint>((resolve, reject) => {
      let settled = false;
      let readyAttempt: Promise<void> | undefined;
      let stdoutBuffer = '';
      let stderrBuffer = '';
      const timeout = setTimeout(() => {
        fail(new RuntimeControllerError('START_TIMEOUT', 'Harness 启动超时（60 秒）。'));
      }, START_TIMEOUT_MS);

      const cleanup = (): void => {
        clearTimeout(timeout);
      };

      const fail = (error: unknown): void => {
        if (settled) {
          return;
        }
        settled = true;
        cleanup();
        const failure = normalizeRuntimeError(error);
        this.logger.error('Harness failed to start.', { code: failure.code, message: failure.message });
        this.setStatus({ state: 'failed', message: failure.message, failure });
        reject(error instanceof Error ? error : new Error(failure.message));
      };

      const accept = (candidate: URL): void => {
        if (settled || readyAttempt) {
          return;
        }
        let candidateEndpoint: HarnessEndpoint;
        try {
          candidateEndpoint = createEndpoint(candidate);
        } catch (error) {
          fail(error);
          return;
        }

        readyAttempt = waitForHttpReady(candidateEndpoint.url, START_TIMEOUT_MS)
          .then(() => {
            if (settled) {
              return;
            }
            settled = true;
            cleanup();
            this.endpoint = candidateEndpoint;
            this.setStatus({
              state: 'ready',
              message: 'Harness 已就绪。',
              endpoint: candidateEndpoint.origin
            });
            resolve(candidateEndpoint);
          })
          .catch(fail);
      };

      const processLine = (stream: 'stdout' | 'stderr', line: string): void => {
        this.sessionLog?.append(stream, `${line}\n`);
        const candidate = parseReadyUrl(line);
        if (candidate) {
          accept(candidate);
        }
      };

      child.stdout.on('data', (chunk: Buffer) => {
        stdoutBuffer += chunk.toString();
        const lines = stdoutBuffer.split(/\r?\n/);
        stdoutBuffer = lines.pop() ?? '';
        for (const line of lines) {
          processLine('stdout', line);
        }
      });
      child.stderr.on('data', (chunk: Buffer) => {
        stderrBuffer += chunk.toString();
        const lines = stderrBuffer.split(/\r?\n/);
        stderrBuffer = lines.pop() ?? '';
        for (const line of lines) {
          processLine('stderr', line);
        }
      });
      child.once('error', (error) => fail(error));
      child.once('close', (code, signal) => {
        if (stdoutBuffer) {
          processLine('stdout', stdoutBuffer);
        }
        if (stderrBuffer) {
          processLine('stderr', stderrBuffer);
        }
        void this.sessionLog?.close();
        this.child = undefined;
        if (!settled && !this.stopping) {
          fail(
            new RuntimeControllerError(
              'PROCESS_EXITED',
              `Harness process exited before readiness (code=${code ?? 'none'}, signal=${signal ?? 'none'}).`
            )
          );
        } else if (settled && !this.stopping && this.status.state === 'ready') {
          const failure: RuntimeFailure = {
            code: 'PROCESS_EXITED',
            message: 'Harness 进程意外退出。'
          };
          this.setStatus({ state: 'failed', message: failure.message, failure });
        }
      });
    });
  }

  public async stop(): Promise<void> {
    const child = this.child;
    if (!child) {
      this.setStatus({ state: 'stopped', message: 'Harness 已停止。' });
      return;
    }

    this.stopping = true;
    this.setStatus({ state: 'stopping', message: '正在关闭 Harness…' });
    try {
      child.kill('SIGTERM');
    } catch {
      // The process may already have exited; the tree fallback below is safe.
    }

    const exited = await Promise.race([
      this.exitPromise ?? Promise.resolve(),
      delay(STOP_GRACE_MS).then(() => false)
    ]);
    if (exited === false && this.child) {
      this.logger.warn('Graceful Harness shutdown timed out; terminating process tree.');
      await stopProcessTree(this.child);
      await Promise.race([this.exitPromise ?? Promise.resolve(), delay(3_000)]);
    }

    await this.sessionLog?.close();
    this.child = undefined;
    this.endpoint = undefined;
    this.setStatus({ state: 'stopped', message: 'Harness 已停止。' });
  }

  private setStatus(status: RuntimeStatus): void {
    this.status = status;
    this.onStatus?.(status);
  }
}

export function getDefaultLogDirectory(dataDir: string): string {
  return path.join(dataDir, 'logs', 'harness');
}

export function getDefaultDshHome(dataDir: string): string {
  return path.join(dataDir, 'dsh-home');
}

export function getHostPlatformLabel(): string {
  return `${os.platform()}-${os.arch()}`;
}
