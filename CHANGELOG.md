# 更新日志（Changelog）

All notable changes to `dsh-preset-editor` are documented in this file.

---

## [1.20.0] - 2026-12-25

### 新增
- **补齐全部 7 项 DSH 默认注入系统提示词的预设级过滤开关**（仅影响当前自定义预设 / 子 Agent 预设，不影响官方内置预设）：
  1. `removeHarnessIdentity`（`harness:identity`）
  2. `removeDefaultPersona`（`deployment:persona-prefix`，仅在自定义 `system` 留空时生效，屏蔽桌面端默认 `"You are a coding agent powered by the {{model}} model."`，不会覆盖用户自己的非空 `system`）
  3. `removeProgressUpdates`（`behavior:progress-updates`）
  4. `removeFileReference`（`context:file-reference`，因 `dsh-file-reference-local` 注册在更近的 `agent.ctx` 上，除同名空段覆盖外额外挂载预设作用域 `system-prompt/assemble` waterfall 监听器置空）
  5. `removeDeliverableFileReferences`（`ui:deliverable-file-references`）
  6. `removeHarnessSource`（`harness:source` 系统段 + 运行时上下文）
  7. `removeWebSurface`（`app:web-surface` 系统段 + 运行时上下文）
- **编辑页快捷操作与卡片摘要**：在 [client.js](client.js) 的「内置系统提示词过滤」卡片新增 `已过滤 N/7` 计数徽章及「全部移除 / 恢复默认」按钮；预设卡片启用 1–2 项时显示短徽章，启用 3 项及以上时折叠为 `已过滤 N 项内置提示`。
- **预览增强**：`previewPresetContext()` 在静态降级模式与实时模式下均同步支持上述 7 项开关与 `builtinFilters` 返回字段；`context:file-reference` 动态说明在勾选过滤后自动隐藏。

---

## [1.19.0] - 2026-12-25

### 新增
- **扩展自定义预设 / 子 Agent 预设内置系统提示词过滤开关**：
  - 在 [lib/identity-plugin.js](lib/identity-plugin.js) 中与 `removeHarnessIdentity`（`harness:identity`）统一支持：
    - `removeProgressUpdates`：过滤 `behavior:progress-updates`（同时在 `buildPresetPlugins()` 中跳过挂载 `@deepseek-ai/dsh-progress-updates`），减少「开始前先汇报进度」的工作助理口吻；
    - `removeHarnessSource`：在当前预设隔离域同时将 `harness:source` 系统段和同名运行时上下文（DSH 源码/安装目录路径）覆盖为空文本，减少非开发场景下的源码语境干扰。
  - 所有开关仅对当前自定义预设 / 子 Agent 预设生效，完全不影响官方内置预设；字段缺省/为 `false` 时不写入存储，保持向后兼容。
  - 在 [client.js](client.js) 编辑页升级为「内置系统提示词过滤」三行开关卡片；在预设库 / 子 Agent 预设卡片展示「已去身份句 / 无进度播报 / 无源码提示」徽章；预览弹窗分段明细对三类被过滤段统一标注「已移除（空段）」。

---

## [1.18.0] - 2026-12-25

### 新增
- **自定义预设与子 Agent 预设级「移除 Harness 默认身份句」开关（`removeHarnessIdentity`）**：
  - 新增预设作用域子插件 [lib/identity-plugin.js](lib/identity-plugin.js)（导出子路径 `dsh-preset-editor/identity-plugin`），仅在勾选 `removeHarnessIdentity` 的自定义预设 / 子 Agent 预设隔离域内挂载，以空文本覆盖 `harness:identity` 段（不传 `retirement: ""`、不使用 `persona.complete`），从而在不影响官方内置预设和其它工具指引的前提下移除 `"You are an AI agent powered by DeepSeek Harness."`。
  - 在预设编辑页「提示词与上下文预填充编排」区域新增「移除 Harness 默认身份句」胶囊开关；预设库与子 Agent 预设卡片显示「已去身份句」徽章；字段缺省/为 `false` 时不写入存储，完全向后兼容。
- **自定义预设最终系统提示词与上下文预填充实时预览（`POST /dsh-preset-editor/preview`）**：
  - 在编辑页顶部与提示词编排区新增「预览最终上下文 / 查看最终拼接」入口，在自定义预设库与子 Agent 预设卡片新增「预览」按钮（**仅限自定义预设与子 Agent 预设**，后端显式拒绝官方内置预设 ID）。
  - 在运行中通过 DSH `systemPrompt.assemble()` 组装真实作用域的系统提示词与工具清单（已保存未改动的预设复用已挂载作用域；草稿使用临时隔离 ID 挂载并在 `finally` 中释放且从选择器/名册隐藏；`team-plugin` 预览挂载设置 `previewOnly: true` 不附加会话监听器或自动开启任务板）。
  - 预览弹窗包含「最终拼接上下文」（含 `system` 与按序紧随其后的 `user`/`assistant` 预填充、复制按钮与运行时动态补充提示）、「系统提示词分段明细」与「已挂载工具清单」三个页签。

### 修复
- 清理 [lib/index.js](lib/index.js) 中重复注册的 `/dsh-preset-editor/subagent-model-guide` 路由，确保仅注册一次。
- 更新 `agentHasModelSelectableSubagent()` 与 `installSubagentModelGuide()` 支持无 live Agent 的作用域级组装检查。

---

## [1.17.0] - 2026-12-24

### 兼容性修复（DSH `0.4.0-alpha.1`）
- **解除启动拦截**：将 `engines.dsh` 从 `>=0.2.2-rc.1 <0.4.0-0` 调整为 `^0.4.0-alpha.1`，并同步 Cordis peer 范围，插件不再因版本声明被 DSH 直接跳过。
- **修复预设挂载失败**：DSH `0.4.0-alpha.1` 已移除 `@deepseek-ai/dsh-workflow-ptc` 与 `@deepseek-ai/dsh-tool-workflow`。`tool-subagent` 工具组不再生成这两个已不存在的插件行，避免所有默认启用子代理工具的自定义预设变成 broken。
- **对齐官方预设立插件结构**：子代理相关行（`tool-subagent-control` / `tool-subagent` / `tool-subagent-fork`）改为按官方 `standard` 预设平铺，不再包裹已无意义的 `workflowEngine` 隔离组；团队成员联动仍直接写入 `tool-subagent.config.allowedAgentPresets`。
- **对齐官方 `0.4` 预设行为**：为自定义预设补充 `@deepseek-ai/dsh-progress-updates` 进度更新提示行，并复用 `@deepseek-ai/dsh-agent-preset` 自带 `skills` 目录作为 `skill-filesystem.customSkillDirs`，使自定义预设的能力与官方 `standard` 预设保持一致。
- **测试与文档**：新增 DSH 0.4 兼容性回归测试（共 92 条用例），更新 README 兼容表、安装版本与变更日志。

### 升级说明
- 存储格式仍为 `DOC_VERSION = 3`，`$DSH_HOME/preset-editor.json` 无需迁移；已有预设会自动按新的插件行重新注册。

---

## [1.16.0] - 2026-12-14

### 新增
- **子代理多模型用途说明（`subagentModelGuide`）自动联动注入**：
  - 自动绑定 DSH 原生 `@deepseek-ai/dsh-tool-subagent/model-selection-settings`（`subagentModelSelection`）服务开关及当前会话子代理多模型工具能力（`list_subagent_models` / 带 `provider`+`model` 的 `subagent` 工具）：
    - 当 DSH 原生「子代理多选模型」打开且当前会话具备多选模型子代理（覆盖 `standard` / `ptc` / `cordis` 与自定义预设）时，向 `systemPrompt` 原样注入用户配置的说明文本（`interpolate: false`，不注入任何标题、模板或包装）；
    - 当 DSH 开关关闭、`chat`/`minimal` 等无子代理多选能力预设，或用户留空时自动失效不注入。
  - **严格零预填充**：默认值始终为 `""`，不内置任何模板文本或输入框 `placeholder` 示例，完全由用户输入。
  - 在「**默认模型**」页签新增「子代理多模型用途说明」卡片，展示实时自动探测徽章（`未填写 · 当前不注入` / `已开启 · 自动生效` / `未开启 · 自动失效`）、纯空白文本域与「保存 / 清空」按钮；新增 `POST /dsh-preset-editor/subagent-model-guide`，全库导入/导出无损保留。

---

## [1.15.0] - 2026-12-14

### 新增
- **子 Agent 专用预设（`subagentOnly`）与独立管理页签**：
  - 预设新增可选字段 `subagentOnly?: boolean`（默认 `false` 且不写入旧数据以保持向后兼容），在新建/编辑页顶部新增「**预设用途（主对话预设 / 子 Agent 预设）**」切换卡片与醒目的「子 Agent 预设」徽章。
  - **聊天界面隐藏、子代理与团队完整可用**：[lib/index.js](lib/index.js) 在插件生命周期内自动为 `agentPresets.remoteExportList`（即聊天顶部与官方设置页调用的 `@Remote("list")` 出口）安装可卸载实例包装器，隐藏所有 `subagentOnly: true` 预设；同时保持 `agentPresets.list()`、`resolve()`、`mount()`、`llm/stream` 预填充、工具集与默认模型绑定完整生效。
  - **独立「子 Agent 预设」页签与分组选择器**：[client.js](client.js) 顶层新增独立的「**子 Agent 预设**」标签页（与「预设库」「默认模型」「目录默认」并列），「预设库」仅展示主对话预设；从「子 Agent 预设」新建时默认勾选 `subagentOnly: true` 并在保存/返回时自动回到来源页签；团队成员「基础预设（工具底座）」下拉按「子 Agent 预设（推荐）/ 官方内置预设 / 自定义主预设」分组展示，「默认模型」页同步分组并标注「子 Agent 预设」徽章。
  - **目录默认安全拦截**：[lib/core.js](lib/core.js) 在 `saveProjectDefaults`、`savePreset` 与 `importPresetData` 中双向拦截将 `subagentOnly` 预设绑定到「目录默认」主会话规则；删除 `subagentOnly` 预设时继续通过 `planPresetDeletion` / `deletePreset` 级联清理团队成员引用。

---

## [1.14.0] - 2026-12-13

### 新增
- **固定团队成员内联专属系统提示词（`team.members[].systemPrompt`）**：
  - 支持直接为固定团队成员编写内联系统提示词，并复用现有基础预设（默认 `standard`，或 `minimal` / `ptc` / `chat` / 自定义预设）作为工具底座，**不再向顶层预设列表注册多余子预设**。
  - **运行时严格隔离注入**：[lib/team-plugin.js](lib/team-plugin.js) 在 `team_delegate`、`subagent/start` 及冷恢复 `agent/created` 时，通过 `child.ctx.systemPrompt.section`（`interpolate: false`，`agent?.id === child.id`）仅向该团队目标子代理实例注入其内联系统提示词，并在 `agent/disposed` 与插件卸载时双端清理；同一基础预设的普通会话、Lead 与同队兄弟子代理均不可见。
  - **编辑 UI 与数据透传**：[lib/core.js](lib/core.js) 在成员规范化、`buildPresetPlugins()` 与导入/导出中无损保留 `systemPrompt`；[client.js](client.js) 将子预设标签更新为「基础预设（工具底座）」、新建成员默认 `presetId` 为 `standard`，并新增可折叠展开的「专属系统提示词（内联，不生成顶层预设）」编辑区与已配置字数徽标。

---

## [1.13.0] - 2026-12-13

### 新增
- **预设级固定子 Agent 团队与共享任务面板（按需隔离）**：
  - 新增导出子插件 [lib/team-plugin.js](lib/team-plugin.js)（`dsh-preset-editor/team-plugin`），仅在勾选「固定子 Agent 团队与共享任务板（`preset-team`）」的自定义预设隔离域内挂载，未勾选预设与官方预设完全隔离不可见。
  - 在隔离域内自动向根会话注入团队花名册与协作 SOP（`preset-team:roster`）、专属团队工具（`team_roster`、`team_delegate`），联动 `tool-subagent` 的 `allowedAgentPresets`（未勾选 `tool-subagent` 时补充 `tool-subagent-control`）。
  - 对接 DSH 原生 `@deepseek-ai/dsh-agent-team` 与 `@deepseek-ai/dsh-tool-agent-team`，支持在根会话启动或切换至该预设时自动开启共享任务面板（`ctx.agentTeams.setEnabled(root, true)`），并按成员专属模型或绑定子预设默认模型自动切换子代理模型。
  - 在预设编辑页新增团队编排配置区（自动开启任务板开关、固定成员增删改、子预设与专属模型选择、写权限说明与 `maxDepth`）；支持成员名称规范化与唯一性校验、删除预设时级联清理其它预设 `team.members` 引用、导入/导出无损保留 `team` 配置。

---

## [1.12.0] - 2026-12-13

### 新增与界面重构
- **全新 DSH 原生风格设置界面**：基于 DSH `--dsw-alias-*` / `--dsw-radius-*` 主题令牌重构浅色 / 深色视觉体系；拆分为「预设库」「默认模型」「目录默认」三个分段标签页与聚焦编辑页；引入原生胶囊开关、内联 SVG 图标、预设与工具搜索、分组预设选择器、实时模板变量警告及 `+ {{model}}` / `+ {{provider}}` 快捷插入。
- **官方插件页面与元数据规范**：补全 `package.json` 作者/仓库/协议/完整 `exports` 与 `engines` 字段；新增矢量横幅 [assets/banner.svg](assets/banner.svg)、[README.en.md](README.en.md) 与 [CHANGELOG.md](CHANGELOG.md)；在 [locale/zh.json](locale/zh.json) 与 [locale/en.json](locale/en.json) 中声明 `meta.detail` 多语言详情文档。
- **「预设说明」弹窗更新**：按 DSH `0.3.0-rc.1` 源码重新核对，明确列出 `{{model}}` / `{{provider}}` 严格解析规则、自动注入的运行时上下文清单，以及自定义预填充与上下文压缩（Compaction）的关系。

### 修复与兼容性（DSH `0.3.0-rc.1`）
- **修复「默认模型与思考强度（任意预设）」加载失效**：优先调用迁移后的 `ctx.get("modelController").catalog()`，保留旧版 `sessionController.modelCatalog()` 回退，接口异常时给出清晰提示；同步修复复用空白会话与无 `cwd` 会话切预设时漏套用默认模型、`PresetModelRow` 状态同步与 `defaultEffort` 联动问题。
- **修复 `llm/stream` 预填充插在 `system` 之前的问题**：将 `user` / `assistant` 预填充改为严格插入在所有前导 `role === "system"` 消息之后，解决 `dsh-llm-pi-ai` 丢失 `systemPrompt` 以及 `dsh-llm-deepseek` 在 `assistant` 结尾预填充时抛出 `UNSUPPORTED_CONTENT` 的隐患。
- **对齐模板变量解析器**：`findUnsupportedTemplateVariables()` 与 DSH `dsh-system-prompt` 扫描逻辑保持一致，拦截嵌套花括号（如 `{{foo {bar}}}`）并放行无闭合 `}}` 的孤立 `{{`。
- **适配 DSH `0.3.0-rc.1` 宿主 API**：工具检测改用 `ctx.tools.getAll()` 并补全内置工具过滤清单；投影读取优先 `getProjections()`；识别官方 `chat` 预设；对齐 `tool-fs`、`tool-subagent-control`、`tool-cordis` 与可选 `tool-document` 插件声明；将 `engines.dsh` 扩展为 `>=0.2.2-rc.1 <0.4.0-0`。
- **修复打包脚本**：修复 [tools/pack.mjs](tools/pack.mjs) 漏打入 `package/package.json` 的问题，并补全打包结构自检。

---

## [1.11.0] - 2026-11-19
- 删除预设时级联清理引用它的目录规则与模型绑定（支持 `dryRun` 影响预览）。
- 新建预设 ID 撞车不再静默覆盖（返回 `409`，界面提供另存为/确认覆盖选项）。
- 存储文件中的损坏条目不再于无关保存时静默删除，改为保留并支持界面显式清理。
- 所有存储读-改-写串行排队，避免并发写丢失；注册期提前拦截含非法模板变量的预设。

## [1.10.2] - 2026-11-18
- 修复静默复用空白会话不切换目录预设的落定后对账逻辑；模型选择严格遵循最后一次明确动作。

## [1.10.1] - 2026-11-18
- 修复无 `sessionId` 的真实 UI 复用识别与信号表跨热更新实例共享。

## [1.10.0] - 2026-11-17
- 目录默认规则支持子文件夹继承（就近优先），统一任意预设（含官方内置）的默认模型绑定入口。

## [1.9.0] - 2026-11-17
- 支持官方预设中文显示名，修正预设与模型默认值覆盖语义。

## [1.8.0] - 2026-11-17
- 支持为任意预设（自定义与官方内置）单独绑定默认模型与思考强度。

## [1.7.0] - 2026-11-17
- 按项目文件夹默认预设支持选择官方内置预设。

## [1.6.0] - 2026-11-17
- 新增「按项目文件夹自动切换默认预设」。

## [1.5.1] - 2026-11-05
- 适配 DSH NEXT 2.0.22（内核 `0.2.2-rc.1`），修复插件配置格式挂载异常。

## [1.4.1] - 2026-10-19
- 回退自定义插件行，改为运行中第三方插件工具只读感知展示。
