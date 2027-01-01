import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { getErrorFormatter } from '../../src/formatters/errors/index.js';

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf-8'));

describe('plain error hints', () => {
  it("links to this repo's issue tracker", () => {
    const output = getErrorFormatter('plain').formatError(new Error('Something odd'));

    expect(output).toContain(`Report issues: ${pkg.bugs.url}`);
  });
});
