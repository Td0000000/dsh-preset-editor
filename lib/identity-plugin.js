// 预设级内置系统提示词过滤插件（由 dsh-preset-editor 仅在勾选相应过滤项的预设中按需注入）。
//
// 支持的 7 项预设级过滤开关（均仅影响当前自定义预设 / 子 Agent 预设，不影响官方内置预设）：
// - removeHarnessIdentity: 覆盖 `harness:identity`（order -1000）为空段
// - removeDefaultPersona: 覆盖 `deployment:persona-prefix`（order 0）为空段（仅由 core.js 在 system 留空时传入）
// - removeProgressUpdates: 覆盖 `behavior:progress-updates`（order 100）为空段
// - removeFileReference: 覆盖 `context:file-reference`（order 900）为空段，并在预设作用域的
//   `system-prompt/assemble` waterfall 中将该段置空（因 `dsh-file-reference-local` 挂在更近的 `agent.ctx` 上）
// - removeDeliverableFileReferences: 覆盖 `ui:deliverable-file-references`（order 9000）为空段
// - removeHarnessSource: 覆盖 `harness:source` 系统段（order 10000）及同名运行时上下文（order 200）为空段
// - removeWebSurface: 覆盖 `app:web-surface` 系统段（order 10100）及同名运行时上下文（order 210）为空段
//
// 设计原则：
// 1. 严禁在 cordis.patch.yml 中全局挂载；只由 lib/core.js 的 buildPresetPlugins() 在勾选了
//    相应开关的自定义预设 / 子 Agent 预设隔离域内挂载。
// 2. 通过在预设作用域注册同名段并返回空文本，按最近作用域优先原则覆盖全局注册；
//    渲染阶段会自动过滤空段，模型不会收到对应文本。
// 3. 不要传入 `retirement: ""`：`dsh-system-prompt` 在 retirement.trim().length === 0 时会直接抛出 TypeError。
// 4. 不要使用 `@deepseek-ai/dsh-persona` 的 `complete: true`，那会把其它工具指引一并清空。
// 5. 若调用方完全未传入任何开关字段（向后兼容旧用法），默认按 removeHarnessIdentity: true 处理。
//
// 版本依赖说明：
// - 当前适配 DeepSeek Harness 0.4.0-alpha.1；段名均为各官方包内部字面量。
//   未来升级 DSH 时请核查这些名称是否变化。

export const name = "dsh-preset-editor-identity";
export const inject = ["systemPrompt"];

const FILTER_FLAG_KEYS = [
  "removeHarnessIdentity",
  "removeDefaultPersona",
  "removeProgressUpdates",
  "removeFileReference",
  "removeDeliverableFileReferences",
  "removeHarnessSource",
  "removeWebSurface",
];

export function apply(ctx, config = {}) {
  const hasExplicitFlags =
    config &&
    typeof config === "object" &&
    FILTER_FLAG_KEYS.some((key) => Object.prototype.hasOwnProperty.call(config, key));

  const flags = {
    removeHarnessIdentity: hasExplicitFlags ? config.removeHarnessIdentity === true : true,
    removeDefaultPersona: config?.removeDefaultPersona === true,
    removeProgressUpdates: config?.removeProgressUpdates === true,
    removeFileReference: config?.removeFileReference === true,
    removeDeliverableFileReferences: config?.removeDeliverableFileReferences === true,
    removeHarnessSource: config?.removeHarnessSource === true,
    removeWebSurface: config?.removeWebSurface === true,
  };

  const sectionOrder = (key, fallback) =>
    typeof ctx.systemPrompt.getSectionOrder === "function"
      ? ctx.systemPrompt.getSectionOrder(key) ?? fallback
      : fallback;

  const contextOrder = (key, fallback) =>
    typeof ctx.systemPrompt.getContextOrder === "function"
      ? ctx.systemPrompt.getContextOrder(key) ?? fallback
      : fallback;

  const registerEmptySection = (sectionName, orderKey, fallbackOrder) => {
    ctx.systemPrompt.section({
      name: sectionName,
      order: sectionOrder(orderKey, fallbackOrder),
      interpolate: false,
      text: "",
      replacement: "",
    });
  };

  const registerEmptyContext = (contextName, orderKey, fallbackOrder) => {
    if (typeof ctx.systemPrompt.context !== "function") return;
    ctx.systemPrompt.context({
      name: contextName,
      order: contextOrder(orderKey, fallbackOrder),
      interpolate: false,
      text: "",
    });
  };

  if (flags.removeHarnessIdentity) {
    registerEmptySection("harness:identity", "HARNESS_IDENTITY", -1000);
  }

  if (flags.removeDefaultPersona) {
    registerEmptySection("deployment:persona-prefix", "DEPLOYMENT_PERSONA_PREFIX", 0);
  }

  if (flags.removeProgressUpdates) {
    registerEmptySection("behavior:progress-updates", "BEHAVIOR_PROGRESS_UPDATES", 100);
  }

  if (flags.removeFileReference) {
    registerEmptySection("context:file-reference", "FILE_REFERENCE", 900);
    // dsh-file-reference-local 在 agent/created 时将 context:file-reference 注册在 agent.ctx 上
    // （比预设作用域更近），因此额外在预设作用域监听 system-prompt/assemble 将该段置空。
    // dsh-scope 保证预设作用域监听器仅接收本预设及其子 Agent 的组装事件，不会影响官方预设。
    if (typeof ctx.on === "function") {
      ctx.on("system-prompt/assemble", async (_assembly, _context, next) => {
        const result = await next();
        if (result && Array.isArray(result.sections)) {
          return {
            ...result,
            sections: result.sections.map((section) =>
              section && section.name === "context:file-reference"
                ? { ...section, text: "", replacement: "", interpolate: false }
                : section,
            ),
          };
        }
        return result;
      });
    }
  }

  if (flags.removeDeliverableFileReferences) {
    registerEmptySection(
      "ui:deliverable-file-references",
      "DELIVERABLE_FILE_REFERENCES",
      9000,
    );
  }

  if (flags.removeHarnessSource) {
    registerEmptySection("harness:source", "HARNESS_SOURCE", 10000);
    registerEmptyContext("harness:source", "HARNESS_SOURCE", 200);
  }

  if (flags.removeWebSurface) {
    registerEmptySection("app:web-surface", "WEB_SURFACE", 10100);
    registerEmptyContext("app:web-surface", "WEB_SURFACE", 210);
  }
}
