# 更新日志（Changelog）

All notable changes to `dsh-preset-editor` are documented in this file.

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
