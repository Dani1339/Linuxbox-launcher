import {
  spawn,
  type ChildProcessByStdio
} from 'node:child_process';
import { constants } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { Readable } from 'node:stream';

const PROGRESS_PREFIX = 'NEXUS_PROGRESS ';

export interface XodusProgress {
  schema: number;
  sequence: number;
  event: string;
  phase: string;
  completedBytes: number;
  totalBytes: number | null;
  bytesPerSecond: number;
  paused: boolean;
  canPause: boolean;
}

export interface XodusStreamingResult {
  code: number | null;
  signal: NodeJS.Signals | null;
  stderr: string;
}

export interface XodusStreamingHandle {
  child: ChildProcessByStdio<null, Readable, Readable>;
  completion: Promise<XodusStreamingResult>;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function parseProgress(line: string): XodusProgress | null {
  const payload = asRecord(JSON.parse(line.slice(PROGRESS_PREFIX.length)));
  if (!payload || typeof payload.phase !== 'string') {
    return null;
  }
  return {
    schema: asNumber(payload.schema),
    sequence: asNumber(payload.sequence),
    event: typeof payload.event === 'string' ? payload.event : 'progress',
    phase: payload.phase,
    completedBytes: asNumber(payload.completedBytes),
    totalBytes:
      typeof payload.totalBytes === 'number' &&
      Number.isFinite(payload.totalBytes) &&
      payload.totalBytes > 0
        ? payload.totalBytes
        : null,
    bytesPerSecond: asNumber(payload.bytesPerSecond),
    paused: payload.paused === true,
    canPause: payload.canPause === true
  };
}

/** Remove diagnostics that could contain credentials before exposing an error. */
export function sanitizeXodusStderr(value: string): string {
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter(
      (line) =>
        line.length > 0 &&
        !/eyJ[a-zA-Z0-9._-]+|authorization|refresh.?token|cookie/i.test(line)
    )
    .slice(-6)
    .join('\n')
    .slice(0, 2000);
}

export async function findXodusCli(): Promise<string | null> {
  const override = process.env.LINUXBOX_XODUS_CLI?.trim();
  if (override) {
    try {
      await fs.access(override, constants.X_OK);
      return override;
    } catch {
      // Fall through to the installed backend discovery.
    }
  }

  const candidates: { path: string; mtime: number }[] = [];
  const releases = path.join(
    os.homedir(),
    '.config',
    'xodus-nexus',
    'xodus-backends',
    'releases'
  );
  const entries = await fs.readdir(releases, { withFileTypes: true }).catch(
    () => []
  );
  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }
    const candidate = path.join(releases, entry.name, 'xodus-cli');
    try {
      const stat = await fs.stat(candidate);
      if (stat.isFile()) {
        await fs.access(candidate, constants.X_OK);
        candidates.push({ path: candidate, mtime: stat.mtimeMs });
      }
    } catch {
      // Ignore incomplete or older backend directories.
    }
  }

  for (const candidate of [
    path.join(os.homedir(), '.local', 'bin', 'xodus-cli'),
    '/usr/local/bin/xodus-cli',
    '/usr/bin/xodus-cli'
  ]) {
    try {
      const stat = await fs.stat(candidate);
      if (stat.isFile()) {
        await fs.access(candidate, constants.X_OK);
        candidates.push({ path: candidate, mtime: stat.mtimeMs });
      }
    } catch {
      // Optional locations.
    }
  }

  candidates.sort((a, b) => b.mtime - a.mtime);
  return candidates[0]?.path ?? null;
}

/**
 * Temporary adapter around the installed Xodus backend. It is intentionally
 * isolated here: it owns the external process, nothing else in Linuxbox reads
 * the Xodus profile or its credentials.
 */
export function startXodusStreaming(options: {
  cliPath: string;
  /** Product or content ID used as the streaming source. Linuxbox resolves the
   * exact package choice before calling the backend. */
  contentId: string;
  destination: string;
  market?: string;
  onProgress?: (progress: XodusProgress) => void;
}): XodusStreamingHandle {
  const args = ['streaming', options.contentId, options.destination];
  if (options.market) {
    args.push('--market', options.market);
  }
  args.push('--progress-json');
  const child = spawn(options.cliPath, args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env }
  });

  let stdoutBuffer = '';
  let stderr = '';
  const completion = new Promise<XodusStreamingResult>((resolve) => {
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      stdoutBuffer += chunk;
      let newline = stdoutBuffer.indexOf('\n');
      while (newline >= 0) {
        const line = stdoutBuffer.slice(0, newline).trim();
        stdoutBuffer = stdoutBuffer.slice(newline + 1);
        if (line.startsWith(PROGRESS_PREFIX)) {
          try {
            const progress = parseProgress(line);
            if (progress) {
              options.onProgress?.(progress);
            }
          } catch {
            // Ignore malformed progress lines; the next one will arrive.
          }
        }
        newline = stdoutBuffer.indexOf('\n');
      }
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk;
      if (stderr.length > 16_000) {
        stderr = stderr.slice(-16_000);
      }
    });
    child.on('error', (error) => {
      stderr += `\n${error.message}`;
    });
    child.on('close', (code, signal) => {
      resolve({
        code,
        signal,
        stderr: sanitizeXodusStderr(stderr)
      });
    });
  });

  return { child, completion };
}

export function stopXodusStreaming(handle: XodusStreamingHandle): void {
  const { child } = handle;
  if (child.exitCode !== null || child.signalCode !== null) {
    return;
  }
  try {
    child.kill('SIGTERM');
  } catch {
    // Already gone.
  }
  const timer = setTimeout(() => {
    try {
      child.kill('SIGKILL');
    } catch {
      // Already gone.
    }
  }, 5000);
  timer.unref();
}
