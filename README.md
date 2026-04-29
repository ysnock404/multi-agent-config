# ccm

`ccm` is a local-first desktop manager for Claude Code and Codex configuration.

It keeps the original Claude Code Manager flow, then adds Codex support for the
files and logs under `~/.codex` and project-level `.codex` folders.

## Features

- Claude Code: agents, commands, skills, rules, hooks, MCP servers, plugins,
  marketplaces, `CLAUDE.md`, memories, and conversations.
- Codex: raw `config.toml`, MCP servers, skills, rules, plugins, sessions, and
  local usage analytics.
- User and project scopes where the underlying tool supports them.
- File-watcher refreshes for `~/.claude`, `~/.codex`, project `.claude`, project
  `.codex`, and MCP files.
- Local-only Tauri app. No telemetry or hosted backend.

## Codex Paths

`ccm` reads and writes these Codex locations:

- User config: `~/.codex/config.toml`
- User skills: `~/.codex/skills/<name>/SKILL.md`
- User rules: `~/.codex/rules/**/*.rules` and `~/.codex/rules/**/*.md`
- Sessions and usage: `~/.codex/sessions/**/*.jsonl`
- Project config: `<project>/.codex/config.toml`
- Project skills: `<project>/.codex/skills/<name>/SKILL.md`
- Project rules: `<project>/.codex/rules/**/*.rules` and `.md`

MCP servers are stored in `[mcp_servers.<name>]` tables inside Codex
`config.toml`. Codex plugins are stored in `[plugins.<name>]` tables with an
`enabled` flag.

## Development

Requirements:

- Node.js 20+
- Rust stable
- macOS, Windows, or Linux Tauri prerequisites

Install dependencies:

```bash
npm ci
```

Run the frontend only:

```bash
npm run dev
```

Run the Tauri app:

```bash
npm run tauri:dev
```

Validate the frontend:

```bash
npm run build
npm run build:demo
```

Validate the Rust backend:

```bash
cd src-tauri
cargo check
```

## Build

Build for macOS ARM:

```bash
npm run tauri:build -- --target aarch64-apple-darwin
```

Build for Windows on a Windows machine:

```powershell
npm ci
npm run tauri:build -- --target x86_64-pc-windows-msvc
```

Cross-compiling a Tauri Windows installer from macOS is possible but fragile
because bundling needs Windows tooling. Use Windows or GitHub Actions for the
reliable path.
