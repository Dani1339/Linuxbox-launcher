import { describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import net, { type Server } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { startXodusBridge } from './xodus-runtime';

async function listen(socketPath: string): Promise<Server> {
  const server = net.createServer((socket) => {
    socket.on('data', (chunk) => socket.write(chunk));
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(socketPath, () => {
      server.removeListener('error', reject);
      resolve();
    });
  });
  return server;
}

describe('Xodus TCP bridge', () => {
  it('authenticates a client and pipes data to the Unix service socket', async () => {
    const directory = await fs.mkdtemp(
      path.join(os.tmpdir(), 'linuxbox-bridge-')
    );
    const socketPath = path.join(directory, 'xodus.sock');
    const upstream = await listen(socketPath);
    const bridge = await startXodusBridge(socketPath);
    try {
      const response = await new Promise<string>((resolve, reject) => {
        const client = net.createConnection({
          host: '127.0.0.1',
          port: bridge.port
        });
        const timer = setTimeout(
          () => reject(new Error('bridge timeout')),
          2000
        );
        let received = '';
        client.once('error', reject);
        client.once('connect', () => {
          client.write(bridge.key);
          client.write('ping');
        });
        client.on('data', (chunk) => {
          received += chunk.toString('utf8');
          if (received.includes('ping')) {
            clearTimeout(timer);
            client.end();
            resolve(received);
          }
        });
      });
      expect(response).toContain('ping');
    } finally {
      await bridge.stop();
      await new Promise<void>((resolve) => upstream.close(() => resolve()));
      await fs.rm(directory, { recursive: true, force: true });
    }
  });

  it('closes a client that sends an invalid key', async () => {
    const directory = await fs.mkdtemp(
      path.join(os.tmpdir(), 'linuxbox-bridge-')
    );
    const socketPath = path.join(directory, 'xodus.sock');
    const upstream = await listen(socketPath);
    const bridge = await startXodusBridge(socketPath);
    try {
      await new Promise<void>((resolve, reject) => {
        const client = net.createConnection({
          host: '127.0.0.1',
          port: bridge.port
        });
        const timer = setTimeout(
          () => reject(new Error('bridge did not reject the key')),
          2000
        );
        client.once('error', () => undefined);
        client.once('connect', () => {
          client.write('0'.repeat(64));
        });
        client.once('close', () => {
          clearTimeout(timer);
          resolve();
        });
      });
    } finally {
      await bridge.stop();
      await new Promise<void>((resolve) => upstream.close(() => resolve()));
      await fs.rm(directory, { recursive: true, force: true });
    }
  });
});
