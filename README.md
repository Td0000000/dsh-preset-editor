![DSH Preset Editor](assets/banner.svg)

# dsh-preset-editor（预设编辑）

> **为 DeepSeek Harness 可视化编排主对话预设与子 Agent 专用预设、请求级上下文预填充、7 项内置系统提示词预设级过滤、最终上下文实时预览、固定子 Agent 团队与共享任务面板、任意预设默认模型与目录默认预设**

**简体中文** · [English](README.en.md) · [更新日志](CHANGELOG.md) · [Releases](https://github.com/Td0000000/dsh-preset-editor/releases) · [MIT License](LICENSE)

[![Version](https://img.shields.io/badge/version-v1.20.0-2563eb.svg)](https://github.com/Td0000000/dsh-preset-editor/releases/tag/v1.20.0)
[![DSH Support](https://img.shields.io/badge/DSH-0.4.0--alpha.1%2B-0f766e.svg)](#宿主版本兼容)
[![License: MIT](https://img.shields.io/badge/license-MIT-4f7cff.svg)](LICENSE)
[![DSH Web Plugin](https://img.shields.io/badge/DSH-Official%20Standard%20Plugin-8a5cff.svg)](#安装方式)

`dsh-preset-editor` 是面向 DeepSeek Harness（DSH）的社区维护插件，严格按照 DSH 官方插件规范（`dsh.manifestVersion: 1`、`cordis.patch.yml`、`locale/*.json`、`exports` 与 npm 规范包布局 `package/`）构建，并非 DeepSeek AI 官方产品。

---

## 核心功能

### 1. 主预设库、子 Agent 专用预设与预填充编排
- **主对话预设与子 Agent 预设分离**：顶层拆分为「**预设库**」（主对话预设）与独立「**子 Agent 预设**」（`subagentOnly: true`）页签；子 Agent 预设在 DSH 聊天界面预设选择器与目录默认中完全隐藏，但在固定子 Agent 团队成员配置中优先推荐选用，拉起子代理时完整生效 `system` / `user` / `assistant` 预填充、独立工具集与默认模型。
- **无缝注册至官方名册**：每个自定义预设都通过 `agentPresets.register()` 注册进 DSH 官方体系，直接出现在官方【自定义预设】与新会话顶部预设选择器中。
- **消息角色与工具组合**：支持编排 `system`（Persona 系统人格）+ `user` / `assistant`（请求级预填充）+ 官方中文标注的内置 AI 工具集合，并可在弹窗中只读查看其它第三方插件提供的运行时工具。
- **实时模板校验与快捷插入**：编辑器支持一键追加 `{{model}}` / `{{provider}}`，并按 DSH `dsh-system-prompt` 解析规则实时检查未注册或嵌套花括号变量，防止保存到损坏配置。
- **7 项 DSH 默认注入系统提示词预设级过滤**：支持按自定义预设 / 子 Agent 预设独立关闭 `harness:identity`、`deployment:persona-prefix`（留空时）、`behavior:progress-updates`、`context:file-reference`、`ui:deliverable-file-references`、`harness:source` 与 `app:web-surface`（含「全部移除 / 恢复默认」），**完全不影响官方内置预设**。
- **最终系统提示词与预填充实时预览**：编辑页与自定义预设卡片支持一键调用 `POST /dsh-preset-editor/preview` 查看真实 DSH 组装后的最终拼接上下文（先 `system` 后 `user`/`assistant` 预填充）、系统提示词分段明细与已挂载工具清单（仅对自定义预设生效）。

### 2. 任意预设默认模型与「子代理多模型用途说明」
- 在「**预设编辑 → 默认模型**」独立页签中，统一分组展示**自定义主预设**、**子 Agent 预设**与全部**官方内置预设**（标准 / 聊天 / 极简 / PTC / 创造模式）。
- 实时读取 DSH 上游模型目录（兼容 `modelController.catalog()` 与 `sessionController.modelCatalog()`），可为任意预设绑定首选 Provider、模型及思考强度；仅写入当前会话，不修改全局默认，且**尊重用户手动切换的选择**。
- **子代理多模型用途说明**：严格默认空值（零预填充），自动绑定 DSH 原生「子代理多选模型」开关与会话子代理多模型工具能力——开启且有内容时原文注入，关闭或留空自动失效。

### 3. 按项目文件夹自动切换默认预设
- 在「**预设编辑 → 目录默认**」配置工作目录规则（支持调用 DSH 原生文件夹选择器）。
- 新建空白会话（或宿主复用空白会话重置预设）时按工作目录匹配，支持子文件夹继承（就近路径优先，Windows 不区分大小写），独立总开关与单条启停，用户手选预设永远优先。

### 4. 预设级固定子 Agent 团队与共享任务面板
- **严格按预设隔离**：在编辑页「AI 工具」中勾选**固定子 Agent 团队与共享任务板（`preset-team`）**后，仅当前预设挂载 `dsh-preset-editor/team-plugin`；未勾选预设与官方预设完全不可见。
- **固定花名册与内联专属提示词**：可配置固定成员名称、角色职责、基础预设（工具底座，默认 `standard` 联动 `allowedAgentPresets`）、**内联成员专属系统提示词 `systemPrompt`（仅注入当前团队的目标子代理实例，不生成顶层预设）**、专属模型/思考强度、写权限说明与 `maxDepth`，提供 `team_roster` 与 `team_delegate` 工具按需拉起或继续既有成员并自动切换模型。
- **共享任务面板联动**：对接 DSH 原生 `@deepseek-ai/dsh-agent-team` 与 `@deepseek-ai/dsh-tool-agent-team`，根会话启动或切换至该预设时自动开启共享任务面板，主 Agent 与固定子 Agent 共享同一任务 DAG；删除预设时自动级联清理其它预设 `team.members` 中的引用。

### 5. 原生主题与数据安全
- 界面基于 DSH 原生 `--dsw-alias-*` 令牌打造，自动适配浅色 / 深色模式与胶囊开关交互。
- 删除预设**级联清理**引用它的目录规则、团队成员引用与模型绑定；新建 ID 撞车显式提示覆盖或另存；坏条目只记录不静默删除；所有读写通过串行队列持久化，防止并发写覆盖。

---

## 架构、模板变量与上下文压缩

| 作用域 / 条目 | 注入时机与位置 | 写进会话日志？ | 会被上下文压缩压掉吗？ | 模板变量与注意事项 |
| :--- | :--- | :--- | :--- | :--- |
| **`system`** | 走 DSH Persona 系统域（位于请求消息首位） | 仅首条作为会话头存在 | **永远不会** | 支持 `{{model}}`、`{{provider}}`；计入 `tokenMeter`；严格校验嵌套花括号与未知变量 |
| **`user` / `assistant`** | 每次主对话 `llm/stream` **紧跟所有前导 `system` 之后**实时插入 | **不落盘** | **不会被压缩**（`purpose="compaction"` 自动跳过；压缩后每轮继续紧跟 `system` 生效） | 适合简短起手式或对话示例；因不经会话日志、`tokenMeter` 不计入，长规范建议写在 `system` |
| **运行时上下文** | DSH 自动注入（无需手写） | 按需维护 | 系统托管 | 自动包含当前工作目录、执行宿主、当前时间/时区、沙箱与审批策略、子代理身份、CLI 与时间线等 |

---

## 安装方式

支持 **GitHub 仓库安装**、**官方 CLI 安装** 与 **离线 `.tgz` 包安装**。安装完成后请**重启 DeepSeek Harness**，打开「**设置 → 预设编辑**」即可使用。

### 方式一：让 DSH Agent 帮我安装

把下面这段话直接发给 DeepSeek Harness 里的 Agent：

```text
请帮我把 Td0000000/dsh-preset-editor（v1.20.0）安装到当前 DSH profile：
目标 spec 使用 github:Td0000000/dsh-preset-editor（或者下载该仓库根目录的 dsh-preset-editor-1.20.0.tgz 用本地路径安装），
看到 application=applied 后告诉我重启 DeepSeek Harness。
```

### 方式二：使用 `dsh plugin` 官方 CLI 安装

根据你使用的 profile（桌面端通常为 `desktop`，网页端/无头模式通常为 `web`），在终端执行：

```powershell
# 从 GitHub 仓库直接安装最新发布版本
dsh plugin --profile desktop add github:Td0000000/dsh-preset-editor

# 或安装本地克隆目录中的离线安装包
dsh plugin --profile desktop add "file:C:/路径/dsh-preset-editor/dsh-preset-editor-1.20.0.tgz"
```

### 方式三：离线包或 GitHub Release 安装（符合 DSH 官方标准包格式）

仓库根目录与 [GitHub Releases v1.20.0](https://github.com/Td0000000/dsh-preset-editor/releases/tag/v1.20.0) 均提供结构自检通过的标准 npm 包 [dsh-preset-editor-1.20.0.tgz](dsh-preset-editor-1.20.0.tgz)（顶层为 `package/`，含完整 `package/package.json`、`cordis.patch.yml`、`locale/*.json`、`icon.svg`、`lib/identity-plugin.js`、`lib/team-plugin.js` 与 `client.js`），可直接通过 DSH `plugin_manager`（`install_bundle`）或 **设置 → 插件 → 添加插件** 安装（支持本地绝对路径、`github:Td0000000/dsh-preset-editor` 或 Release `.tgz` 直链）。

---

## 宿主版本兼容

| 插件版本 | DSH `engines.dsh` 范围 | `@deepseek-ai/cordis` | 已实机/源码验证版本 |
| :--- | :--- | :--- | :--- |
| **`1.20.0`**（当前） | `^0.4.0-alpha.1` | `^4.1.0 \|\| ^4.2.0-alpha.3` | DSH `0.4.0-alpha.1`（Cordis `4.2.2-alpha.3`） |
| `1.17.0` | `^0.4.0-alpha.1` | `^4.1.0 \|\| ^4.2.0-alpha.3` | DSH `0.4.0-alpha.1`（Cordis `4.2.2-alpha.3`） |
| `1.16.0` | `>=0.2.2-rc.1 <0.4.0-0` | `^4.1.0` | DSH `0.2.2-rc.1` ～ `0.3.0-rc.1`（Cordis `4.2.0`） |
| `1.15.0` | `>=0.2.2-rc.1 <0.4.0-0` | `^4.1.0` | DSH `0.2.2-rc.1` ～ `0.3.0-rc.1`（Cordis `4.2.0`） |
| `1.14.0` | `>=0.2.2-rc.1 <0.4.0-0` | `^4.1.0` | DSH `0.2.2-rc.1` ～ `0.3.0-rc.1`（Cordis `4.2.0`） |
| `1.13.0` | `>=0.2.2-rc.1 <0.4.0-0` | `^4.1.0` | DSH `0.2.2-rc.1` ～ `0.3.0-rc.1`（Cordis `4.2.0`） |
| `0.1.x` 旧架构 | 不适用 | — | 已在 DSH `0.2+` 移除目录扫描模式，请使用新版预设存储 |

---

## 使用指南

- **预设库**：「设置 → 预设编辑 → 预设库」管理主对话预设，支持搜索、导入/导出与团队成员引用检查；点击「新建预设」编排 `system`、`user`、`assistant` 条目与 AI 工具。
- **子 Agent 预设**：「设置 → 预设编辑 → 子 Agent 预设」独立管理仅用于子代理与固定团队的专用预设（`subagentOnly: true`），对聊天预设选择器隐藏，可在团队成员「基础预设（工具底座）」中优先选用。
- **固定子 Agent 团队**：编辑主预设时在 AI 工具勾选 `preset-team`，即可配置自动开启共享任务板、固定成员名称、职责、基础预设、内联专属系统提示词、专属模型与 `maxDepth`。
- **默认模型**：「预设编辑 → 默认模型」按「自定义主预设 / 子 Agent 预设 / 官方内置预设」分组绑定默认 Provider、模型与思考强度。
- **目录默认**：「预设编辑 → 目录默认」打开总开关，选择项目文件夹与主对话预设，点「添加到草稿」并保存（自动过滤 `subagentOnly` 预设）。
- **预设说明**：右上角随时点击「预设说明」查看 DSH `0.4.0-alpha.1` 实时核对过的变量语法、运行时上下文清单与压缩行为说明。

---

## 数据位置与备份迁移

- 所有配置持久化于 `$DSH_HOME/preset-editor.json`（Windows 下通常为 `%USERPROFILE%\.dsh\preset-editor.json`）：
  - `presets`：自定义预设定义
  - `presetModels`：官方内置预设的默认模型绑定
  - `projectDefaults`：按项目文件夹预设开关与规则列表
- 可随时在界面导出单个预设或整库备份 JSON，重装或换机时一键导入恢复；旧版 `$DSH_HOME/.agent-presets/` 仅做一次性兼容迁移。

---

## 开发与自检

```powershell
# 语法检查（覆盖 lib/*.js、client.js、tools/pack.mjs）
npm.cmd run lint

# 运行全部单元测试与宿主集成测试（98 条用例）
npm.cmd test

# 打出带结构自检的规范 .tgz 安装包
npm.cmd run pack
```

---

## 致谢与开源协议

- 灵感源自 [Rain-kl/dsh-preset-plus](https://github.com/Rain-kl/dsh-preset-plus)，感谢原作者的开源分享。
- 本项目基于 [MIT License](LICENSE) 开源；完整版本变更记录请参阅 [CHANGELOG.md](CHANGELOG.md)。
