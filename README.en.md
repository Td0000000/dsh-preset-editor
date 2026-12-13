<p align="center">
  <img src="assets/banner.svg" alt="DSH Preset Editor" width="100%">
</p>

<div align="center">

# dsh-preset-editor

**Visual Agent Preset Editor, Request-Level Context Prefill, Per-Preset Model Binding & Folder Defaults for DeepSeek Harness**

[简体中文](README.md) · **English** · [Changelog](CHANGELOG.md) · [MIT License](LICENSE)

[![Version](https://img.shields.io/badge/version-v1.12.0-2563eb.svg)](CHANGELOG.md)
[![DSH Support](https://img.shields.io/badge/DSH-0.2.2--rc.1%20~%200.3.x-0f766e.svg)](#host-compatibility)
[![License: MIT](https://img.shields.io/badge/license-MIT-4f7cff.svg)](LICENSE)
[![DSH Web Plugin](https://img.shields.io/badge/DSH-Official%20Standard%20Plugin-8a5cff.svg)](#installation)

</div>

> `dsh-preset-editor` is a community-maintained DeepSeek Harness (DSH) plugin built to the official DSH plugin manifest & detail specification (`dsh.manifestVersion: 1`, `cordis.patch.yml`, `locale/*.json`), not an official DeepSeek AI product.

---

## Key Features

### 1. Preset Library & Context Prefill Orchestration
- **Native Registry Integration**: Every custom preset is registered via `agentPresets.register()`, appearing directly in DSH's official Custom Presets list and the top-right session preset switcher.
- **Prompt & Tool Composition**: Orchestrate `system` (persona prompt) + `user` / `assistant` (request-level prefill) + localized DSH built-in AI tools, plus read-only inspection of third-party runtime tools.
- **Live Template Validation**: One-click `+ {{model}}` and `+ {{provider}}` chips with real-time validation matching DSH `dsh-system-prompt` parsing rules (catching unknown names and malformed nested braces).

### 2. Default Model & Reasoning Effort for Any Preset
- Dedicated **Default Models** tab grouping **Custom Presets** and all **Official Built-in Presets** (`standard`, `chat`, `minimal`, `ptc`, `cordis`).
- Reads live upstream model catalogs (`modelController.catalog()` / `sessionController.modelCatalog()`) to bind preferred provider, model, and reasoning effort without altering global defaults or overriding manual user selections.

### 3. Per-Project-Folder Default Presets
- Configure directory rules under **Folder Defaults** (with native DSH folder picker support).
- Matches blank new sessions (and host-reused blank sessions) by working directory with subfolder inheritance (deepest match wins, case-insensitive on Windows), master switch, per-rule toggle, and automatic model binding sync.

### 4. Native DSH Theme & Data Safety
- Rebuilt on DSH `--dsw-alias-*` tokens to support both Light and Dark themes seamlessly.
- Cascade-cleans dependent folder rules & model bindings on preset deletion, guards against silent ID overwrites on creation, preserves unparseable entries until explicitly purged, and serializes writes.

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
Please install Td0000000/dsh-preset-editor (v1.12.0) into my current DSH profile
using github:Td0000000/dsh-preset-editor (or the local dsh-preset-editor-1.12.0.tgz bundle),
and let me know when application=applied so I can restart DeepSeek Harness.
```

### Option 2: Official `dsh plugin` CLI
```powershell
# Install directly from GitHub (replace desktop with your profile name if needed)
dsh plugin --profile desktop add github:Td0000000/dsh-preset-editor

# Or install the pre-packed tarball from a local clone
dsh plugin --profile desktop add "file:C:/path/to/dsh-preset-editor/dsh-preset-editor-1.12.0.tgz"
```

### Option 3: Offline Bundle
Use [dsh-preset-editor-1.12.0.tgz](dsh-preset-editor-1.12.0.tgz) from the repository root with DSH `plugin_manager` (`install_bundle`).

---

## Host Compatibility

| Plugin Version | `engines.dsh` | `@deepseek-ai/cordis` | Verified Targets |
| :--- | :--- | :--- | :--- |
| **`1.12.0`** | `>=0.2.2-rc.1 <0.4.0-0` | `^4.1.0` | DSH `0.2.2-rc.1` – `0.3.0-rc.1` (Cordis `4.2.0`) |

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
