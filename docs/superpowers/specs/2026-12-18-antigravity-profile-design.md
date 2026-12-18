# Design: Antigravity Profile (MCP App Plugin)

**Date:** 2026-12-18  
**Status:** Approved — implementing  
**Approach picked:** Native Antigravity MCP App Plugin (Option 1)

## Intent & Why
Add a native **Profile** section inside Antigravity modeled directly after the Codex profile page, giving the user live personal usage metrics computed from their own local Antigravity conversation logs.

## Goals
- Appear directly inside Antigravity's left sidebar (full-page `global` entrypoint) and side pane `"+"` menu (`aux_pane` entrypoint) as **Profile**.
- Visually match the Codex dark profile layout:
  - Top-right action bar: `Edit`, `Preview`, `Share` (no `Search people` bar, as requested).
  - Bottom-left account chip + popover menu (matching Codex's popover style, trimmed to useful items only: header with avatar/name/`@handle`, `Profile`, `Personalization`, `Settings`, `Help`; omitting `Usage remaining`/`This month`, `Upgrade to Plus`, `Learn more`, `Show Pet`, `Rejoin Plus`, `Log out`).
  - Centered circular avatar, display name, `@handle`.
  - 5-metric stats pill bar: `Lifetime tokens`, `Peak tokens`, `Longest task`, `Longest streak`, `Current streak`.
  - **No Showcase section** (omitted as requested).
  - `Token activity` dot-matrix heatmap (`Jan`–`Dec`) with `Daily`, `Weekly`, and `Cumulative` modes and interactive tooltips.
  - `Top plugins` rounded-square icon tiles (real logos when available, crisp SVG badges otherwise, tooltip with usage count).
  - `Insights` rows: `Fast Mode`, `Most used reasoning`, `Skills explored`, `Total skills used`.
- Compute all metrics dynamically from local transcripts (`~/.gemini/antigravity/brain/*/.system_generated/logs/transcript.jsonl`) and installed plugins (`~/.gemini/config/plugins/`).
- Persist user edits (display name, `@handle`, avatar image) in `${PLUGIN_DATA}/profile.json`.
- Provide a clean `Share` action that copies plain-text stats or downloads a rendered PNG profile card.

## Non-Goals & Anti-Goals
- No `Search people` bar or multi-user/social directory.
- No `Showcase` section.
- No external network calls, telemetry, or cloud sync — 100% local.
- Never read or touch `~/.gemini/config/config.json`.
- No brittle HTML-only static mocks or hardcoded fake metrics.

## Constraints & Architecture
- **Source repo:** this repository
- **Installed plugin:** `~/.gemini/config/plugins/antigravity-profile/` (auto-discovered via `plugin.json` + `mcp_config.json`; uses `${PLUGIN_ROOT}` and `${PLUGIN_DATA}`).
- **Server:** Node.js ESM MCP server (`@modelcontextprotocol/sdk`, stdio transport) using the local Node v24 runtime (zero Python encoding pitfalls on Windows).
  - Tools:
    - `open_profile` (`ui://antigravity-profile/app.html`, `aux_pane` + `global` entrypoints, returns compact default stats payload).
    - `app_get_profile_stats` (`visibility: ["app"]`, supports fresh rescan + year filter + full heatmap/breakdown payload).
    - `app_save_profile` (`visibility: ["app"]`, persists `{ displayName, handle, avatarDataUrl }` to `${PLUGIN_DATA}/profile.json`).
  - Resource: `ui://antigravity-profile/app.html` (`text/html;profile=mcp-app`, `prefersBorder: false`).
- **UI App:** Bundled into a single self-contained HTML file with `@modelcontextprotocol/ext-apps` + `esbuild`, respecting host theme variables with Codex dark obsidian styling as the default/primary look.
- **Metric Definitions (builder defaults — adjustable):**
  - `Lifetime tokens`: `input_tokens + cache_read_tokens + output_tokens` across all transcript steps.
  - `Peak tokens`: highest single-day total (tooltip also displays highest single-conversation peak).
  - `Longest task`: longest continuous active turn span from `USER_INPUT` to the last step before the next `USER_INPUT`, ignoring inter-step gaps > 15 min so idle overnight pauses don't inflate duration.
  - `Streaks`: calculated in local timezone (`Asia/Ho_Chi_Minh` / system local date); `Current streak` stays active if the latest active day is today or yesterday.
  - `Fast Mode`: share of `PLANNER_RESPONSE` steps whose `model` matches flash/lite/fast/low-tier models.
  - `Most used reasoning`: most frequent reasoning tier suffix (`xhigh`, `high`, `medium`, `low`) extracted from `model`.
  - `Skills explored` / `Total skills used`: unique and total `SKILL.md` reads found in transcript tool calls.
  - `Top plugins`: ranked by plugin skill/tool references in transcripts, supplemented by installed plugins if fewer than needed (never inventing usage counts).
  - Default editable profile identity uses neutral placeholders (`Antigravity User`, `@developer`) until the user changes it via `Edit`.

## Approaches Considered
1. **Native Antigravity MCP App Plugin *(chosen)*** — appears right inside Antigravity sidebar and side pane using the official plugin + MCP Apps spec, with persistent `${PLUGIN_DATA}` storage.
2. **Standalone local web app** — runs outside Antigravity in a browser tab; skipped because the user wants Profile built inside Antigravity.

## Left to the Builder
- Visual polish (spacing, hover states, transitions, SVG fallback plugin icons, responsive layout for both side pane and full-page global view).
- Fast incremental mtime-based in-memory caching for transcript scanning so opening Profile stays snappy even with 100+ conversations.
- Copy/download PNG card rendering on HTML5 Canvas inside the Share modal.
- Plugin `assets/logo.svg` icon and `plugin.json` metadata.
