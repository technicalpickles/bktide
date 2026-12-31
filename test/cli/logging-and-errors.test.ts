import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';

const repoRoot = path.resolve(import.meta.dirname, '../..');
const viteNode = path.join(
  path.dirname(createRequire(import.meta.url).resolve('vite-node/package.json')),
  'vite-node.mjs'
);

// These run the real CLI in its own process, because what they check (process-wide
// error handlers, pino's worker threads) doesn't exist inside a test worker.
// vite-node runs src/ directly, so no build is needed first.
describe('CLI process', () => {
  let home: string;

  beforeEach(() => {
    home = mkdtempSync(path.join(tmpdir(), 'bktide-cli-test-'));
  });

  afterEach(() => {
    rmSync(home, { recursive: true, force: true });
  });

  function bktide(...args: string[]) {
    // No inherited env, so no real token. bktide skips the keychain when it
    // thinks Alfred runs it.
    const result = spawnSync(process.execPath, [viteNode, 'src/index.ts', ...args], {
      cwd: repoRoot,
      encoding: 'utf-8',
      env: {
        PATH: process.env.PATH,
        HOME: home,
        XDG_STATE_HOME: path.join(home, 'state'),
        alfred_version: 'test',
        NO_COLOR: '1',
      },
    });
    const log = readFileSync(path.join(home, 'state/bktide/logs/cli.log'), 'utf-8')
      .split('\n')
      .filter(Boolean)
      .map(line => JSON.parse(line) as { level: number; msg: string });
    return { ...result, log };
  }

  it('prints an uncaught error once', () => {
    const { status, stdout, stderr } = bktide('boom');

    expect(status).toBe(1);
    expect(stdout).toBe('');
    expect(stderr.match(/Boom! This is a test error/g)).toHaveLength(1);
  });

  it('prints one report with a stack for an uncaught error under --debug', () => {
    const { stderr } = bktide('boom', '--debug');

    expect(stderr.match(/ERROR {3}Error/g)).toHaveLength(1);
    expect(stderr).toContain('STACK');
  });

  it.each([[['--debug']], [['--log-level=debug']], [['--log-level', 'debug']]])(
    'writes debug messages to cli.log with %j',
    flag => {
      const { status, stderr, log } = bktide('prime', ...flag);

      expect(status).toBe(0);
      expect(log.map(entry => entry.msg)).toContain('Buildkite CLI started');
      expect(stderr).toContain('Buildkite CLI started');
    }
  );

  it('writes errors to cli.log at the default level, without debug messages', () => {
    const { status, stderr, log } = bktide('totallyfake');

    expect(status).toBe(1);
    expect(log.map(entry => entry.msg)).toContain('Unknown command: totallyfake');
    expect(log.every(entry => entry.level >= 30)).toBe(true);
    expect(stderr.match(/Unknown command: totallyfake/g)).toHaveLength(1);
  });

  it('keeps command output out of cli.log', () => {
    const { status, stdout, log } = bktide('token', '--check');

    expect(status).toBe(0);
    expect(stdout.match(/No token configured/g)).toHaveLength(1);
    expect(log).toEqual([]);
  });
});
