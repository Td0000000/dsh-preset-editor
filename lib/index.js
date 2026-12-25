// dsh-preset-editor 宿主插件（DSH 0.4.0-alpha.1）
//
// 核心机制：
// 1. 预设 = 官方 @deepseek-ai/dsh-agent-preset 声明。本插件把编辑器中的预设通过
//    官方 agentPresets 服务的 register() 注册进运行时，因此会直接出现在官方
//    设置页的「自定义预设」和会话右上角的 Agent 预设选择器中，并随预设挂载自己的
//    隔离插件域（persona 系统提示词 + 勾选的工具）。
// 2. system 条目 -> 预设自身 persona 的 prefix（DSH 0.2.x 只注册 {{model}}/{{provider}}
//    两个模板变量；工作目录、时间、沙箱等信息由“运行时上下文”自动注入，不要写 {{cwd}}）。
//    天然只对该预设生效，不污染官方内置预设。
// 3. user / assistant 条目 -> 每次主模型调用前通过 llm/stream 请求级注入：
//    不进会话日志，因此不会被上下文压缩吃掉；代价是它们不会出现在对话记录里。
// 4. 存储为唯一真源：<DSH_HOME>/preset-editor.json（0.1.x 的 .agent-presets 目录
//    官方已不再读取，仅做一次性迁移）。
//
// 0.2.2-rc.1 适配要点：
// - 预设挂载失败（child row 解析/激活失败）会让整个预设变成 broken，官方
//   agentPresets.list()/resolve() 会返回 broken 诊断且会话无法绑定该预设；
//   因此工具行必须与官方包结构完全对齐（见 lib/tools.js）。
// - agentPresets.register()/composedPreset()、ctx.agents.get()、ctx.tools.schemas()、
//   ctx.webServer.register() 的调用方式在 0.2.2 未变；llm/stream 仍是 waterfall，
//   但 loop 构造的请求是 deep-frozen 的：这里只读取、不修改原对象，用新对象重新发起。

import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import * as core from "./core.js";
import { AVAILABLE_TOOLS, DSH_BUILTIN_TOOL_NAMES, filterRuntimeTools } from "./tools.js";

export const name = "dsh-preset-editor";
export const inject = ["agentPresets", "llm", "tools", "agents"];

// 宿主插件不支持热重载：改了 lib/*.js 必须重启 DSH 才会生效。
// 这个标记会出现在 /dsh-preset-editor/state 的 build 字段里，
// 用来确认"当前运行的到底是什么版本"，不要再靠猜。
export const BUILD =
  "2026-12-25 v1.20.0：补齐全部 7 项 DSH 默认注入系统提示词的预设级过滤开关（仅影响自定义预设与子 Agent 预设）";

/** DSH 官方内置预设的中文显示名（只影响本插件 UI，不改官方定义）。 */

/**
 * 跨热更新共享的运行时信号表（globalThis）。
 * 背景：桌面端热更新可能残留旧实例（旧包装器占着标记不放），导致新实例跳过
 * 包装、守着一套永远收不到信号的闭包表——表现为“测试全过、真机全漏”。
 * 这些表只存“最近 N 秒的复用证据/自动默认值”，带过期时间，不存用户数据；
 * 任何存活实例的包装器写、任何存活实例的监听器读，重复纠正天然幂等
 * （第二次会看到 current 已是规则值而跳过）。
 */
function sharedProjectDefaultsState() {
  const key = "__dshPresetEditorProjectDefaults";
  const store = globalThis;
  if (!store[key]) {
    store[key] = {
      /** 近期显式复用（请求带 sessionId）：sessionId → 过期时间 */
      recentCreateSessions: new Map(),
      /** create 返回落点（result.sessionId → 过期时间），只记未显式指定预设的调用 */
      recentCompletedCreates: new Map(),
      /** 未落定的 create 调用数 */
      inFlightCreates: 0,
      /** 本插件自动套用过的模型（会话级）：sessionId → selection */
      autoAppliedModels: new Map(),
      /** 本插件刚刚自动纠正过的会话（sessionId → 时间戳，60 秒有效） */
      lastAutoReapply: new Map(),
    };
  }
  return store[key];
}

/** DSH 官方内置预设的中文显示名（只影响本插件 UI，不改官方定义）。 */
const OFFICIAL_PRESET_LABELS = {
  standard: {
    name: "标准模式",
    description: "处理代码、文件和资料，适合大多数任务。Agent 会按需使用检索、编辑和终端等工具。",
  },
  chat: {
    name: "聊天模式",
    description: "接近 DeepSeek 网页端的对话体验：按需联网搜索、阅读链接后作答。不读写文件，也不运行命令。",
  },
  minimal: {
    name: "极简模式",
    description: "Agent 使用终端和图片读取工具，并支持上下文压缩，适合测试和对比其基础表现。",
  },
  ptc: {
    name: "PTC 模式",
    description: "包含标准模式的所有能力，更适合批量调用工具，并对结果进行筛选、整理、去重、统计或汇总的任务。",
  },
  cordis: {
    name: "创造模式",
    description: "用对话定制 DSH：让 Agent 编写插件，添加新功能或界面；也能组合工具和提示词，创建自己的模式。",
  },
};

/**
 * 判断一次 `agent-preset/selected` 是否由宿主“复用 blank 会话时的重置”引发。
 *
 * 背景：New Session 复用 live blank 会话时，sessionController.create() 内部会把
 * 预设改回官方默认；这与用户手选官方默认产生同一个事件，无法从参数区分。
 * 唯一可靠信号是调用栈：复用路径的栈里包含 `@deepseek-ai/dsh-api-session-controller`。
 * 命中 → 视为宿主重置，目录规则可以纠正；未命中 → 视为用户主动选择，一律尊重。
 * 官方包路径变化时最坏退化为“不纠正复用”（用户选择永远优先），不会误覆盖用户。
 */
export function presetSelectionCameFromSessionCreate(sourceStack) {
  const stack = typeof sourceStack === "string" ? sourceStack : "";
  return stack.includes("dsh-api-session-controller");
}

function makeUserMessage(text) {
  return {
    id: randomUUID(),
    role: "user",
    content: [{ type: "text", text }],
    source: { kind: "user" },
  };
}

function makeAssistantMessage(text, provider, model) {
  return {
    id: randomUUID(),
    role: "assistant",
    content: [{ type: "text", text }],
    source: {
      kind: "model",
      provider: provider || name,
      model: model || name,
    },
  };
}

/** 集中报告所有预设里不被支持的系统提示词变量，供 UI / 外部 AI 自检。 */
function collectTemplateWarnings(doc) {
  const warnings = [];
  for (const preset of Object.values(doc?.presets || {})) {
    for (const entry of preset.entries || []) {
      if (entry.role !== "system" || entry.enabled === false) continue;
      const variables = core.findUnsupportedTemplateVariables(entry.text);
      if (variables.length > 0) warnings.push({ presetId: preset.id, variables });
    }
  }
  return warnings;
}

/**
 * 返回预设可安全挂载的工具清单（名称/说明优先官方中文文案）+
 * 运行中由其它插件提供的工具（只读展示，过滤掉 DSH 自带工具）。
 */
function collectAllTools(ctx) {
  let schemas = [];
  try {
    if (typeof ctx.tools?.getAll === "function") {
      schemas = ctx.tools.getAll() || [];
    } else if (typeof ctx.tools?.schemas === "function") {
      schemas = ctx.tools.schemas() || [];
    }
  } catch (error) {
    console.warn("[dsh-preset-editor] read runtime tool schemas failed:", error);
  }
  const runtimeTools = filterRuntimeTools(schemas);
  const filteredDshCount = new Set(
    schemas
      .map((schema) => (typeof schema?.name === "string" ? schema.name.trim() : ""))
      .filter((toolName) => toolName && DSH_BUILTIN_TOOL_NAMES.has(toolName)),
  ).size;
  return {
    tools: AVAILABLE_TOOLS.map((t) => ({
      id: t.id,
      name: t.name,
      category: t.category,
      description: t.description,
      isOfficial: true,
      defaultEnabled: t.defaultEnabled,
    })),
    runtimeTools,
    filteredDshCount,
  };
}

/**
 * 解析 @deepseek-ai/dsh-agent-preset 自带的 skills 目录。
 *
 * 官方 standard / ptc 预设通过 `skill-filesystem` 的 `customSkillDirs` 把该目录
 * 加入技能根，让预设可见 dsh-doc 等内置技能。自定义预设若省略它，技能列表会
 * 比官方预设少一批内置技能。这里优先按安装目录的兄弟包定位，再用 Node 解析兜底；
 * 解析不到时返回空数组，由 buildPresetPlugins 省略该配置，不影响预设挂载。
 */
function resolveBuiltinSkillDirs() {
  const installDir = process.env.DSH_INSTALL_DIR;
  if (!installDir) return [];
  const candidates = [path.join(path.dirname(installDir), "dsh-agent-preset", "skills")];
  try {
    const requireFromInstall = createRequire(path.join(installDir, "package.json"));
    const pkg = requireFromInstall.resolve("@deepseek-ai/dsh-agent-preset/package.json");
    candidates.push(path.join(path.dirname(pkg), "skills"));
  } catch {
    // 源检出或非常规布局下解析不到时，仍尝试兄弟包路径。
  }
  for (const dir of candidates) {
    try {
      if (fs.existsSync(dir)) return [dir];
    } catch {
      // 继续尝试下一个候选目录。
    }
  }
  return [];
}

/**
 * 宿主能力快照：用于生成与官方条件行对齐的预设行。
 * `profileContext` 由 profile-boot 在根上下文 provide（桌面 / CLI 都有；纯库环境可能没有），
 * 官方 standard 预设用它做 `@deepseek-ai/dsh-plugin-manager/tools` 的启用条件；
 * `cordisInspect` 由 cordis-host-runner 提供，`@deepseek-ai/dsh-tool-cordis` 依赖它。
 */
function environmentSnapshot(ctx) {
  let profileContext = false;
  let cordisInspect = false;
  let agentPresets = false;
  try {
    profileContext = ctx.get("profileContext") !== undefined;
  } catch {
    profileContext = false;
  }
  try {
    cordisInspect = ctx.get("cordisInspect") !== undefined;
  } catch {
    cordisInspect = false;
  }
  try {
    agentPresets = ctx.get("agentPresets") !== undefined;
  } catch {
    agentPresets = false;
  }
  return { profileContext, cordisInspect, agentPresets, builtinSkillDirs: resolveBuiltinSkillDirs() };
}

const PREVIEW_PRESET_ID_PREFIX = "dsh-pe-preview-";

function sharedPreviewState() {
  const key = "__dshPresetEditorPreviewState";
  const store = globalThis;
  if (!store[key]) {
    store[key] = { activeIds: new Set() };
  }
  return store[key];
}

function isPreviewPresetId(id) {
  return (
    typeof id === "string" &&
    (sharedPreviewState().activeIds.has(id) || id.startsWith(PREVIEW_PRESET_ID_PREFIX))
  );
}

/** 串行化临时预览挂载，避免并发预览互相干扰。 */
let previewChain = Promise.resolve();

function previewError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function classifySectionCategory(sectionName) {
  const s = String(sectionName || "");
  if (s === "harness:identity") return "identity";
  if (s.startsWith("deployment:persona-")) return "persona";
  if (s.startsWith("behavior:")) return "behavior";
  if (s.startsWith("preset-team:") || s.startsWith("team:")) return "team";
  if (s.startsWith("tool:") || s.startsWith("tools:")) return "tool";
  return "host";
}

async function resolvePreviewModelSelection(ctx, preset) {
  if (preset?.model?.provider && preset?.model?.model) {
    return {
      provider: preset.model.provider,
      model: preset.model.model,
      ...(preset.model.reasoningEffort ? { reasoningEffort: preset.model.reasoningEffort } : {}),
      source: "preset",
    };
  }
  try {
    const modelController = ctx.get?.("modelController");
    const sessionController = ctx.get?.("sessionController");
    let catalog = null;
    if (typeof modelController?.catalog === "function") {
      catalog = await modelController.catalog();
    } else if (typeof sessionController?.modelCatalog === "function") {
      catalog = await sessionController.modelCatalog();
    }
    const def = catalog?.default;
    if (def?.provider && def?.model) {
      return {
        provider: String(def.provider),
        model: String(def.model),
        ...(def.reasoningEffort ? { reasoningEffort: String(def.reasoningEffort) } : {}),
        source: "global-default",
      };
    }
  } catch {
    // 目录服务不可用时回退占位变量
  }
  return {
    provider: "<provider>",
    model: "<model>",
    source: "placeholder",
  };
}

function buildRuntimeDynamicNotes(preset) {
  const enabledTools = new Set(Array.isArray(preset?.enabledTools) ? preset.enabledTools : []);
  const notes = [
    {
      name: "runtime-context",
      label: "会话运行时上下文",
      detail: "工作目录、执行宿主、沙箱模式与审批策略会在实际会话启动时由 DSH 作为独立上下文快照动态注入。",
    },
    {
      name: "agent-instructions",
      label: "项目与用户 AGENTS.md",
      detail: "若工作目录或用户主目录存在 AGENTS.md / CLAUDE.md 等指令文件，将在首步按需读取并追加。",
    },
  ];
  if (enabledTools.has("time-context")) {
    notes.push({
      name: "time-context",
      label: "时间感知上下文",
      detail: "每步准备时会追加当前时间、浏览器时区及距上一条消息的时长。",
    });
  }
  if (preset?.removeFileReference !== true) {
    notes.push({
      name: "context:file-reference",
      label: "@ 文件引用说明",
      detail: "桌面端/Web 端 Host 会在会话创建时把该说明注入 agent.ctx；如需关闭，可开启「移除 @ 文件引用解析指导」开关。",
    });
  }
  if (enabledTools.has("tool-skill")) {
    notes.push({
      name: "tool-skill",
      label: "可用技能摘要",
      detail: "实际会话会扫描项目目录、用户目录与内置技能目录并注入可用技能列表。",
    });
  }
  if (enabledTools.has("plan-mode")) {
    notes.push({
      name: "plan:policy",
      label: "计划模式规则",
      detail: "plan:policy 段仅在会话切入 Plan Mode 时动态激活，普通执行模式为空。",
    });
  }
  if (core.isPresetTeamEnabled(preset)) {
    if (preset?.team?.autoEnableBoard !== false) {
      notes.push({
        name: "team:policy",
        label: "共享任务板策略与工具",
        detail: "根会话启动时将自动开启共享任务板，届时 team:policy 与 team_task_* 工具动态激活。",
      });
    }
    const membersWithPrompt = (preset?.team?.members || []).filter(
      (m) => typeof m?.systemPrompt === "string" && m.systemPrompt.trim().length > 0,
    );
    if (membersWithPrompt.length > 0) {
      const names = membersWithPrompt.map((m) => m.name).join("、");
      notes.push({
        name: "preset-team:member-prompt",
        label: "团队成员内联提示词",
        detail: `成员 ${names} 的内联专属系统提示词仅在拉起对应子 Agent 时隔离注入该子实例，不会拼入当前预设自身的系统提示词。`,
      });
    }
  }
  return notes;
}

/**
 * 预览自定义预设 / 子 Agent 预设的最终系统提示词拼接与请求级上下文预填充。
 * 官方内置预设（standard / chat / ptc / minimal / cordis）会被拒绝。
 */
export async function previewPresetContext(ctx, registry, rawPreset) {
  if (!rawPreset || typeof rawPreset !== "object" || Array.isArray(rawPreset)) {
    throw previewError("缺少有效的 preset 对象", 400);
  }

  const warnings = [];
  const rawId = typeof rawPreset.id === "string" ? rawPreset.id.trim() : "";
  const isDraftId = rawId.length === 0;
  let validatedId = "draft-preview";

  if (!isDraftId) {
    try {
      validatedId = core.validatePresetId(rawId);
    } catch (error) {
      throw previewError(String(error?.message || error), 400);
    }
    if (core.RESERVED_PRESET_IDS.has(validatedId)) {
      throw previewError("上下文预览仅支持自定义预设与子 Agent 预设，不支持官方内置预设", 400);
    }
  }

  // 编辑草稿中可能存在尚未填完的团队成员，预览时跳过无效草稿成员并给出警告
  const sanitizedInput = { ...rawPreset, id: validatedId };
  if (rawPreset.team && typeof rawPreset.team === "object" && !Array.isArray(rawPreset.team)) {
    const rawMembers = Array.isArray(rawPreset.team.members) ? rawPreset.team.members : [];
    const validMembers = [];
    const seenMemberNames = new Set();
    for (let i = 0; i < rawMembers.length; i += 1) {
      try {
        const m = core.normalizeTeamMember(rawMembers[i], i);
        if (seenMemberNames.has(m.name)) {
          warnings.push(`预览已跳过重复的团队成员「${m.name}」`);
          continue;
        }
        seenMemberNames.add(m.name);
        validMembers.push(m);
      } catch (error) {
        warnings.push(`预览已跳过未填完的团队成员 #${i + 1}：${String(error?.message || error)}`);
      }
    }
    sanitizedInput.team = { ...rawPreset.team, members: validMembers };
  }

  let norm;
  try {
    norm = core.normalizePreset(sanitizedInput, "draft-preview");
    core.assertSupportedTemplateVariables(norm);
  } catch (error) {
    throw previewError(String(error?.message || error), 400);
  }

  const resolvedModel = await resolvePreviewModelSelection(ctx, norm);
  const modelSelection = {
    provider: resolvedModel.provider,
    model: resolvedModel.model,
    ...(resolvedModel.reasoningEffort ? { reasoningEffort: resolvedModel.reasoningEffort } : {}),
  };

  const prefillMessages = core.prefillEntriesOf(norm);
  const runtimeDynamicNotes = buildRuntimeDynamicNotes(norm);
  const systemPrompt = ctx.get?.("systemPrompt") || ctx.systemPrompt;
  const agentPresets = ctx.get?.("agentPresets") || ctx.agentPresets;
  const canLiveAssemble =
    typeof systemPrompt?.assemble === "function" && typeof agentPresets?.acquireScope === "function";

  let mode = "fallback";
  let usedCachedScope = false;
  let effectiveVariables = {
    provider: modelSelection.provider,
    model: modelSelection.model,
  };
  let sections = [];
  let contexts = [];
  let tools = [];

  if (canLiveAssemble) {
    const doc = core.loadPresetsDoc();
    const liveEnv = {
      ...environmentSnapshot(ctx),
      findPresetModel: (presetId) => core.findPresetModelBinding(doc, presetId),
    };
    const normalPlugins = core.buildPresetPlugins(norm, liveEnv);
    const normalSignature = JSON.stringify(normalPlugins);
    let assembly;

    if (
      !isDraftId &&
      registry?.owns?.(norm.id) &&
      !registry?.failures?.has?.(norm.id) &&
      registry?.pluginSignature?.(norm.id) === normalSignature
    ) {
      const lease = await agentPresets.acquireScope(norm.id);
      try {
        assembly = await systemPrompt.assemble({ scope: lease.key, modelSelection });
        usedCachedScope = true;
      } finally {
        await lease?.[Symbol.asyncDispose]?.();
      }
    } else {
      const runTemp = async () => {
        const tempId = `${PREVIEW_PRESET_ID_PREFIX}${randomUUID().slice(0, 8)}`;
        const activeIds = sharedPreviewState().activeIds;
        activeIds.add(tempId);
        const previewPlugins = core.buildPresetPlugins(norm, { ...liveEnv, previewOnly: true });
        let unregister = null;
        let lease = null;
        try {
          unregister = await agentPresets.register({
            id: tempId,
            name: norm.name,
            order: 999999,
            plugins: previewPlugins,
          });
          if (typeof agentPresets.resolve === "function") {
            const resolved = await agentPresets.resolve(tempId);
            if (resolved?.broken) {
              throw previewError(`临时预览挂载失败：${resolved.broken}`, 400);
            }
          }
          lease = await agentPresets.acquireScope(tempId);
          return await systemPrompt.assemble({ scope: lease.key, modelSelection });
        } finally {
          try {
            await lease?.[Symbol.asyncDispose]?.();
          } catch {}
          try {
            await unregister?.();
          } catch {}
          activeIds.delete(tempId);
        }
      };

      const job = previewChain.then(runTemp);
      previewChain = job.then(
        () => undefined,
        () => undefined,
      );
      assembly = await job;
    }

    mode = "live";
    if (assembly?.variables && typeof assembly.variables === "object") {
      effectiveVariables = { ...effectiveVariables };
      for (const [k, v] of Object.entries(assembly.variables)) {
        if (v !== undefined) effectiveVariables[k] = v;
      }
    }

    const rawSections = Array.isArray(assembly?.sections) ? assembly.sections : [];
    for (const sec of rawSections) {
      if (!sec || sec.retire === true) continue;
      const rawText = String(sec.text ?? "");
      let renderedText = rawText;
      if (sec.interpolate !== false) {
        try {
          renderedText = core.interpolatePromptText(rawText, effectiveVariables, sec.name);
        } catch (error) {
          throw previewError(String(error?.message || error), 400);
        }
      }
      const trimmed = renderedText.trim();
      sections.push({
        name: sec.name,
        order: sec.order,
        text: trimmed,
        active: trimmed.length > 0,
        charCount: trimmed.length,
        category: classifySectionCategory(sec.name),
      });
    }

    const rawContexts = Array.isArray(assembly?.contexts) ? assembly.contexts : [];
    for (const c of rawContexts) {
      if (!c) continue;
      const rawText = String(c.text ?? "");
      let renderedText = rawText;
      if (c.interpolate !== false) {
        try {
          renderedText = core.interpolatePromptText(rawText, effectiveVariables, c.name);
        } catch {
          renderedText = rawText;
        }
      }
      const trimmed = renderedText.trim();
      if (!trimmed) continue;
      contexts.push({
        name: c.name,
        text: trimmed,
        charCount: trimmed.length,
      });
    }

    tools = (Array.isArray(assembly?.tools) ? assembly.tools : []).map((t) => ({
      name: String(t?.name || ""),
      description: typeof t?.description === "string" ? t.description : "",
    }));
  } else {
    warnings.push(
      "当前环境未检测到实时 DSH systemPrompt 服务，已降级为静态预览（未展开各工具的系统提示词指导段）。",
    );
    const identityText =
      norm.removeHarnessIdentity === true
        ? ""
        : "You are an AI agent powered by DeepSeek Harness.";
    sections.push({
      name: "harness:identity",
      order: -1000,
      text: identityText,
      active: identityText.length > 0,
      charCount: identityText.length,
      category: "identity",
    });
    const sysRaw = core.systemTextOf(norm);
    if (sysRaw) {
      let renderedPersona;
      try {
        renderedPersona = core.interpolatePromptText(
          sysRaw,
          effectiveVariables,
          "deployment:persona-prefix",
        );
      } catch (error) {
        throw previewError(String(error?.message || error), 400);
      }
      const trimmedPersona = renderedPersona.trim();
      sections.push({
        name: "deployment:persona-prefix",
        order: 0,
        text: trimmedPersona,
        active: trimmedPersona.length > 0,
        charCount: trimmedPersona.length,
        category: "persona",
      });
    } else {
      const defaultPersonaText =
        norm.removeDefaultPersona === true
          ? ""
          : core.interpolatePromptText(
              "You are a coding agent powered by the {{model}} model.",
              effectiveVariables,
              "deployment:persona-prefix",
            );
      sections.push({
        name: "deployment:persona-prefix",
        order: 0,
        text: defaultPersonaText,
        active: defaultPersonaText.length > 0,
        charCount: defaultPersonaText.length,
        category: "persona",
      });
    }
    const progressText =
      norm.removeProgressUpdates === true
        ? ""
        : "Send the user a 1–2 sentence update before starting and at natural checkpoints so they can follow along. Say what you just found or finished, and what you're doing next.";
    sections.push({
      name: "behavior:progress-updates",
      order: 100,
      text: progressText,
      active: progressText.length > 0,
      charCount: progressText.length,
      category: "behavior",
    });
    const fileRefText =
      norm.removeFileReference === true
        ? ""
        : "Tokens prefixed with @ are paths the user explicitly referenced. Relative paths resolve from the workspace root; absolute paths identify files or directories on the host.";
    sections.push({
      name: "context:file-reference",
      order: 900,
      text: fileRefText,
      active: fileRefText.length > 0,
      charCount: fileRefText.length,
      category: "host",
    });
    const deliverableText =
      norm.removeDeliverableFileReferences === true
        ? ""
        : "Prefer showing the primary results within your final response alongside a brief explanation. Outside commands, configuration expressions, and code blocks, link every mention of an existing file to its absolute path.";
    sections.push({
      name: "ui:deliverable-file-references",
      order: 9000,
      text: deliverableText,
      active: deliverableText.length > 0,
      charCount: deliverableText.length,
      category: "host",
    });
    const sourceText =
      norm.removeHarnessSource === true
        ? ""
        : "The runtime context names the DeepSeek Harness implementation checkout.";
    sections.push({
      name: "harness:source",
      order: 10000,
      text: sourceText,
      active: sourceText.length > 0,
      charCount: sourceText.length,
      category: "host",
    });
    const webSurfaceText =
      norm.removeWebSurface === true
        ? ""
        : "You are interacting with the user through the DeepSeek Harness Web GUI whose URL the runtime context names.";
    sections.push({
      name: "app:web-surface",
      order: 10100,
      text: webSurfaceText,
      active: webSurfaceText.length > 0,
      charCount: webSurfaceText.length,
      category: "host",
    });
  }

  const systemPromptText = sections
    .filter((s) => s.active)
    .map((s) => s.text)
    .join("\n\n");

  const sectionActive = (sectionName) =>
    Boolean(sections.find((s) => s.name === sectionName)?.active);

  const harnessIdentityActive = sectionActive("harness:identity");
  const defaultPersonaActive = sectionActive("deployment:persona-prefix");
  const progressUpdatesActive = sectionActive("behavior:progress-updates");
  const fileReferenceActive = sectionActive("context:file-reference");
  const deliverableFileReferencesActive = sectionActive("ui:deliverable-file-references");
  const harnessSourceActive = sectionActive("harness:source");
  const webSurfaceActive = sectionActive("app:web-surface");

  const assembledMessages = [];
  if (systemPromptText) {
    assembledMessages.push({
      role: "system",
      label: "最终系统提示词（合并拼接）",
      text: systemPromptText,
      charCount: systemPromptText.length,
    });
  }
  prefillMessages.forEach((m, index) => {
    assembledMessages.push({
      role: m.role,
      label: `上下文预填充 #${index + 1}（${m.role}，请求级注入）`,
      text: m.text,
      charCount: m.charCount,
    });
  });

  const prefillChars = prefillMessages.reduce((sum, m) => sum + m.charCount, 0);
  const activeSectionCount = sections.filter((s) => s.active).length;

  return {
    ok: true,
    mode,
    usedCachedScope,
    preset: {
      id: isDraftId ? "" : norm.id,
      name: norm.name,
      subagentOnly: norm.subagentOnly === true,
      removeHarnessIdentity: norm.removeHarnessIdentity === true,
      removeDefaultPersona: norm.removeDefaultPersona === true,
      removeProgressUpdates: norm.removeProgressUpdates === true,
      removeFileReference: norm.removeFileReference === true,
      removeDeliverableFileReferences: norm.removeDeliverableFileReferences === true,
      removeHarnessSource: norm.removeHarnessSource === true,
      removeWebSurface: norm.removeWebSurface === true,
    },
    resolvedModel,
    variables: effectiveVariables,
    builtinFilters: {
      removeHarnessIdentity: norm.removeHarnessIdentity === true,
      removeDefaultPersona: norm.removeDefaultPersona === true,
      removeProgressUpdates: norm.removeProgressUpdates === true,
      removeFileReference: norm.removeFileReference === true,
      removeDeliverableFileReferences: norm.removeDeliverableFileReferences === true,
      removeHarnessSource: norm.removeHarnessSource === true,
      removeWebSurface: norm.removeWebSurface === true,
    },
    harnessIdentityRemoved: norm.removeHarnessIdentity === true,
    harnessIdentityActive,
    defaultPersonaRemoved: norm.removeDefaultPersona === true,
    defaultPersonaActive,
    progressUpdatesRemoved: norm.removeProgressUpdates === true,
    progressUpdatesActive,
    fileReferenceRemoved: norm.removeFileReference === true,
    fileReferenceActive,
    deliverableFileReferencesRemoved: norm.removeDeliverableFileReferences === true,
    deliverableFileReferencesActive,
    harnessSourceRemoved: norm.removeHarnessSource === true,
    harnessSourceActive,
    webSurfaceRemoved: norm.removeWebSurface === true,
    webSurfaceActive,
    sections,
    systemPromptText,
    prefillMessages,
    assembledMessages,
    contexts,
    tools,
    runtimeDynamicNotes,
    warnings,
    stats: {
      systemChars: systemPromptText.length,
      sectionCount: sections.length,
      activeSectionCount,
      prefillCount: prefillMessages.length,
      prefillChars,
      toolCount: tools.length,
      totalChars: systemPromptText.length + prefillChars,
    },
  };
}

/**
 * 预设注册表管理：把编辑器中的预设同步为官方 Agent 预设声明。
 */
function createRegistry(ctx) {
  const disposers = new Map(); // presetId -> dispose()
  const failures = new Map(); // presetId -> message
  const signatures = new Map(); // presetId -> 已挂载声明的签名
  const pluginSignatures = new Map(); // presetId -> 已挂载 plugins 数组的签名
  let latest = { version: core.DOC_VERSION, presets: {} };
  let chain = Promise.resolve();
  let disposed = false;
  /** 最近一次同步里因模板变量非法而被拒绝挂载的预设：[{ presetId, error }] */
  let templateWarnings = [];

  function owns(presetId) {
    return typeof presetId === "string" && disposers.has(presetId);
  }

  function preset(presetId) {
    return owns(presetId) ? latest.presets[presetId] : undefined;
  }

  function presetIdOf(agent) {
    try {
      const agentPresets = ctx.get("agentPresets");
      if (!agentPresets || !agent) return undefined;
      return agentPresets.composedPreset(agent.ctx);
    } catch {
      return undefined;
    }
  }

  async function registerOne(definition) {
    const existing = disposers.get(definition.id);
    if (existing) {
      disposers.delete(definition.id);
      try {
        await existing();
      } catch {}
    }
    try {
      const dispose = await ctx.agentPresets.register(definition);
      disposers.set(definition.id, dispose);
      failures.delete(definition.id);
      return true;
    } catch (error) {
      failures.set(definition.id, String(error?.message || error));
      console.warn(`[dsh-preset-editor] register preset ${definition.id} failed:`, error);
      return false;
    }
  }

  function sync() {
    const run = chain.then(async () => {
      if (disposed) return latest;
      // 存储文件损坏（例如 AI 写到一半）时保留上一次的注册结果，绝不因解析失败而清空预设
      if (core.storeStatus() === "corrupt") {
        console.warn(
          "[dsh-preset-editor] preset store is unparsable; keeping the previous registrations",
        );
        return latest;
      }

      const doc = core.loadPresetsDoc();
      latest = doc;

      for (const id of [...disposers.keys()]) {
        if (!doc.presets[id]) {
          const dispose = disposers.get(id);
          disposers.delete(id);
          failures.delete(id);
          signatures.delete(id);
          pluginSignatures.delete(id);
          try {
            await dispose();
          } catch {}
        }
      }

      // 只对「内容真的变了」的预设重新挂载：存储文件被外部触碰（编辑器保存、AI 直接写入、
      // 文件监听触发）时不必要地重挂所有预设树。
      const env = {
        ...environmentSnapshot(ctx),
        findPresetModel: (presetId) => core.findPresetModelBinding(doc, presetId),
      };
      templateWarnings = [];
      for (const preset of Object.values(doc.presets)) {
        if (disposed) break;
        // 外部直接改写存储文件（AI 生成、手工编辑）时绕过了 HTTP 层的校验：
        // 含不支持的模板变量会让 DSH 组装提示词时抛错、整个预设不可用。
        // 这里跳过并记录，同时保留旧注册，避免把坏的声明挂上去。
        try {
          core.assertSupportedTemplateVariables(preset);
        } catch (error) {
          const message = String(error?.message || error);
          const signature = "invalid:" + message;
          if (signatures.get(preset.id) === signature && disposers.has(preset.id)) {
            templateWarnings.push({ presetId: preset.id, error: message });
            continue;
          }
          // 内容同样坏：已注册的旧版本保留；从未注册成功的就记失败诊断。
          if (!disposers.has(preset.id)) failures.set(preset.id, message);
          signatures.set(preset.id, signature);
          templateWarnings.push({ presetId: preset.id, error: message });
          console.warn(
            `[dsh-preset-editor] preset ${preset.id} 含不支持的模板变量，已拒绝挂载新版本:`,
            message,
          );
          continue;
        }
        const definition = core.toPresetDefinition(preset, env);
        const signature = JSON.stringify(definition);
        if (disposers.has(preset.id) && signatures.get(preset.id) === signature) continue;
        if (await registerOne(definition)) {
          signatures.set(preset.id, signature);
          pluginSignatures.set(preset.id, JSON.stringify(definition.plugins));
        } else {
          signatures.delete(preset.id);
          pluginSignatures.delete(preset.id);
        }
      }
      return doc;
    });
    chain = run.catch(() => {});
    return run;
  }

  /**
   * 插件卸载 / HMR 重载时的清理：先停掉后续同步，再注销本插件注册过的所有官方预设。
   * 0.2.2 的插件页支持热更新与启用/禁用；不注销会留下 "Duplicate agent preset" 与
   * 重复 HTTP 路由，导致重载后的新实例无法挂载。
   */
  async function dispose() {
    disposed = true;
    await chain.catch(() => {});
    const pending = [...disposers.entries()];
    disposers.clear();
    failures.clear();
    signatures.clear();
    pluginSignatures.clear();
    for (const [id, disposeOne] of pending) {
      try {
        await disposeOne();
      } catch (error) {
        console.warn(`[dsh-preset-editor] unregister preset ${id} failed:`, error);
      }
    }
  }

  /** 上报每个预设的挂载诊断（官方 resolve() 会返回 broken 原因）。 */
  async function report() {
    const out = [];
    for (const id of disposers.keys()) {
      let error;
      try {
        const resolved = await ctx.agentPresets.resolve(id);
        error = resolved?.broken;
      } catch (e) {
        error = String(e?.message || e);
      }
      out.push({ id, ok: !error, ...(error ? { error } : {}) });
    }
    for (const [id, message] of failures) {
      out.push({ id, ok: false, error: message });
    }
    return out;
  }

  return {
    sync,
    report,
    dispose,
    owns,
    preset,
    presetIdOf,
    pluginSignature: (id) => pluginSignatures.get(id),
    disposers,
    failures,
    templateWarnings: () => templateWarnings,
  };
}

/**
 * 运行时注入引擎，只对本插件注册的预设生效。
 *
 * 关键：**每一次**主模型调用都把预设的 user / assistant 条目紧跟前导 system 消息之后注入。
 *
 * 为什么必须每次注入、而不是"会话开头种一次"：
 * DSH 的压缩（compaction）会把「最旧的一段表层历史」替换成一条摘要 user 消息，
 * 只逐字保留近期约 16% 的历史。凡是进入会话日志的内容，早晚都会被压缩掉；
 * 而 system 条目走的是 persona → 系统提示词，官方明确「压缩绝不缩减系统提示词」。
 * 因此 user / assistant 条目只能走请求级注入：不进日志、不受压缩影响，每次请求都在场。
 *
 * 为什么必须插在所有前导 `role === "system"` 消息**之后**，而不是最前面：
 * 1. `dsh-llm-pi-ai` 的 `splitSystemPrompt()` 只提取开头的连续 `system` 消息；如果把 `user`/`assistant`
 *    预填充抢在前面，`systemPrompt` 会变成 `undefined`，整个 `system` 人格会被降级成中间消息。
 * 2. `dsh-llm-deepseek` 在历史消息后遇到 `system` 时会转成 `systemUpdates`；若预填充以 `assistant`
 *    结尾，`flushSystemUpdates()` 会直接抛出 `UNSUPPORTED_CONTENT`。
 * 3. 压缩后的表层消息以 `[system, <compacted-summary> user, ...]` 开头，把预填充放在前导 `system`
 *    之后可确保压缩前后始终紧邻系统提示词之后、摘要/对话历史之前。
 *
 * 0.2.2-rc.1+ 的 llm/stream 仍是 waterfall，但 agent-loop 构造的请求对象是 deep-frozen 的，
 * 官方约定“listener 只读、不改写原请求”。本实现严格遵守：从不修改 options，
 * 而是用 { ...options, messages: [...] } 构造新请求后调用 ctx.llm.stream(newOptions)。
 * 重入由 inFlight 这个 WeakSet 精确识别（新对象只会在本函数里加进去一次）。
 */
function installInjectors(ctx, registry) {
  const inFlight = new WeakSet();
  const injectedIds = new Map(); // sessionId -> Set<messageId>
  const MAX_TRACKED_SESSIONS = 200;

  ctx.on("llm/stream", (options, next) => {
    // 重入保护：我们自己发起的这次流不能再被本监听器处理一次
    if (inFlight.has(options)) return next();
    // 只处理主对话请求，跳过压缩摘要 / 会话标题这类内部调用
    if (options?.purpose !== undefined) return next();

    try {
      const sessionId = options?.sessionId;
      const agent = sessionId ? ctx.agents?.get?.(sessionId) : undefined;
      const presetId = registry.presetIdOf(agent);
      if (!registry.owns(presetId)) return next();

      const preset = registry.preset(presetId);
      // 按条目原始顺序构造假消息；system 条目由 persona 承担，此处不重复注入
      const fakes = core.prefillEntriesOf(preset).map((entry) =>
        entry.role === "user"
          ? makeUserMessage(entry.text)
          : makeAssistantMessage(entry.text, options.provider, options.model),
      );
      if (fakes.length === 0) return next();

      // 同一会话内，上一次注入过的假消息不再重复叠加
      const previous = injectedIds.get(sessionId) || new Set();
      const source = (options.messages || []).filter((m) => !previous.has(m?.id));
      injectedIds.set(sessionId, new Set(fakes.map((m) => m.id)));
      if (injectedIds.size > MAX_TRACKED_SESSIONS) {
        for (const key of injectedIds.keys()) {
          if (injectedIds.size <= MAX_TRACKED_SESSIONS) break;
          if (key !== sessionId) injectedIds.delete(key);
        }
      }

      // 保留所有前导 system 消息在最前面，将 user/assistant 预填充紧跟其后插入。
      let leadingSystemEnd = 0;
      while (leadingSystemEnd < source.length && source[leadingSystemEnd]?.role === "system") {
        leadingSystemEnd += 1;
      }
      const messages = [
        ...source.slice(0, leadingSystemEnd),
        ...fakes,
        ...source.slice(leadingSystemEnd),
      ];

      const mutableOptions = { ...options, messages };
      inFlight.add(mutableOptions);
      return ctx.llm.stream(mutableOptions);
    } catch (error) {
      console.warn("[dsh-preset-editor] llm stream injection failed:", error);
      return next();
    }
  });
}

/**
 * 「按项目文件夹默认预设」运行时。
 *
 * 实现方式（DSH 0.2.2 官方扩展点）：
 * - 新会话创建时，宿主先把 SessionHeader.agentPreset 记为 DSH 官方默认预设
 *   （或调用方显式指定的预设），再挂载对应预设域；随后派发 serial 事件
 *   `agent/created`。此时会话仍是 blank（未开始第一轮），官方服务
 *   `agentPresets.select(agent, id)` 正是给 blank 会话换预设的合法入口。
 * - 因此在 `agent/created` 里按工作目录匹配规则，再调用 select()，等价于用户
 *   在「新会话」顶部手动选了该预设；DSH 会把选择记入会话日志。
 * - 只影响“默认选择”：如果会话已显式记录了一个不同于 DSH 默认值的预设，
 *   说明用户手选过，规则不覆盖。我们从不写 agent-preset-registry 的配置，
 *   官方默认预设保持原样。
 * - 子代理 / fork 派生会话（origin=subagent 或带 parentSession）继承父级组合，
 *   一律不动。
 */
function createProjectDefaultsRuntime(ctx, registry) {
  const MAX_LOG = 30;
  const appliedLog = [];
  const skippedLog = [];
  /** 正在做“预设切换后维护”的会话，避免同一批事件递归调度。 */
  const scheduled = new Set();
  // 跨热更新共享的信号表（见 sharedProjectDefaultsState）：热更新残留的旧实例
  // 可能占着包装标记，导致新实例的包装器跳过安装；共享表保证任何存活实例的
  // 包装器写入、任何存活实例的监听器都能读到。注意 inFlightCreates 必须经
  // shared 对象读写（不可解构为局部变量，否则多实例之间不同步）。
  const shared = sharedProjectDefaultsState();
  const recentCreateSessions = shared.recentCreateSessions;
  const recentCompletedCreates = shared.recentCompletedCreates;
  const lastAutoReapply = shared.lastAutoReapply;
  const autoAppliedModels = shared.autoAppliedModels;

  function markCreateForSession(sessionId) {
    if (typeof sessionId !== "string" || !sessionId) return;
    const now = Date.now();
    recentCreateSessions.set(sessionId, now + 8000);
    // 新一轮复用周期开始：之前的自动纠正记录失效
    lastAutoReapply.delete(sessionId);
    if (recentCreateSessions.size > 200) {
      for (const [key, expiry] of recentCreateSessions) {
        if (expiry <= now) recentCreateSessions.delete(key);
      }
    }
  }

  function consumeCreateMark(sessionId) {
    const expiry = recentCreateSessions.get(sessionId);
    if (expiry === undefined) return false;
    recentCreateSessions.delete(sessionId);
    return expiry > Date.now();
  }

  /** 消费一次“create 落点”标记（复用真实发生的那条会话）。 */
  function consumeCompletedCreate(sessionId) {
    const expiry = recentCompletedCreates.get(sessionId);
    if (expiry === undefined) return false;
    recentCompletedCreates.delete(sessionId);
    return expiry > Date.now();
  }

  /**
   * 等这次重置可能归属的 create 落定（宿主重置发生在 create 处理中，事件可能
   * 比返回先到）。只在“已有未落定调用”时等，最多等几秒；没有在途调用直接返回。
   * @returns {Promise<boolean>} 等到落定（或本来就没有在途调用）返回 true
   */
  function hasCompletedCreate(sessionId) {
    const expiry = recentCompletedCreates.get(sessionId);
    return expiry !== undefined && expiry > Date.now();
  }

  async function waitForCreateSettle(sessionId, timeoutMs = 4000) {
    const start = Date.now();
    for (;;) {
      if (hasCompletedCreate(sessionId)) return true;
      if (shared.inFlightCreates <= 0) return false;
      if (Date.now() - start > timeoutMs) return false;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  function push(list, entry) {
    list.unshift({ time: Date.now(), ...entry });
    if (list.length > MAX_LOG) list.length = MAX_LOG;
  }

  function recordSkip(reason, extra = {}) {
    push(skippedLog, { kind: "skipped", reason, ...extra });
  }

  function officialDefaultPreset() {
    try {
      return ctx.agentPresets?.defaultId ?? null;
    } catch {
      return null;
    }
  }

  /**
   * 预设能不能被本插件 select：
   * - 本插件注册的自定义预设：看是否注册成功且无挂载失败诊断；
   * - DSH 官方内置预设：用官方 resolve() 检查是否 broken / 不存在。
   */
  async function presetSelectable(presetId) {
    if (typeof presetId !== "string" || !presetId) return false;
    if (registry.owns(presetId)) return !registry.failures.has(presetId);
    try {
      const resolved = await ctx.agentPresets.resolve(presetId);
      return Boolean(resolved) && !resolved.broken;
    } catch {
      return false;
    }
  }

  function isRootSession(header) {
    return (
      Boolean(header) &&
      header.origin !== "subagent" &&
      !header.parentSession &&
      header.isSeeded !== true
    );
  }

  /** 与官方 select() 的 blank 判定一致：未开轮、lastTurn=0。 */
  function isBlank(session) {
    try {
      const boundary = ctx.agents.turnBoundaryOf(session);
      return Boolean(boundary) && boundary.openTurnStartSeq === null && boundary.lastTurn === 0;
    } catch {
      return false;
    }
  }

  /** 读取会话 projection 里已记录的模型选择（lastUsed 或 next）。 */
  function recordedModelSelection(session) {
    try {
      const projections = ctx.get("sessionProjections");
      if (!projections) return null;
      const snapshot =
        typeof projections.getProjections === "function"
          ? projections.getProjections(session, ["modelSelection"])
          : typeof projections.snapshot === "function"
          ? projections.snapshot(session, ["modelSelection"])
          : null;
      const value = snapshot?.values?.modelSelection;
      if (!value) return null;
      return value.next || value.lastUsed || null;
    } catch {
      return null;
    }
  }

  function sameModelSelection(left, right) {
    if (!left || !right) return false;
    return (
      left.provider === right.provider &&
      left.model === right.model &&
      (left.reasoningEffort ?? "") === (right.reasoningEffort ?? "")
    );
  }

  /** 会话是否已有“用户自己选”的模型（不是本插件自动写入的默认值）。 */
  function hasUserModelChoice(session) {
    const recorded = recordedModelSelection(session);
    if (!recorded) return false;
    const auto = autoAppliedModels.get(String(session.id));
    return !(auto && sameModelSelection(recorded, auto));
  }

  /**
   * 把预设绑定的默认模型写进会话（append `model/selection`，durable）。
   *
   * 语义：这只是“默认值”，是否尊重用户已有的选择由调用方决定：
   * - 会话创建/恢复时（respectUserModelChoice，默认）：会话已有记录的模型选择
   *   （用户以前选过，或恢复出来的旧选择）一律保留，只在完全没有记录时套用；
   * - 预设切换时（respectUserModelChoice: false）：切换预设是用户/规则最新的
   *   明确动作，直接套用新预设的绑定（“最后一次明确动作为准”）；用户随后手选
   *   模型会再次获胜，直到下一次切换预设。不存在永久锁定。
   * 模型必须仍能通过 llm.resolveCallConfig() 校验，否则跳过并记诊断。
   * 这里只写会话级选择，不改全局默认模型。
   */
  async function applyPresetModelBinding(agent, presetId, reason, opts = {}) {
    const respectUserModelChoice = opts.respectUserModelChoice !== false;
    try {
      const session = agent?.session;
      if (!session) return;
      let doc;
      try {
        doc = core.loadPresetsDoc();
      } catch {
        return;
      }
      // 官方内置预设没有自定义定义，模型绑定存在 doc.presetModels 映射里。
      const binding = core.findPresetModelBinding(doc, presetId);
      if (!binding) return;
      if (respectUserModelChoice && hasUserModelChoice(session)) return;
      const selection = {
        provider: binding.provider,
        model: binding.model,
        ...(binding.reasoningEffort ? { reasoningEffort: binding.reasoningEffort } : {}),
      };
      const recorded = recordedModelSelection(session);
      if (recorded && sameModelSelection(recorded, selection)) {
        autoAppliedModels.set(String(session.id), selection);
        return;
      }
      try {
        await ctx.llm.resolveCallConfig(selection);
      } catch (error) {
        recordSkip(`预设绑定的模型不可用，保留会话当前模型: ${String(error?.message || error)}`, {
          sessionId: String(session.id),
          cwd: session.header?.cwd ?? null,
          presetId,
          model: selection.provider + "/" + selection.model,
        });
        return;
      }
      if (typeof agent.model?.select !== "function") return;
      agent.model.select(selection);
      autoAppliedModels.set(String(session.id), selection);
      if (autoAppliedModels.size > 500) {
        // 简单防泄漏：超量后清掉最早的一半（只影响“默认值”判定，不影响会话记录）
        const keys = [...autoAppliedModels.keys()];
        for (const key of keys.slice(0, Math.floor(keys.length / 2))) autoAppliedModels.delete(key);
      }
      push(appliedLog, {
        kind: "model",
        reason,
        sessionId: String(session.id),
        cwd: session.header?.cwd ?? null,
        presetId,
        model:
          selection.provider +
          "/" +
          selection.model +
          (selection.reasoningEffort ? " (" + selection.reasoningEffort + ")" : ""),
      });
    } catch (error) {
      console.warn("[dsh-preset-editor] apply preset model binding failed:", error);
    }
  }

  // 会话销毁时清理“自动默认模型”记录
  ctx.on("agent/disposed", ({ agent }) => {
    try {
      if (agent?.id !== undefined) {
        autoAppliedModels.delete(String(agent.id));
        recentCompletedCreates.delete(String(agent.id));
      }
    } catch {}
  });

  /**
   * 给 sessionController.create() 包一层，记录复用 blank 会话的证据。
   * 只做标记读取，不改请求/返回值；插件卸载时还原原方法。
   * - 请求带 sessionId：直接给该会话打标记（显式复用）；
   * - 返回值带 sessionId：记录本次创建/复用的实际落点（UI 传 workspaceId
   *   复用时请求里没有 sessionId，只能靠返回值识别；事件可能比返回先到，
   *   兜底里会等未落定的 create 落定后再按落点判定）。
   */
  try {
    const controller = ctx.get("sessionController");
    if (controller && typeof controller.create === "function" && !controller.__dshPresetEditorCreateWrapped) {
      const original = controller.create.bind(controller);
      const wrapped = function (request) {
        let hasExplicitPreset = false;
        try {
          if (request && typeof request.sessionId === "string" && request.sessionId) {
            markCreateForSession(request.sessionId);
          }
          hasExplicitPreset = Boolean(
            request && typeof request.agentPreset === "string" && request.agentPreset,
          );
        } catch {}
        shared.inFlightCreates += 1;
        let result;
        try {
          result = original(request);
        } catch (error) {
          shared.inFlightCreates -= 1;
          throw error;
        }
        try {
          Promise.resolve(result).then(
            (res) => {
              shared.inFlightCreates -= 1;
              try {
                const sid = res && typeof res.sessionId === "string" ? res.sessionId : null;
                if (sid && !hasExplicitPreset) {
                  recentCompletedCreates.set(sid, Date.now() + 8000);
                  // 新一轮创建/复用落到该会话：之前的自动纠正记录失效
                  lastAutoReapply.delete(sid);
                  if (recentCompletedCreates.size > 200) {
                    const now = Date.now();
                    for (const [key, expiry] of recentCompletedCreates) {
                      if (expiry <= now) recentCompletedCreates.delete(key);
                    }
                  }
                  // 落定后对账：复用已有 blank 可能静默（无事件），这里只填补
                  // “仍是官方默认”的情况，用户显式选过的非默认预设一律不动。
                  queueMicrotask(() => {
                    reconcileSessionAfterCreate(sid).catch(() => undefined);
                  });
                }
              } catch {}
            },
            () => {
              shared.inFlightCreates -= 1;
            },
          );
        } catch {
          shared.inFlightCreates -= 1;
        }
        return result;
      };
      controller.create = wrapped;
      controller.__dshPresetEditorCreateWrapped = true;
      ctx.effect(() => () => {
        try {
          if (controller.create === wrapped) {
            controller.create = original;
            delete controller.__dshPresetEditorCreateWrapped;
          }
        } catch {}
      });
    }
  } catch (error) {
    console.warn("[dsh-preset-editor] wrap sessionController.create failed:", error);
  }

  /**
   * create() 落定后的对账：复用已有 blank 会话时宿主可能完全静默
   * （当前已是官方默认，无需重置也就没有事件），导致目录规则一次都没参与。
   * 这里只做一件事：blank + 命中规则 + 当前仍是官方默认 → 套用规则预设。
   * 用户显式选过的非默认预设、已开轮的会话、调用方显式指定了预设的创建一律不动。
   */
  async function reconcileSessionAfterCreate(sessionId) {
    try {
      const agent = ctx.agents?.get?.(sessionId);
      const session = agent?.session;
      const header = session?.header;
      if (!session || !header) return;
      if (!isRootSession(header)) return;
      if (!isBlank(session)) return;
      let doc;
      try {
        doc = core.loadPresetsDoc();
      } catch {
        return;
      }
      const cwd = header.cwd;
      if (doc.projectDefaults?.enabled && typeof cwd === "string" && cwd.trim()) {
        const rule = core.findProjectRule(doc.projectDefaults, cwd);
        if (rule) {
          const fallback = officialDefaultPreset();
          if (fallback !== null) {
            let current = null;
            try {
              current = ctx.agentPresets.presetForSession(session);
            } catch {
              current = null;
            }
            if (typeof current === "string" && current && current === fallback && current !== rule.presetId) {
              if (!(await presetSelectable(rule.presetId))) {
                recordSkip("规则引用的预设不可用（未注册 / 挂载失败 / 不存在），回退 DSH 默认预设", {
                  sessionId: String(sessionId),
                  cwd,
                  ruleId: rule.id,
                  presetId: rule.presetId,
                });
              } else {
                // 复核一次再写，避免与并发的手选打架
                let latest = null;
                try {
                  latest = ctx.agentPresets.presetForSession(session);
                } catch {
                  latest = null;
                }
                if (latest === fallback) {
                  try {
                    const committed = await ctx.agentPresets.select(agent, rule.presetId);
                    push(appliedLog, {
                      kind: "applied",
                      reason: "新建/复用会话落定后按目录规则套用",
                      sessionId: String(sessionId),
                      cwd,
                      ruleId: rule.id,
                      presetId: typeof committed === "string" && committed ? committed : rule.presetId,
                      previousPreset: latest,
                    });
                  } catch (error) {
                    recordSkip(`应用预设失败，保留 DSH 默认预设: ${String(error?.message || error)}`, {
                      sessionId: String(sessionId),
                      cwd,
                      ruleId: rule.id,
                      presetId: rule.presetId,
                      currentPreset: latest,
                    });
                    return;
                  }
                }
              }
            }
          }
        }
      }
      let finalPreset = null;
      try {
        finalPreset = ctx.agentPresets.presetForSession(session);
      } catch {
        finalPreset = null;
      }
      if (typeof finalPreset === "string" && finalPreset) {
        await applyPresetModelBinding(agent, finalPreset, "新建/复用会话落定后套用预设默认模型");
      }
    } catch (error) {
      console.warn("[dsh-preset-editor] reconcile session after create failed:", error);
    }
  }

  async function applyForAgent(agent) {
    const session = agent?.session;
    const header = session?.header;
    if (!session || !header) return;
    if (!isRootSession(header)) return;
    if (!isBlank(session)) return;

    let doc;
    try {
      doc = core.loadPresetsDoc();
    } catch (error) {
      console.warn("[dsh-preset-editor] read store for project defaults failed:", error);
      return;
    }
    const projectDefaults = doc.projectDefaults;
    const cwd = header.cwd;

    // 1) 项目目录规则（功能开启、有 cwd、命中规则时才参与）
    if (projectDefaults?.enabled && typeof cwd === "string" && cwd.trim()) {
      const rule = core.findProjectRule(projectDefaults, cwd);
      if (rule) {
        const base = {
          sessionId: String(session.id),
          cwd,
          ruleId: rule.id,
          presetId: rule.presetId,
        };
        if (!(await presetSelectable(rule.presetId))) {
          recordSkip(
            "规则引用的预设不可用（未注册 / 挂载失败 / 不存在），回退 DSH 默认预设",
            base,
          );
        } else {
          let current = null;
          try {
            current = ctx.agentPresets.presetForSession(session);
          } catch {
            current = null;
          }
          const fallback = officialDefaultPreset();

          // 用户在新会话界面手选了另一个预设：尊重显式选择，规则不覆盖。
          if (
            typeof current === "string" &&
            current &&
            current !== rule.presetId &&
            fallback &&
            current !== fallback
          ) {
            recordSkip("会话已显式记录其他预设，尊重用户手选", {
              ...base,
              currentPreset: current,
            });
          } else if (current !== rule.presetId) {
            try {
              const committed = await ctx.agentPresets.select(agent, rule.presetId);
              push(appliedLog, {
                kind: "applied",
                ...base,
                presetId: typeof committed === "string" && committed ? committed : rule.presetId,
                previousPreset: typeof current === "string" ? current : null,
              });
            } catch (error) {
              recordSkip(`应用预设失败，保留 DSH 默认预设: ${String(error?.message || error)}`, {
                ...base,
                currentPreset: current ?? null,
              });
              console.warn("[dsh-preset-editor] apply project default preset failed:", error);
            }
          }
        }
      }
    }

    // 2) 当前预设绑定的默认模型（官方预设没有模型绑定，自定义预设才可能有）
    let currentPreset = null;
    try {
      currentPreset = ctx.agentPresets.presetForSession(session);
    } catch {
      currentPreset = null;
    }
    if (typeof currentPreset === "string" && currentPreset) {
      await applyPresetModelBinding(agent, currentPreset, "会话创建时套用预设默认模型");
    }
  }

  // serial 事件：创建流程会等待本监听器结束，因此客户端拿到的新会话状态
  // 已经是我们选好的预设（与用户手动点选同一条记录路径）。
  ctx.on("agent/created", ({ agent }) => applyForAgent(agent).catch(() => undefined));

  /**
   * 监听 `agent-preset/selected`，做两件事：
   *
   * 1) 兜底：blank 会话被“重置回官方默认”时按目录规则重新套用。
   *    场景：DSH 的 New Session 会优先复用同一个 workspace 里已存在的 blank 会话。
   *    复用一个「活着的」blank Agent 不会触发 agent/created；宿主会按请求/默认把它的
   *    预设改回官方默认（`select(default)`），于是目录规则刚选好的预设会被冲掉。
   *    只有新预设等于官方默认、会话仍是 blank、目录命中规则时才纠正；
   *    用户手选“另一个预设”不会命中，保持用户选择。
   *
   * 2) 预设切换（包括用户在新会话顶部手选）完成后，套用该预设绑定的默认模型；
   *    会话已有显式模型选择时不动。
   *
   * 我们自己 select 写入的事件：新预设等于规则值，第 1 步直接跳过，不会递归。
   */
  ctx.on("session/event", (session, event) => {
    try {
      if (!session || event?.type !== "agent-preset/selected") return;
      const header = session.header || {};
      if (!isRootSession(header)) return;
      const cwd = header.cwd;
      const hasCwd = typeof cwd === "string" && Boolean(cwd.trim());
      const sessionId = String(session.id);
      if (scheduled.has(sessionId)) return;
      const agent = ctx.agents?.get?.(session.id);
      if (!agent) return;
      scheduled.add(sessionId);
      // 判断这次“重置”是宿主复用 blank 会话引发的，还是用户自己手选官方默认。
      // 复用标记由包装过的 sessionController.create() 打（请求带 sessionId、
      // 或返回落点是该会话）；事件可能比 create 返回先到，兜底里还会等落定再看。
      // 调用栈判定是最后的兜底。用户手选（无任何 create 证据）一律尊重。
      const selectedNow =
        event && event.data && typeof event.data.agentPreset === "string"
          ? event.data.agentPreset
          : null;
      let fromSessionCreate = false;
      if (hasCwd && selectedNow !== null && selectedNow === officialDefaultPreset()) {
        // 刚被本插件自动纠正完、用户立刻手动选回官方默认 = 明确覆盖，一次就尊重。
        const reappliedAt = lastAutoReapply.get(sessionId);
        if (reappliedAt !== undefined && reappliedAt > Date.now() - 60000) {
          lastAutoReapply.delete(sessionId);
        } else {
          if (reappliedAt !== undefined) lastAutoReapply.delete(sessionId);
          // 快速预检：只有规则命中时才消费一次性的复用标记，避免浪费兜底信号。
          let ruleHit = false;
          try {
            const doc = core.loadPresetsDoc();
            const projectDefaults = doc?.projectDefaults;
            if (projectDefaults?.enabled) {
              const rule = core.findProjectRule(projectDefaults, cwd);
              ruleHit = Boolean(rule && selectedNow !== rule.presetId);
            }
          } catch {
            ruleHit = false;
          }
          if (ruleHit) {
            if (consumeCreateMark(sessionId) || consumeCompletedCreate(sessionId)) {
              fromSessionCreate = true;
            } else if (presetSelectionCameFromSessionCreate(new Error().stack)) {
              fromSessionCreate = true;
            }
          }
        }
      }
      // 延后到当前 append/事件派发之后，避免在写入会话日志的过程中再写一次。
      queueMicrotask(async () => {
        try {
          if (!isBlank(session)) return;
          const selected =
            typeof event?.data?.agentPreset === "string" ? event.data.agentPreset : null;

          // 1) 宿主复用 blank 会话导致的“重置回官方默认” -> 按目录规则纠正。
          //    用户自己手选官方默认（无任何 create 证据）一律尊重，不纠正。
          //    事件可能比 create 返回先到：没有即时证据时，等未落定的 create
          //    落定后再看一次落点（精确到会话，不会误伤别的会话）。
          if (hasCwd && selected !== null && selected === officialDefaultPreset()) {
            const doc = core.loadPresetsDoc();
            const projectDefaults = doc.projectDefaults;
            if (projectDefaults?.enabled) {
              const rule = core.findProjectRule(projectDefaults, cwd);
              if (rule && selected !== rule.presetId) {
                let hostDriven = fromSessionCreate;
                if (!hostDriven && (await waitForCreateSettle(sessionId))) {
                  hostDriven = consumeCompletedCreate(sessionId);
                }
                if (hostDriven && (await presetSelectable(rule.presetId))) {
                  const current = ctx.agentPresets.presetForSession(session);
                  if (current !== rule.presetId) {
                    try {
                      const committed = await ctx.agentPresets.select(agent, rule.presetId);
                      push(appliedLog, {
                        kind: "applied",
                        reason: "blank 会话被重置回官方默认，重新套用目录规则",
                        sessionId,
                        cwd,
                        ruleId: rule.id,
                        presetId:
                          typeof committed === "string" && committed ? committed : rule.presetId,
                        previousPreset: selected,
                      });
                      // 记下这次自动纠正：之后用户立刻手动选回官方默认 = 明确覆盖，一次就尊重。
                      try {
                        lastAutoReapply.set(sessionId, Date.now());
                        if (lastAutoReapply.size > 200) {
                          const now = Date.now();
                          for (const [key, ts] of lastAutoReapply) {
                            if (ts <= now - 60000) lastAutoReapply.delete(key);
                          }
                        }
                      } catch {}
                    } catch (error) {
                      recordSkip(
                        `重新套用目录规则失败，保留官方默认: ${String(error?.message || error)}`,
                        {
                          sessionId,
                          cwd,
                          ruleId: rule.id,
                          presetId: rule.presetId,
                          currentPreset: selected,
                        },
                      );
                      console.warn(
                        "[dsh-preset-editor] reapply project default preset failed:",
                        error,
                      );
                    }
                  }
                }
              }
            }
          }

          // 2) 当前预设的默认模型（用户/规则刚做的预设切换是最新明确动作，直接套用绑定）
          let currentPreset = null;
          try {
            currentPreset = ctx.agentPresets.presetForSession(session);
          } catch {
            currentPreset = null;
          }
          if (typeof currentPreset === "string" && currentPreset) {
            await applyPresetModelBinding(agent, currentPreset, "预设切换后套用预设默认模型", {
              respectUserModelChoice: false,
            });
          }
        } catch (error) {
          console.warn("[dsh-preset-editor] preset change maintenance failed:", error);
        } finally {
          scheduled.delete(sessionId);
        }
      });
    } catch {
      // 事件监听绝不能影响会话写入
    }
  });

  return { appliedLog, skippedLog, officialDefaultPreset, presetSelectable };
}

function installWebServer(ctx, registry, projectRuntime) {
  /** 当前宿主可选的预设清单：本插件注册的自定义预设 + DSH 官方内置预设。 */
  const collectPresetRoster = async () => {
    let rows = [];
    try {
      rows = await ctx.agentPresets.list();
    } catch (error) {
      console.warn("[dsh-preset-editor] list agent presets failed:", error);
    }
    let defaultId = null;
    try {
      defaultId = ctx.agentPresets.defaultId;
    } catch {
      defaultId = null;
    }
    let doc = null;
    try {
      doc = core.loadPresetsDoc();
    } catch {
      doc = null;
    }
    return rows
      .filter((row) => !isPreviewPresetId(row?.id))
      .map((row) => {
        const source = registry.owns(row.id) ? "custom" : "official";
        const label = source === "official" ? OFFICIAL_PRESET_LABELS[row.id] : undefined;
        const customDef = doc?.presets?.[row.id];
        return {
          id: row.id,
          name: row.name || row.id,
          displayName: label?.name || row.name || row.id,
          description: row.description || "",
          displayDescription: label?.description || row.description || "",
          order: Number.isFinite(row.order) ? row.order : null,
          broken: row.broken ?? null,
          isDefault: row.id === defaultId,
          source,
          subagentOnly: customDef?.subagentOnly === true,
          ...Object.fromEntries(
            core.BUILTIN_PROMPT_FILTER_KEYS.map((key) => [key, customDef?.[key] === true]),
          ),
        };
      })
      .map((row) => {
        // 附加默认模型绑定信息，供 UI 展示（官方预设也能绑定）
        let boundModel = null;
        try {
          boundModel = doc ? (core.findPresetModelBinding(doc, row.id) ?? null) : null;
        } catch {
          boundModel = null;
        }
        return { ...row, boundModel };
      })
      .sort((a, b) => {
        if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
        const ao = a.order ?? Infinity;
        const bo = b.order ?? Infinity;
        return ao - bo || a.id.localeCompare(b.id);
      });
  };

  /** 把 projectDefaults 规则与当前预设名册合并，供 UI 展示/编辑。 */
  const projectDefaultsInfo = (doc, roster = []) => {
    const projectDefaults = doc?.projectDefaults || { enabled: false, rules: [] };
    const rosterById = new Map(roster.map((row) => [row.id, row]));
    return {
      enabled: projectDefaults.enabled === true,
      rules: (projectDefaults.rules || []).map((rule) => {
        const customPreset = doc?.presets?.[rule.presetId];
        const rosterRow = rosterById.get(rule.presetId);
        const official = Boolean(rosterRow && !customPreset);
        return {
          ...rule,
          presetExists: Boolean(customPreset || rosterRow),
          presetSource: customPreset ? "custom" : official ? "official" : null,
          presetName: rosterRow?.displayName ?? customPreset?.name ?? null,
          presetBroken: rosterRow?.broken ?? null,
          presetRegistered: customPreset
            ? !registry.failures.has(rule.presetId)
            : Boolean(rosterRow && !rosterRow.broken),
          pathExists: (() => {
            try {
              return fs.existsSync(rule.path);
            } catch {
              return false;
            }
          })(),
        };
      }),
      officialDefaultPreset: projectRuntime.officialDefaultPreset(),
      officialDefaultName:
        rosterById.get(projectRuntime.officialDefaultPreset())?.name ?? null,
    };
  };

  const presetAvailability = (roster) => {
    const ids = new Set(roster.map((row) => row.id));
    let customDoc = null;
    try {
      customDoc = core.loadPresetsDoc();
    } catch {
      customDoc = null;
    }
    return (presetId) => ids.has(presetId) || Boolean(customDoc?.presets?.[presetId]);
  };

  ctx.inject(["webServer"], (host) => {
    host.effect(() => {
      // 0.2.2 的 WebServer.register 仍是 node 风格的 (req, res) handler，
      // 返回 disposer；统一收集起来，插件卸载时按注册逆序释放。
      // 单个路由注册失败（例如旧版本实例遗留的重复路由）不应拖垮整个插件。
      const disposers = [];
      const retryTimers = new Set();
      // 插件热更新时，新实例的注册可能早于旧实例的 dispose，导致“重复路由”抛错。
      // 这里短暂重试，避免一次更新后路由永久缺失（本次调试就踩到过）。
      const registerRoute = (route, attempt = 0) => {
        try {
          disposers.push(host.webServer.register(route));
          return true;
        } catch (error) {
          if (attempt < 6) {
            const timer = setTimeout(() => {
              retryTimers.delete(timer);
              registerRoute(route, attempt + 1);
            }, 120 * (attempt + 1));
            retryTimers.add(timer);
            return false;
          }
          console.warn(`[dsh-preset-editor] register route ${route?.path} failed:`, error);
          return false;
        }
      };

      const json = (res, status, payload) => {
        res.writeHead(status, {
          "cache-control": "no-store",
          "content-type": "application/json; charset=utf-8",
        });
        res.end(JSON.stringify(payload));
      };

      const readBody = async (req) => {
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          size += buf.length;
          if (size > 1024 * 1024) throw new Error("Payload too large");
          chunks.push(buf);
        }
        return JSON.parse(Buffer.concat(chunks).toString("utf8"));
      };

      // 1. GET: 读取所有预设与状态
      registerRoute({
        kind: "exact",
        path: "/dsh-preset-editor/state",
        handler: async (req, res) => {
          if (req.method !== "GET") {
            res.writeHead(405, { allow: "GET" });
            res.end();
            return;
          }
          try {
            const doc = core.loadPresetsDoc();
            const url = new URL(req.url || "", "http://localhost");
            const roster = await collectPresetRoster();
            const registrations =
              url.searchParams.get("diagnostics") === "1" ? await registry.report() : undefined;
            json(res, 200, {
              ok: true,
              build: BUILD,
              doc,
              storeStatus: core.storeStatus(),
              dshHome: core.findDshHome(),
              storePath: core.storePath(),
              legacyRootDir: core.legacyPresetsRootDir(),
              supportedVariables: core.SUPPORTED_TEMPLATE_VARIABLES,
              templateWarnings: collectTemplateWarnings(doc),
              // 被跳过、但仍原样保留在存储文件里的损坏条目（供 UI 显式清理）
              invalidPresets: Array.isArray(doc.invalidPresets) ? doc.invalidPresets : [],
              // 外部改写存储文件导致挂载被拒的预设（模板变量非法等）
              registrationWarnings: registry.templateWarnings(),
              registered: [...registry.disposers.keys()],
              presetRoster: roster,
              subagentModelGuide: doc.subagentModelGuide || "",
              subagentModelSelection: probeSubagentModelSelection(ctx),
              projectDefaultsInfo: projectDefaultsInfo(doc, roster),
              projectRuntime: {
                applied: projectRuntime.appliedLog,
                skipped: projectRuntime.skippedLog,
              },
              ...(registrations ? { registrations } : {}),
            });
          } catch (e) {
            json(res, 500, { ok: false, error: String(e) });
          }
        },
      });

      // 2. GET: 读取所有可用工具列表
      registerRoute({
        kind: "exact",
        path: "/dsh-preset-editor/tools",
        handler: async (req, res) => {
          if (req.method !== "GET") {
            res.writeHead(405, { allow: "GET" });
            res.end();
            return;
          }
          try {
            const { tools, runtimeTools, filteredDshCount } = collectAllTools(ctx);
            json(res, 200, { ok: true, tools, runtimeTools, filteredDshCount });
          } catch (e) {
            json(res, 500, { ok: false, error: String(e) });
          }
        },
      });

      // 3. POST: 保存单个预设（并立即重新注册为官方预设声明）
      //
      // body.onConflict: "error"（默认，ID 已存在则拒绝）/ "overwrite"（编辑页保存）/
      // "rename"（另存为）。不传时按"编辑已有预设"处理：仅当 ID 确实是自定义预设才覆盖，
      // 否则一律拒绝——避免新建时手滑覆盖别人的预设。
      registerRoute({
        kind: "exact",
        path: "/dsh-preset-editor/save",
        handler: async (req, res) => {
          if (req.method !== "POST") {
            res.writeHead(405, { allow: "POST" });
            res.end();
            return;
          }
          try {
            const body = await readBody(req);
            const preset = body?.preset;
            if (!preset || typeof preset !== "object") {
              json(res, 400, { ok: false, error: "缺少 preset 对象" });
              return;
            }
            const roster = await collectPresetRoster();
            const { doc, preset: savedPreset } = await core.savePreset(preset, {
              onConflict: body?.onConflict,
              isPresetAvailable: presetAvailability(roster),
            });
            await registry.sync();
            const nextRoster = await collectPresetRoster();
            const registration = (await registry.report()).find((r) => r.id === savedPreset.id);
            if (registration && !registration.ok) {
              json(res, 200, {
                ok: true,
                doc,
                preset: savedPreset,
                presetRoster: nextRoster,
                warning: `预设已保存，但挂载校验未通过: ${registration.error}`,
              });
              return;
            }
            json(res, 200, { ok: true, doc, preset: savedPreset, presetRoster: nextRoster });
          } catch (e) {
            // 冲突类错误是"用户需要知道并能改"的输入问题，用 409 区分于内部错误
            const message = String(e?.message || e);
            json(res, message.includes("已存在") || message.includes("已被占用") ? 409 : 500, {
              ok: false,
              error: message,
            });
          }
        },
      });

      // 4. POST: 删除预设（级联清理引用它的目录规则与模型绑定）
      //
      // 请求：{ id, keepRules?, dryRun? }
      // - dryRun: 只返回将被清理的规则，不写盘（供确认弹窗展示）
      // - keepRules: 保留目录规则（默认清理，因为残留规则会让"项目默认"整表保存失败）
      registerRoute({
        kind: "exact",
        path: "/dsh-preset-editor/delete",
        handler: async (req, res) => {
          if (req.method !== "POST") {
            res.writeHead(405, { allow: "POST" });
            res.end();
            return;
          }
          try {
            const body = await readBody(req);
            const id = body?.id;
            if (!id || typeof id !== "string") {
              json(res, 400, { ok: false, error: "缺少预设 id" });
              return;
            }
            if (body?.dryRun === true) {
              const plan = core.planPresetDeletion(id);
              if (!plan.preset && !plan.modelBinding) {
                json(res, 404, { ok: false, error: `预设不存在: ${id}` });
                return;
              }
              json(res, 200, { ok: true, dryRun: true, id, ...plan });
              return;
            }
            const result = await core.deletePreset(id, { keepRules: body?.keepRules === true });
            await registry.sync();
            json(res, 200, {
              ok: true,
              doc: result.doc,
              removedRules: result.removedRules,
              removedModelBinding: result.removedModelBinding,
              removedTeamMembers: result.removedTeamMembers,
              presetRoster: await collectPresetRoster(),
            });
          } catch (e) {
            json(res, String(e?.message || e).includes("不存在") ? 404 : 500, {
              ok: false,
              error: String(e?.message || e),
            });
          }
        },
      });

      // 5. GET: 导出预设
      registerRoute({
        kind: "exact",
        path: "/dsh-preset-editor/export",
        handler: async (req, res) => {
          if (req.method !== "GET") {
            res.writeHead(405, { allow: "GET" });
            res.end();
            return;
          }
          try {
            const url = new URL(req.url || "", "http://localhost");
            const isAll = url.searchParams.get("all") === "1";
            if (isAll) {
              const doc = core.loadPresetsDoc();
              res.writeHead(200, {
                "content-type": "application/json; charset=utf-8",
                "content-disposition": 'attachment; filename="presets-all.json"',
              });
              res.end(JSON.stringify(doc, null, 2));
              return;
            }

            const id = url.searchParams.get("id");
            if (!id) {
              json(res, 400, { ok: false, error: "缺少 id 参数" });
              return;
            }
            const single = core.exportPreset(id);
            if (!single) {
              json(res, 404, { ok: false, error: "预设不存在: " + id });
              return;
            }
            res.writeHead(200, {
              "content-type": "application/json; charset=utf-8",
              "content-disposition": `attachment; filename="preset-${encodeURIComponent(single.name || id)}.json"`,
            });
            res.end(JSON.stringify(single, null, 2));
          } catch (e) {
            json(res, 500, { ok: false, error: String(e) });
          }
        },
      });

      // 6. POST: 导入预设
      registerRoute({
        kind: "exact",
        path: "/dsh-preset-editor/import",
        handler: async (req, res) => {
          if (req.method !== "POST") {
            res.writeHead(405, { allow: "POST" });
            res.end();
            return;
          }
          try {
            const body = await readBody(req);
            let parsed;
            if (typeof body?.raw === "string") {
              parsed = JSON.parse(body.raw);
            } else if (body?.data && typeof body.data === "object") {
              parsed = body.data;
            } else {
              json(res, 400, { ok: false, error: "需要 raw(JSON文本) 或 data(对象)" });
              return;
            }
            const roster = await collectPresetRoster();
            const updatedDoc = await core.importPresetData(parsed, {
              onConflict: body?.onConflict,
              isPresetAvailable: (presetId) =>
                presetAvailability(roster)(presetId) ||
                Boolean(parsed?.presets && parsed.presets[presetId]) ||
                parsed?.id === presetId,
            });
            await registry.sync();
            json(res, 200, { ok: true, doc: updatedDoc, presetRoster: await collectPresetRoster() });
          } catch (e) {
            json(res, 500, { ok: false, error: "导入失败: " + String(e) });
          }
        },
      });

      // 7. POST: 保存「按项目文件夹默认预设」设置（总开关 + 规则列表）
      registerRoute({
        kind: "exact",
        path: "/dsh-preset-editor/projects",
        handler: async (req, res) => {
          if (req.method !== "POST") {
            res.writeHead(405, { allow: "POST" });
            res.end();
            return;
          }
          try {
            const body = await readBody(req);
            if (!body?.projectDefaults || typeof body.projectDefaults !== "object") {
              json(res, 400, { ok: false, error: "缺少 projectDefaults 对象" });
              return;
            }
            const roster = await collectPresetRoster();
            const { doc } = await core.saveProjectDefaults(body.projectDefaults, {
              isPresetAvailable: presetAvailability(roster),
            });
            json(res, 200, {
              ok: true,
              doc,
              presetRoster: roster,
              projectDefaultsInfo: projectDefaultsInfo(doc, roster),
            });
          } catch (e) {
            json(res, 400, { ok: false, error: String(e?.message || e) });
          }
        },
      });

      // 8. GET: 预览某个工作目录会命中哪条规则（诊断 / 外部工具用）
      registerRoute({
        kind: "exact",
        path: "/dsh-preset-editor/project-default",
        handler: async (req, res) => {
          if (req.method !== "GET") {
            res.writeHead(405, { allow: "GET" });
            res.end();
            return;
          }
          try {
            const url = new URL(req.url || "", "http://localhost");
            const cwd = url.searchParams.get("cwd") || "";
            const doc = core.loadPresetsDoc();
            const projectDefaults = doc.projectDefaults;
            const rule = cwd ? core.findProjectRule(projectDefaults, cwd) : undefined;
            const officialDefault = projectRuntime.officialDefaultPreset();
            const roster = await collectPresetRoster();
            const ruleSelectable = rule
              ? await projectRuntime.presetSelectable(rule.presetId)
              : false;
            const rosterRow = rule ? roster.find((row) => row.id === rule.presetId) : undefined;
            json(res, 200, {
              ok: true,
              cwd,
              enabled: projectDefaults?.enabled === true,
              officialDefaultPreset: officialDefault,
              officialDefaultName:
                roster.find((row) => row.id === officialDefault)?.name ?? null,
              matched: rule
                ? {
                    ...rule,
                    presetExists: Boolean(doc.presets[rule.presetId] || rosterRow),
                    presetSource: doc.presets[rule.presetId]
                      ? "custom"
                      : rosterRow
                      ? "official"
                      : null,
                    presetName: rosterRow?.displayName ?? doc.presets[rule.presetId]?.name ?? null,
                    presetSelectable: ruleSelectable,
                  }
                : null,
              effectivePreset:
                projectDefaults?.enabled === true && rule && ruleSelectable
                  ? rule.presetId
                  : officialDefault,
              note:
                "effectivePreset 是新建 blank 会话时的默认预设；用户在新会话界面手动选择其他预设时以用户选择为准。",
            });
          } catch (e) {
            json(res, 500, { ok: false, error: String(e) });
          }
        },
      });

      // 9. GET: 当前可选预设名册（自定义 + 官方内置）
      registerRoute({
        kind: "exact",
        path: "/dsh-preset-editor/presets",
        handler: async (req, res) => {
          if (req.method !== "GET") {
            res.writeHead(405, { allow: "GET" });
            res.end();
            return;
          }
          try {
            const roster = await collectPresetRoster();
            json(res, 200, {
              ok: true,
              officialDefaultPreset: projectRuntime.officialDefaultPreset(),
              presets: roster,
            });
          } catch (e) {
            json(res, 500, { ok: false, error: String(e) });
          }
        },
      });

      // 10. GET: 当前 DSH 已配置上游的模型目录（供预设绑定默认模型/思考强度）
      registerRoute({
        kind: "exact",
        path: "/dsh-preset-editor/models",
        handler: async (req, res) => {
          if (req.method !== "GET") {
            res.writeHead(405, { allow: "GET" });
            res.end();
            return;
          }
          try {
            const modelController = ctx.get("modelController");
            const sessionController = ctx.get("sessionController");
            let catalog = null;
            let error;
            try {
              if (typeof modelController?.catalog === "function") {
                catalog = await modelController.catalog();
              } else if (typeof sessionController?.modelCatalog === "function") {
                catalog = await sessionController.modelCatalog();
              } else {
                error = "当前 DSH 未挂载模型目录服务（modelController / sessionController）";
              }
            } catch (e) {
              error = String(e?.message || e);
            }
            const doc = core.loadPresetsDoc();
            const groups = Array.isArray(catalog?.groups) ? catalog.groups : [];
            json(res, 200, {
              ok: !error,
              ...(error ? { error } : {}),
              default: catalog?.default ?? null,
              subagentModelGuide: doc.subagentModelGuide || "",
              subagentModelSelection: probeSubagentModelSelection(ctx),
              providers: groups.map((group) => ({
                id: group.id,
                name: group.name || group.id,
                models: (group.models || []).map((model) => ({
                  id: model.id,
                  name: model.name || model.id,
                  description: model.description ?? null,
                  reasoning: model.reasoning
                    ? {
                        defaultEffort: model.reasoning.defaultEffort ?? null,
                        efforts: (model.reasoning.efforts || []).map((effort) => ({
                          id: effort.id,
                          name: effort.name || effort.id,
                          description: effort.description ?? null,
                        })),
                      }
                    : null,
                })),
              })),
              failures: Array.isArray(catalog?.failures) ? catalog.failures : [],
            });
          } catch (e) {
            json(res, 500, { ok: false, error: String(e) });
          }
        },
      });

      // 11. POST: 保存/清除任意预设（含官方内置）的默认模型绑定
      registerRoute({
        kind: "exact",
        path: "/dsh-preset-editor/preset-model",
        handler: async (req, res) => {
          if (req.method !== "POST") {
            res.writeHead(405, { allow: "POST" });
            res.end();
            return;
          }
          try {
            const body = await readBody(req);
            const roster = await collectPresetRoster();
            const result = await core.savePresetModel(body?.presetId, body?.model ?? null, {
              isPresetAvailable: presetAvailability(roster),
            });
            json(res, 200, {
              ok: true,
              doc: result.doc,
              presetId: result.presetId,
              model: result.model,
              presetRoster: await collectPresetRoster(),
            });
          } catch (e) {
            json(res, 400, { ok: false, error: String(e?.message || e) });
          }
        },
      });

      // 12. POST: 显式清理无法规范化的损坏条目
      //
      // 平时这些条目只会被跳过加载、原样留在存储文件里（绝不静默删除）；
      // 只有用户在这里确认后才会真正移除。请求：{ keys?: string[] }，省略则清空全部。
      registerRoute({
        kind: "exact",
        path: "/dsh-preset-editor/purge-invalid",
        handler: async (req, res) => {
          if (req.method !== "POST") {
            res.writeHead(405, { allow: "POST" });
            res.end();
            return;
          }
          try {
            const body = await readBody(req);
            const result = await core.purgeInvalidPresets(body?.keys);
            await registry.sync();
            json(res, 200, { ok: true, doc: result.doc, removed: result.removed });
          } catch (e) {
            json(res, 500, { ok: false, error: String(e?.message || e) });
          }
        },
      });

      // 13. POST: 保存/清空「子代理多模型用途说明」
      registerRoute({
        kind: "exact",
        path: "/dsh-preset-editor/subagent-model-guide",
        handler: async (req, res) => {
          if (req.method !== "POST") {
            res.writeHead(405, { allow: "POST" });
            res.end();
            return;
          }
          try {
            const body = await readBody(req);
            const result = await core.saveSubagentModelGuide(body?.guide ?? "");
            json(res, 200, {
              ok: true,
              doc: result.doc,
              subagentModelGuide: result.subagentModelGuide,
              subagentModelSelection: probeSubagentModelSelection(ctx),
            });
          } catch (e) {
            json(res, 400, { ok: false, error: String(e?.message || e) });
          }
        },
      });

      // 14. POST: 预览自定义预设 / 子 Agent 预设的最终系统提示词与请求级上下文预填充
      registerRoute({
        kind: "exact",
        path: "/dsh-preset-editor/preview",
        handler: async (req, res) => {
          if (req.method !== "POST") {
            res.writeHead(405, { allow: "POST" });
            res.end();
            return;
          }
          try {
            const body = await readBody(req);
            const result = await previewPresetContext(ctx, registry, body?.preset);
            json(res, 200, result);
          } catch (e) {
            const status = Number.isInteger(e?.statusCode) ? e.statusCode : 500;
            json(res, status, { ok: false, error: String(e?.message || e) });
          }
        },
      });

      return () => {
        for (const timer of retryTimers) clearTimeout(timer);
        retryTimers.clear();
        for (const dispose of disposers.reverse()) {
          try {
            dispose();
          } catch (error) {
            console.warn("[dsh-preset-editor] route dispose failed:", error);
          }
        }
      };
    });
  });
}

/**
 * 为 `agentPresets.remoteExportList`（即 DSH 聊天界面右上角/新会话选择器与官方设置页调用的 `@Remote("list")` 出口）
 * 过滤掉标记为 `subagentOnly: true` 的预设。
 *
 * 经 DSH 源码核查（dsh-api-gateway / dsh-agent-preset-registry / dsh-subagent）：
 * - 聊天界面 `AgentPresetSeatController` 与官方设置页通过 `ctx.remote.agentPresets.list()` 读取 `remoteExportList()`；
 * - Gateway 解析参数名只检查原型链 `Object.getPrototypeOf(service)`，真实调用执行实例自身方法 `Reflect.get(original, "remoteExportList")`；
 * - 内部 `agentPresets.list()`、`resolve()`、`mount()`、`composeFrom()` 及 `dsh-tool-subagent` 均不经由 `remoteExportList()`。
 * 因此作为实例自有属性包装 `target.remoteExportList` 可在不破坏子代理挂载与本插件管理后台的前提下，干净隐藏聊天选择器中的子 Agent 预设。
 */
export function installAgentPresetVisibilityFilter(ctx) {
  const CORDIS_ORIGINAL = Symbol.for("cordis.original");
  const attach = (presets) => {
    if (!presets || typeof presets !== "object") return undefined;
    const target = Reflect.get(presets, CORDIS_ORIGINAL) || presets;
    if (typeof target.remoteExportList !== "function") return undefined;
    if (target.__dshPresetEditorVisibilityWrapped) return undefined;

    const prevDesc = Object.getOwnPropertyDescriptor(target, "remoteExportList");
    const origFn = target.remoteExportList;
    const wrapped = async function () {
      const roster = await origFn.call(this);
      if (!roster || !Array.isArray(roster.presets)) return roster;
      let doc;
      try {
        doc = core.loadPresetsDoc();
      } catch {
        return roster;
      }
      const hiddenIds = new Set();
      for (const preset of Object.values(doc?.presets || {})) {
        if (preset?.subagentOnly === true && preset.id) {
          hiddenIds.add(preset.id);
        }
      }
      if (hiddenIds.size === 0 && sharedPreviewState().activeIds.size === 0) {
        const hasPrefix = roster.presets.some((row) => isPreviewPresetId(row?.id));
        if (!hasPrefix) return roster;
      }
      return {
        ...roster,
        presets: roster.presets.filter(
          (row) => row && !hiddenIds.has(row.id) && !isPreviewPresetId(row.id),
        ),
      };
    };

    Object.defineProperty(target, "remoteExportList", {
      value: wrapped,
      writable: true,
      configurable: true,
      enumerable: prevDesc ? prevDesc.enumerable : false,
    });
    target.__dshPresetEditorVisibilityWrapped = true;

    return () => {
      try {
        if (target.remoteExportList === wrapped) {
          if (prevDesc) Object.defineProperty(target, "remoteExportList", prevDesc);
          else delete target.remoteExportList;
          delete target.__dshPresetEditorVisibilityWrapped;
        }
      } catch {}
    };
  };

  const immediateCleanup = attach(ctx.get?.("agentPresets"));
  if (immediateCleanup) {
    ctx.effect?.(() => immediateCleanup);
    return immediateCleanup;
  }
  if (typeof ctx.inject === "function") {
    ctx.inject(["agentPresets"], (host) => {
      const cleanup = attach(host.agentPresets || host.get?.("agentPresets"));
      if (cleanup && typeof host.effect === "function") {
        host.effect(() => cleanup);
      }
    });
  }
  return undefined;
}

/**
 * 实时探测 DSH 原生「子代理多选模型（subagentModelSelection）」状态。
 * 基于 @deepseek-ai/dsh-tool-subagent/model-selection-settings 真实接口：
 * - allowedRoutes() 在开关开启且至少配置 1 条有效路由时返回非空数组；
 * - 开关关闭时返回 undefined；
 * - 开关开启但未选可用模型时抛出 INVALID_MODEL_SELECTION_SETTINGS。
 */
export function probeSubagentModelSelection(ctx) {
  let svc;
  try {
    svc = ctx?.get?.("subagentModelSelection");
  } catch {
    svc = undefined;
  }
  if (!svc || typeof svc !== "object") {
    return {
      detected: false,
      enabled: false,
      toggleEnabled: false,
      routeCount: 0,
      detail: "未检测到 DSH 原生 subagentModelSelection 服务",
    };
  }
  let routes;
  let routeError = "";
  try {
    routes = typeof svc.allowedRoutes === "function" ? svc.allowedRoutes() : undefined;
  } catch (error) {
    routeError = String(error?.message || error);
    routes = undefined;
  }
  let toggleRaw;
  try {
    toggleRaw = svc.config?.enabled?.get?.();
  } catch {
    toggleRaw = undefined;
  }
  if (Array.isArray(routes) && routes.length > 0) {
    return {
      detected: true,
      enabled: true,
      toggleEnabled: true,
      routeCount: routes.length,
      detail: `DSH 原生子代理多选模型已开启（${routes.length} 个已授权模型）`,
    };
  }
  if (routeError) {
    return {
      detected: true,
      enabled: false,
      toggleEnabled: true,
      routeCount: 0,
      detail: `DSH 开关已开启，但暂未配置可用子代理模型（${routeError}）`,
    };
  }
  const toggledOn = toggleRaw === true;
  return {
    detected: true,
    enabled: false,
    toggleEnabled: toggledOn,
    routeCount: 0,
    detail: toggledOn
      ? "DSH 开关已开启，但未检测到已授权的子代理模型"
      : "DSH 原生子代理多选模型开关处于关闭状态",
  };
}

/**
 * 判断当前 Agent 实例是否真实具备带多模型选择的子代理工具
 * （例如 standard / ptc / cordis 或启用了 modelSelection 的 tool-subagent 预设；
 * chat / minimal 等无子代理能力的预设返回 false）。
 */
export function agentHasModelSelectableSubagent(ctx, agent, scope) {
  const target = agent ?? scope;
  if (!target) return false;
  let defs = [];
  const tryRead = (fn) => {
    try {
      const list = fn();
      return Array.isArray(list) ? list : null;
    } catch {
      return null;
    }
  };
  if (agent && typeof agent.ctx?.tools?.getAll === "function") {
    defs = tryRead(() => agent.ctx.tools.getAll()) || [];
  }
  if (defs.length === 0) {
    let toolsSvc;
    try {
      toolsSvc = ctx?.get?.("tools") || ctx?.tools;
    } catch {
      toolsSvc = undefined;
    }
    if (toolsSvc) {
      if (typeof toolsSvc.getAll === "function") {
        defs = tryRead(() => toolsSvc.getAll(target)) || [];
      } else if (typeof toolsSvc.schemas === "function") {
        defs = tryRead(() => toolsSvc.schemas(target)) || [];
      }
    }
  }
  if (!Array.isArray(defs) || defs.length === 0) return false;
  for (const def of defs) {
    if (!def || typeof def !== "object") continue;
    if (def.name === "list_subagent_models") return true;
    const params = def.parameters && typeof def.parameters === "object" ? def.parameters : null;
    const props = params?.properties && typeof params.properties === "object" ? params.properties : params;
    if (
      props &&
      typeof props === "object" &&
      Object.prototype.hasOwnProperty.call(props, "provider") &&
      Object.prototype.hasOwnProperty.call(props, "model") &&
      (def.name === "subagent" ||
        (typeof def.name === "string" && def.name.includes("subagent")) ||
        Object.prototype.hasOwnProperty.call(props, "prompt"))
    ) {
      return true;
    }
  }
  return false;
}

/**
 * 安装「子代理多模型用途说明」按需系统提示词注入：
 * - 严格原样注入用户保存文本（interpolate: false，无任何标题或包装）；
 * - 仅当文本非空、DSH 原生子代理多选模型已开启、且当前 Agent 具备带多选模型的子代理工具时返回。
 */
export function installSubagentModelGuide(ctx) {
  if (typeof ctx?.inject !== "function") return;
  ctx.inject(["systemPrompt"], (promptCtx) => {
    const sp = promptCtx.systemPrompt;
    if (!sp || typeof sp.section !== "function") return;
    const order = (sp.getSectionOrder?.("TOOL_SUBAGENT") ?? 700) + 10;
    sp.section({
      name: "preset-editor:subagent-model-guide",
      order,
      interpolate: false,
      retirement: "Subagent model selection guide no longer applies.",
      text: ({ agent, scope }) => {
        let doc;
        try {
          doc = core.loadPresetsDoc();
        } catch {
          return "";
        }
        const guide = typeof doc?.subagentModelGuide === "string" ? doc.subagentModelGuide : "";
        if (!guide || !guide.trim()) return "";
        const probe = probeSubagentModelSelection(ctx);
        if (!probe.enabled) return "";
        if (!agentHasModelSelectableSubagent(ctx, agent, scope)) return "";
        return guide;
      },
    });
  });
}

export function apply(ctx) {
  const registry = createRegistry(ctx);
  // 聊天选择器出口过滤 subagentOnly 预设，保留子代理调度可见性
  installAgentPresetVisibilityFilter(ctx);
  // 自动联动 DSH 原生子代理多选模型开关：开启且当前会话具备多选子代理工具时原文注入用途说明
  installSubagentModelGuide(ctx);
  // 项目文件夹默认预设：在 agent/created 时按会话 cwd 自动套用（可开关）。
  const projectRuntime = createProjectDefaultsRuntime(ctx, registry);

  installInjectors(ctx, registry);
  installWebServer(ctx, registry, projectRuntime);

  // 插件卸载 / HMR 重载时注销本插件注册的全部官方预设，避免留下孤儿预设与重复路由。
  ctx.effect(() => () => registry.dispose());

  // 直接编辑存储文件（例如由 AI 生成预设、或用编辑器同步过来的文件）也会自动重新注册，
  // 不需要重启 Harness，也不需要经过本插件的 HTTP API。
  try {
    const storeFile = core.storePath();
    fs.watchFile(storeFile, { interval: 1000 }, () => {
      registry
        .sync()
        .catch((error) => console.warn("[dsh-preset-editor] store-change sync failed:", error));
    });
    ctx.effect(() => () => fs.unwatchFile(storeFile));
  } catch (error) {
    console.warn("[dsh-preset-editor] store watch failed:", error);
  }

  // 启动时把已保存的预设注册为官方 Agent 预设声明
  registry.sync().catch((error) => {
    console.warn("[dsh-preset-editor] initial preset sync failed:", error);
  });
}
