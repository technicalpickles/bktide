---
name: run-bktide
description: Build, run, and smoke-test bktide (Buildkite CLI). Use when asked to run bktide, build it, verify it works, or check that a change to the CLI didn't break anything. Covers the token-free command surface (--help, prime, completions, error paths); authenticated commands need a real Buildkite API token, see Auth section.
---

bktide is a TypeScript CLI (Commander.js) for Buildkite CI/CD. It compiles
to `dist/index.js` and is invoked as `bin/bktide <command>`. All paths below
are relative to the repo root.

## Setup + Build

Needs Node.js >= 20; `mise.toml` pins the version CI uses.

```bash
npm install
npm run build   # tsc -> dist/index.js
```

## Run (agent path)

```bash
.claude/skills/run-bktide/smoke.sh
```

This installs, builds, then runs the **token-free** command surface and
checks each exit code: help for several commands, `--version`, `prime`,
`completions`, `token --check`, an unknown command, the `boom` test-error
command, and an authenticated command without a token (expected to fail with
setup guidance). It prints `OK`/`FAIL` per check and ends with
`SMOKE TEST: PASSED` or `FAILED`.

It hides any token you have in the environment or the keychain, so it makes
no Buildkite API calls. Running `bin/bktide` yourself does use that token.

## Run (human path)

```bash
bin/bktide <command> [args]       # runs the built dist/index.js
npm run dev -- <command> [args]   # rebuilds, then runs
```

## Auth (for authenticated commands)

Every command except `prime`, `completions`, `token` and `boom` needs a
Buildkite API token. Resolution order: `--token <t>` flag →
`BUILDKITE_API_TOKEN`/`BK_TOKEN` env var → system keychain (set by the user
with `bktide token --store`, which refuses to run from an agent session).
Scopes are listed in `src/services/RequiredScopes.ts`.

There's no mock mode outside the vitest suite. With a real token, start with
read-only commands: `bin/bktide viewer`, `bin/bktide orgs`.

`build create`, `build rebuild`, `build retry-failed` and `job retry` start
real CI work. Only run them on a build the user named. `build retry-failed`
takes `--dry-run` to list the jobs first.

## Test

```bash
npm test
```

Vitest unit tests with mocked APIs. They don't exercise the built
`dist/index.js` binary; `smoke.sh` does.

## Gotchas

- **`prime` ignores `--format`** and always prints the same static text.
- **`boom` prints its error message twice.** That's a bug in the error
  handling, not a terminal artifact.
- **`~/.local/state/bktide/logs/cli.log` stays empty**, even with `--debug`.
  Read the `--debug` output on stderr instead.
