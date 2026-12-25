![DSH Preset Editor](assets/banner.svg)

# dsh-preset-editor

> **Visual Agent Preset Editor, Hidden Subagent-Only Presets, Per-Preset Built-in Prompt Filters, Live Assembled Context Preview, Preset-Scoped Fixed Subagent Teams & Shared Task Board, Request-Level Context Prefill, Per-Preset Model Binding & Folder Defaults for DeepSeek Harness**

[简体中文](README.md) · **English** · [Changelog](CHANGELOG.md) · [Releases](https://github.com/Td0000000/dsh-preset-editor/releases) · [MIT License](LICENSE)

[![Version](https://img.shields.io/badge/version-v1.20.0-2563eb.svg)](https://github.com/Td0000000/dsh-preset-editor/releases/tag/v1.20.0)
[![DSH Support](https://img.shields.io/badge/DSH-0.4.0--alpha.1%2B-0f766e.svg)](#host-compatibility)
[![License: MIT](https://img.shields.io/badge/license-MIT-4f7cff.svg)](LICENSE)
[![DSH Web Plugin](https://img.shields.io/badge/DSH-Official%20Standard%20Plugin-8a5cff.svg)](#installation)

`dsh-preset-editor` is a community-maintained DeepSeek Harness (DSH) plugin built to the official DSH plugin manifest, packaging & detail specification (`dsh.manifestVersion: 1`, `cordis.patch.yml`, `locale/*.json`, standard `package/` tarball layout), not an official DeepSeek AI product.

---

## Key Features

### 1. Preset Library, Subagent-Only Presets & Context Prefill
- **Main Presets vs Subagent Presets (`subagentOnly: true`)**: Dedicated **Subagent Presets** tab alongside **Presets**, **Default Models**, and **Folder Defaults**. Subagent presets are hidden from DSH's chat preset picker and folder defaults, while remaining selectable inside fixed subagent teams with full `system` / `user` / `assistant` prefill, tools, and model binding.
- **Native Registry Integration**: Every custom preset is registered via `agentPresets.register()`, appearing directly in DSH's official Custom Presets list and the top-right session preset switcher.
- **Prompt & Tool Composition**: Orchestrate `system` (persona prompt) + `user` / `assistant` (request-level prefill) + localized DSH built-in AI tools, plus read-only inspection of third-party runtime tools.
- **Live Template Validation**: One-click `+ {{model}}` and `+ {{provider}}` chips with real-time validation matching DSH `dsh-system-prompt` parsing rules (catching unknown names and malformed nested braces).
- **Per-Preset Built-in Prompt Filters (7 Switches)**: Toggle off DSH's default global system prompt sections (`harness:identity`, `deployment:persona-prefix` when `system` is empty, `behavior:progress-updates`, `context:file-reference`, `ui:deliverable-file-references`, `harness:source`, and `app:web-surface`) per custom/subagent preset with one-click Remove All / Restore Defaults — leaving official built-in presets completely untouched.
- **Live Assembled Context Preview**: Preview the final assembled `system` prompt, ordered `user`/`assistant` prefill messages, section breakdown, and mounted tool catalog directly from the editor or custom preset cards (`POST /dsh-preset-editor/preview`, custom/subagent presets only).

### 2. Default Model Bindings & Subagent Multi-Model Usage Guide
- Dedicated **Default Models** tab grouping **Custom Main Presets**, **Subagent Presets**, and all **Official Built-in Presets** (`standard`, `chat`, `minimal`, `ptc`, `cordis`).
- Reads live upstream model catalogs (`modelController.catalog()` / `sessionController.modelCatalog()`) to bind preferred provider, model, and reasoning effort without altering global defaults or overriding manual user selections.
- **Auto-Linked Subagent Model Guide**: Empty (`""`) by default with zero prefill/placeholders; automatically activates only when DSH's native `subagentModelSelection` switch is enabled and the session has multi-model subagent tools, injecting your exact instructions verbatim (`interpolate: false`).

### 3. Per-Project-Folder Default Presets
- Configure directory rules under **Folder Defaults** (with native DSH folder picker support).
- Matches blank new sessions (and host-reused blank sessions) by working directory with subfolder inheritance (deepest match wins, case-insensitive on Windows), master switch, per-rule toggle, and automatic model binding sync.

### 4. Preset-Scoped Fixed Subagent Teams & Shared Task Board
- **Strict Preset Isolation**: Opt-in per preset by checking **Fixed Subagent Team & Shared Task Board (`preset-team`)** in AI Tools; mounts `dsh-preset-editor/team-plugin` solely inside that preset's isolated scope while leaving unchecked and official presets untouched.
- **Fixed Roster & Inline Member Prompt**: Configure fixed teammate names, roles, base preset (tool base, defaulting to `standard`, synced with `allowedAgentPresets`), **inline per-member `systemPrompt` (isolated to the target spawned/resumed subagent without polluting the top-level preset list)**, optional dedicated models/reasoning effort, write-scope notes, and `maxDepth`, with preset-scoped `team_roster` and `team_delegate` tools for on-demand spawning and continuation.
- **Shared Task Board Integration**: Connects to native `@deepseek-ai/dsh-agent-team` and `@deepseek-ai/dsh-tool-agent-team` to auto-enable the shared task board on root session start/preset switch, and cascade-cleans deleted preset references from other presets' `team.members`.

### 5. Native DSH Theme & Data Safety
- Rebuilt on DSH `--dsw-alias-*` tokens to support both Light and Dark themes seamlessly.
- Cascade-cleans dependent folder rules, team member references & model bindings on preset deletion, guards against silent ID overwrites on creation, preserves unparseable entries until explicitly purged, and serializes writes.

---

## Architecture, Template Variables & Compaction

| Scope / Entry | Injection Timing & Position | Written to Session Log? | Removed by Context Compaction? | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **`system`** | DSH Persona system domain (leading message #0) | Header node only | **Never** | Supports `{{model}}` and `{{provider}}`; metered by `tokenMeter`; strictly validated before save/mount |
| **`user` / `assistant`** | Injected live on every main `llm/stream` turn **immediately after leading `system` messages** | **No (ephemeral per request)** | **Never compacted** (skipped on `purpose="compaction"`; re-injected right after `system` on every post-compaction turn) | Ideal for concise prefill cues; since `tokenMeter` meters logged turns only, keep long instructions in `system` |
| **Runtime Context** | Injected automatically by DSH | Managed by host | Managed by host | Includes working directory, exec host, time/timezone, sandbox & approval policies, subagent identity, CLI & timeline context |

---

## Installation

Restart DeepSeek Harness after installing, then open **Settings → Preset Editor**.

### Option 1: Ask Your DSH Agent
```text
Please install Td0000000/dsh-preset-editor (v1.20.0) into my current DSH profile
using github:Td0000000/dsh-preset-editor (or the local dsh-preset-editor-1.20.0.tgz bundle),
and let me know when application=applied so I can restart DeepSeek Harness.
```

### Option 2: Official `dsh plugin` CLI
```powershell
# Install directly from GitHub (replace desktop with your profile name if needed)
dsh plugin --profile desktop add github:Td0000000/dsh-preset-editor

# Or install the pre-packed tarball from a local clone
dsh plugin --profile desktop add "file:C:/path/to/dsh-preset-editor/dsh-preset-editor-1.20.0.tgz"
```

### Option 3: Offline Bundle or GitHub Release (Official DSH Tarball Layout)
Use [dsh-preset-editor-1.20.0.tgz](dsh-preset-editor-1.20.0.tgz) from the repository root or download it from [GitHub Releases v1.20.0](https://github.com/Td0000000/dsh-preset-editor/releases/tag/v1.20.0), then pass it to DSH `plugin_manager` (`install_bundle`) or **Plugins → Add plugin** (validated `package/` root layout with full `package/package.json`, `cordis.patch.yml`, `locale/*.json`, `icon.svg`, `lib/identity-plugin.js`, and `lib/team-plugin.js`).

---

## Host Compatibility

| Plugin Version | `engines.dsh` | `@deepseek-ai/cordis` | Verified Targets |
| :--- | :--- | :--- | :--- |
| **`1.20.0`** | `^0.4.0-alpha.1` | `^4.1.0 \|\| ^4.2.0-alpha.3` | DSH `0.4.0-alpha.1` (Cordis `4.2.2-alpha.3`) |
| `1.17.0` | `^0.4.0-alpha.1` | `^4.1.0 \|\| ^4.2.0-alpha.3` | DSH `0.4.0-alpha.1` (Cordis `4.2.2-alpha.3`) |
| `1.16.0` | `>=0.2.2-rc.1 <0.4.0-0` | `^4.1.0` | DSH `0.2.2-rc.1` – `0.3.0-rc.1` (Cordis `4.2.0`) |
| `1.15.0` | `>=0.2.2-rc.1 <0.4.0-0` | `^4.1.0` | DSH `0.2.2-rc.1` – `0.3.0-rc.1` (Cordis `4.2.0`) |
| `1.14.0` | `>=0.2.2-rc.1 <0.4.0-0` | `^4.1.0` | DSH `0.2.2-rc.1` – `0.3.0-rc.1` (Cordis `4.2.0`) |
| `1.13.0` | `>=0.2.2-rc.1 <0.4.0-0` | `^4.1.0` | DSH `0.2.2-rc.1` – `0.3.0-rc.1` (Cordis `4.2.0`) |

---

## Development & Verification

```powershell
npm.cmd run lint
npm.cmd test
npm.cmd run pack
```

---

## Credits & License

- Inspired by [Rain-kl/dsh-preset-plus](https://github.com/Rain-kl/dsh-preset-plus).
- Licensed under the [MIT License](LICENSE). See [CHANGELOG.md](CHANGELOG.md) for release notes.
