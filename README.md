# Antigravity Profile & Usage

A local **MCP App plugin** for **Google Antigravity** that adds a Codex-style **Profile & Usage** view directly in the left sidebar and side pane (`+` menu).

## Features

- **Profile page**
  - Editable circular avatar, display name, and `@handle` (automatically syncs your uploaded avatar as the sidebar plugin icon).
  - **5-metric stats bar:** `Lifetime tokens`, `Peak tokens` (highest day or highest conversation), `Longest task`, `Longest streak`, and `Current streak`.
  - **Token activity heatmap:** full-year (`Jan`–`Dec`) dot-matrix grid with `Daily`, `Weekly`, and `Cumulative` modes plus interactive hover tooltips.
  - **Top plugins:** icon tiles loaded from installed plugins and transcript skill usage.
  - **Insights:** `Fast Mode`, `Most used reasoning`, `Skills explored`, and `Total skills used` with expandable breakdown charts.
  - **Actions:** `Edit` / `Personalization`, `Preview`, `Share` (canvas PNG card export + text summary), and a trimmed bottom-left account popover (`Profile`, `Usage`, `Personalization`, `Settings`, `Help`).
- **Usage page**
  - Switch cleanly between **Profile** and **Usage** inside the same view.
  - Displays live **5-hour** and **Weekly** quota `% used` horizontal bars per model group (via the official `agy usage --json` CLI), `% left`, and reset countdowns.
- **Fast local caching**
  - Persists an incremental mtime-based transcript cache (`stats-cache.json`) and instant startup snapshot (`snapshot.json`) inside `${PLUGIN_DATA}`, with silent background refresh.

## Privacy & Security

- **100% local:** no external network calls, telemetry, or cloud sync.
- Reads only local conversation transcripts (`~/.gemini/antigravity/brain/*/.system_generated/logs/transcript.jsonl`), installed plugin manifests (`~/.gemini/config/plugins/`), and the official `agy usage --json` CLI command.
- Never reads or modifies `~/.gemini/config/config.json`.
- All user edits (name, handle, avatar, theme, preferences) are stored locally in `${PLUGIN_DATA}/profile.json`.

## Prerequisites

- **Node.js** 20+
- **Google Antigravity** (App / IDE)
- **Optional:** `agy` CLI installed for the live **Usage** quota page

## Install

### Option 1: Copy pre-built plugin bundle

Copy `plugin.json`, `mcp_config.json`, `assets/logo.svg`, `dist/app.html`, and `dist/server.mjs` into:

- **Windows:** `%USERPROFILE%\.gemini\config\plugins\antigravity-profile\`
- **macOS / Linux:** `~/.gemini/config/plugins/antigravity-profile/`

Then refresh or restart Antigravity once if the **Profile & Usage** entry does not appear in the sidebar immediately.

### Option 2: Build from source

```bash
npm install
npm test
npm run build
```

Then copy the same plugin files (`plugin.json`, `mcp_config.json`, `assets/logo.svg`, `dist/`) into your Antigravity plugins directory.

## Development

```text
├── assets/logo.svg        # Default generic plugin icon
├── src/
│   ├── stats.mjs          # Transcript scanner, mtime cache, metrics engine
│   ├── usage.mjs          # Official agy usage --json reader
│   ├── server.mjs         # Node.js stdio MCP server + snapshot cache
│   ├── app.html           # UI HTML template
│   ├── app.css            # Dark Codex & light theme styles
│   ├── app.js             # MCP App frontend (Profile & Usage pages)
│   └── build.mjs          # esbuild single-file bundler
├── test/                  # node:test unit tests
├── plugin.json            # Antigravity plugin manifest
└── mcp_config.json        # MCP server launcher config
```

## License

[MIT](LICENSE)
