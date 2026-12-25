// removeHarnessIdentity 与自定义预设最终上下文预览回归测试（v1.18.0）
// 运行：node --test test/identity-and-preview.test.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "dsh-preset-editor-id-preview-"));
process.env.DSH_HOME = tmpHome;

const core = await import("../lib/core.js");
const identityPlugin = await import("../lib/identity-plugin.js");
const teamPlugin = await import("../lib/team-plugin.js");
const hostIndex = await import("../lib/index.js");

function storeFile() {
  return path.join(tmpHome, "preset-editor.json");
}

function writeStore(doc) {
  fs.writeFileSync(storeFile(), JSON.stringify(doc, null, 2), "utf8");
}

function makePreset(id = "my-custom", extra = {}) {
  return {
    id,
    name: "自定义测试预设",
    description: "测试身份句与上下文预览",
    order: 100,
    enabledTools: ["time-context", "tool-fs"],
    entries: [
      { id: "e-sys", role: "system", text: "你是 {{model}}（{{provider}}）助手。", enabled: true },
      { id: "e-user", role: "user", text: "预填充用户要求", enabled: true },
      { id: "e-asst", role: "assistant", text: "收到，我会严格遵守。", enabled: true },
    ],
    ...extra,
  };
}

test("core：removeHarnessIdentity 规范化、持久化、导入导出与向后兼容", async () => {
  // 缺省 / false 时不写入任何过滤字段，保持旧数据整洁
  const defaultNorm = core.normalizePreset(makePreset("plain"));
  for (const key of core.BUILTIN_PROMPT_FILTER_KEYS) {
    assert.equal(key in defaultNorm, false, `${key} 缺省不应写入`);
  }
  const explicitFalse = Object.fromEntries(core.BUILTIN_PROMPT_FILTER_KEYS.map((k) => [k, false]));
  const falseNorm = core.normalizePreset(makePreset("explicit-false", explicitFalse));
  for (const key of core.BUILTIN_PROMPT_FILTER_KEYS) {
    assert.equal(key in falseNorm, false, `${key}: false 不应写入`);
  }

  // 主预设与子 Agent 预设均支持全部 7 项 true
  const allTrue = Object.fromEntries(core.BUILTIN_PROMPT_FILTER_KEYS.map((k) => [k, true]));
  const mainOn = core.normalizePreset(makePreset("main-on", allTrue));
  const subOn = core.normalizePreset(makePreset("sub-on", { subagentOnly: true, ...allTrue }));
  for (const key of core.BUILTIN_PROMPT_FILTER_KEYS) {
    assert.equal(mainOn[key], true);
    assert.equal(subOn[key], true);
  }
  assert.equal(subOn.subagentOnly, true);

  writeStore({ version: 3, presets: {}, presetModels: {}, projectDefaults: { enabled: false, rules: [] } });
  await core.savePreset(mainOn);
  await core.savePreset(subOn);
  await core.savePreset(defaultNorm);

  const reloaded = core.loadPresetsDoc();
  for (const key of core.BUILTIN_PROMPT_FILTER_KEYS) {
    assert.equal(reloaded.presets["main-on"][key], true);
    assert.equal(reloaded.presets["sub-on"][key], true);
    assert.equal(key in reloaded.presets["plain"], false);
  }

  const exported = core.exportPreset("main-on");
  for (const key of core.BUILTIN_PROMPT_FILTER_KEYS) {
    assert.equal(exported[key], true);
  }

  writeStore({ version: 3, presets: {}, presetModels: {}, projectDefaults: { enabled: false, rules: [] } });
  const imported = await core.importPresetData(exported);
  for (const key of core.BUILTIN_PROMPT_FILTER_KEYS) {
    assert.equal(imported.presets["main-on"][key], true);
  }
});

test("core：buildPresetPlugins 条件挂载 identity-plugin 与 team previewOnly", () => {
  const withoutFlag = core.buildPresetPlugins(core.normalizePreset(makePreset("no-id-flag")));
  assert.equal(
    withoutFlag.some((row) => row.name === "dsh-preset-editor/identity-plugin"),
    false,
  );
  assert.equal(
    withoutFlag.some((row) => row.id === "progress-updates"),
    true,
    "默认应保留 progress-updates 行",
  );

  const withFlag = core.buildPresetPlugins(
    core.normalizePreset(makePreset("with-id-flag", { removeHarnessIdentity: true })),
  );
  assert.deepEqual(withFlag[0], {
    id: "identity-filter",
    name: "dsh-preset-editor/identity-plugin",
    config: { removeHarnessIdentity: true },
  });
  assert.equal(withFlag[1].id, "persona", "identity-filter 应在 persona 之前");
  assert.equal(withFlag.some((row) => row.id === "progress-updates"), true);

  const withAllFilters = core.buildPresetPlugins(
    core.normalizePreset(
      makePreset("with-all-filters", {
        removeHarnessIdentity: true,
        removeProgressUpdates: true,
        removeHarnessSource: true,
      }),
    ),
  );
  assert.deepEqual(withAllFilters[0], {
    id: "identity-filter",
    name: "dsh-preset-editor/identity-plugin",
    config: {
      removeHarnessIdentity: true,
      removeProgressUpdates: true,
      removeHarnessSource: true,
    },
  });
  assert.equal(
    withAllFilters.some((row) => row.id === "progress-updates"),
    false,
    "启用 removeProgressUpdates 时不应挂载 @deepseek-ai/dsh-progress-updates",
  );

  const allTrue = Object.fromEntries(core.BUILTIN_PROMPT_FILTER_KEYS.map((k) => [k, true]));

  // 有非空 system 时，不把 removeDefaultPersona 传给 identity-plugin，避免覆盖用户自己的 system
  const withAllAndCustomSys = core.buildPresetPlugins(
    core.normalizePreset(makePreset("all-with-sys", allTrue)),
  );
  const expectedWithoutPersona = { ...allTrue };
  delete expectedWithoutPersona.removeDefaultPersona;
  assert.deepEqual(withAllAndCustomSys[0], {
    id: "identity-filter",
    name: "dsh-preset-editor/identity-plugin",
    config: expectedWithoutPersona,
  });

  // system 留空时，removeDefaultPersona: true 会传给 identity-plugin
  const withAllAndEmptySys = core.buildPresetPlugins(
    core.normalizePreset(
      makePreset("all-empty-sys", {
        ...allTrue,
        entries: [{ id: "e-sys", role: "system", text: "   ", enabled: true }],
      }),
    ),
  );
  assert.deepEqual(withAllAndEmptySys[0], {
    id: "identity-filter",
    name: "dsh-preset-editor/identity-plugin",
    config: allTrue,
  });
  assert.equal(withAllAndEmptySys.some((r) => r.id === "persona"), false);
  assert.equal(withAllAndEmptySys.some((r) => r.id === "progress-updates"), false);

  const onlyProgress = core.buildPresetPlugins(
    core.normalizePreset(makePreset("only-progress", { removeProgressUpdates: true })),
  );
  assert.deepEqual(onlyProgress[0], {
    id: "identity-filter",
    name: "dsh-preset-editor/identity-plugin",
    config: { removeProgressUpdates: true },
  });
  assert.equal(onlyProgress.some((row) => row.id === "progress-updates"), false);

  const teamPreset = core.normalizePreset(
    makePreset("team-p", {
      enabledTools: ["tool-subagent", "preset-team"],
      team: { enabled: true, autoEnableBoard: true, mode: "on-demand", members: [] },
    }),
  );
  const normalTeam = core.buildPresetPlugins(teamPreset, {});
  const previewTeam = core.buildPresetPlugins(teamPreset, { previewOnly: true });
  assert.equal(
    "previewOnly" in normalTeam.find((r) => r.name === "dsh-preset-editor/team-plugin").config,
    false,
  );
  assert.equal(
    previewTeam.find((r) => r.name === "dsh-preset-editor/team-plugin").config.previewOnly,
    true,
  );
});

test("identity-plugin：仅覆盖作用域内 harness:identity，不传空 retirement，不影响全局", async () => {
  assert.equal(identityPlugin.name, "dsh-preset-editor-identity");
  assert.deepEqual(identityPlugin.inject, ["systemPrompt"]);

  const registered = [];
  identityPlugin.apply({
    systemPrompt: {
      getSectionOrder: (name) => (name === "HARNESS_IDENTITY" ? -1000 : 0),
      section: (def) => {
        registered.push(def);
        return () => {};
      },
    },
  });

  assert.equal(registered.length, 1);
  assert.equal(registered[0].name, "harness:identity");
  assert.equal(registered[0].order, -1000);
  assert.equal(registered[0].interpolate, false);
  assert.equal(registered[0].text, "");
  assert.equal(registered[0].replacement, "");
  assert.equal("retirement" in registered[0], false, "禁止传空 retirement");

  // 模拟多作用域覆盖：官方/未勾选预设仍看到全局身份句，开启的预设为空段
  const globalSections = [
    { name: "harness:identity", order: -1000, text: "You are an AI agent powered by DeepSeek Harness." },
    { name: "deployment:persona-prefix", order: 0, text: "Global persona" },
  ];
  const assembleFor = (scopeSections) => {
    const map = new Map();
    for (const s of globalSections) map.set(s.name, s);
    for (const s of scopeSections) map.set(s.name, s);
    return [...map.values()]
      .sort((a, b) => a.order - b.order)
      .map((s) => s.text.trim())
      .filter(Boolean)
      .join("\n\n");
  };
  assert.match(assembleFor([]), /You are an AI agent powered by DeepSeek Harness\./);
  assert.equal(
    assembleFor([...registered, { name: "deployment:persona-prefix", order: 0, text: "Custom persona" }]),
    "Custom persona",
  );

  // 单独开启 removeProgressUpdates / removeHarnessSource 与全开
  const makeRecorder = () => {
    const sections = [];
    const contexts = [];
    const listeners = new Map();
    const ctx = {
      on: (eventName, handler) => {
        if (!listeners.has(eventName)) listeners.set(eventName, []);
        listeners.get(eventName).push(handler);
        return () => {};
      },
      systemPrompt: {
        getSectionOrder: (name) =>
          ({
            HARNESS_IDENTITY: -1000,
            DEPLOYMENT_PERSONA_PREFIX: 0,
            BEHAVIOR_PROGRESS_UPDATES: 100,
            FILE_REFERENCE: 900,
            DELIVERABLE_FILE_REFERENCES: 9000,
            HARNESS_SOURCE: 10000,
            WEB_SURFACE: 10100,
          })[name],
        getContextOrder: (name) => ({ HARNESS_SOURCE: 200, WEB_SURFACE: 210 })[name],
        section: (def) => {
          sections.push(def);
          return () => {};
        },
        context: (def) => {
          contexts.push(def);
          return () => {};
        },
      },
    };
    return { ctx, sections, contexts, listeners };
  };

  const prog = makeRecorder();
  identityPlugin.apply(prog.ctx, { removeProgressUpdates: true });
  assert.equal(prog.sections.length, 1);
  assert.equal(prog.sections[0].name, "behavior:progress-updates");
  assert.equal(prog.sections[0].order, 100);
  assert.equal(prog.sections[0].text, "");
  assert.equal("retirement" in prog.sections[0], false);
  assert.equal(prog.contexts.length, 0);

  const src = makeRecorder();
  identityPlugin.apply(src.ctx, { removeHarnessSource: true });
  assert.equal(src.sections.length, 1);
  assert.equal(src.sections[0].name, "harness:source");
  assert.equal(src.sections[0].order, 10000);
  assert.equal(src.sections[0].text, "");
  assert.equal("retirement" in src.sections[0], false);
  assert.equal(src.contexts.length, 1);
  assert.equal(src.contexts[0].name, "harness:source");
  assert.equal(src.contexts[0].order, 200);
  assert.equal(src.contexts[0].text, "");

  // removeFileReference 同时注册空段和预设作用域 system-prompt/assemble 拦截器
  const fileRef = makeRecorder();
  identityPlugin.apply(fileRef.ctx, { removeFileReference: true });
  assert.equal(fileRef.sections.length, 1);
  assert.equal(fileRef.sections[0].name, "context:file-reference");
  assert.equal(fileRef.sections[0].order, 900);
  const assembleListeners = fileRef.listeners.get("system-prompt/assemble") || [];
  assert.equal(assembleListeners.length, 1);
  const intercepted = await assembleListeners[0](
    {},
    {},
    async () => ({
      sections: [
        { name: "context:file-reference", order: 900, text: "@ path guidance from agent.ctx" },
        { name: "tool:read", order: 1100, text: "Keep read guidance" },
      ],
    }),
  );
  assert.equal(intercepted.sections[0].text, "");
  assert.equal(intercepted.sections[0].replacement, "");
  assert.equal(intercepted.sections[1].text, "Keep read guidance");

  // 全部 7 项开关同时启用
  const all = makeRecorder();
  identityPlugin.apply(all.ctx, {
    removeHarnessIdentity: true,
    removeDefaultPersona: true,
    removeProgressUpdates: true,
    removeFileReference: true,
    removeDeliverableFileReferences: true,
    removeHarnessSource: true,
    removeWebSurface: true,
  });
  assert.deepEqual(
    all.sections.map((s) => s.name),
    [
      "harness:identity",
      "deployment:persona-prefix",
      "behavior:progress-updates",
      "context:file-reference",
      "ui:deliverable-file-references",
      "harness:source",
      "app:web-surface",
    ],
  );
  assert.deepEqual(
    all.contexts.map((c) => `${c.name}:${c.order}`),
    ["harness:source:200", "app:web-surface:210"],
  );
  for (const s of all.sections) {
    assert.equal("retirement" in s, false);
    assert.equal(s.text, "");
    assert.equal(s.replacement, "");
  }
});

test("team-plugin：previewOnly=true 注册花名册与工具，但不监听 agents 或开启任务板", () => {
  let agentsInjected = false;
  const sections = [];
  const tools = [];
  teamPlugin.apply(
    {
      effect: () => () => {},
      get: () => undefined,
      inject: (deps, cb) => {
        if (deps.includes("systemPrompt")) {
          cb({
            systemPrompt: {
              getSectionOrder: () => 600,
              section: (s) => sections.push(s),
            },
          });
        }
        if (deps.includes("tools")) {
          cb({
            tools: {
              register: (t) => tools.push(t),
            },
          });
        }
        if (deps.includes("agents")) {
          agentsInjected = true;
        }
      },
    },
    {
      presetId: "preview-team",
      previewOnly: true,
      autoEnableBoard: true,
      mode: "on-demand",
      members: [{ name: "coder", role: "写代码", presetId: "standard" }],
    },
  );

  assert.equal(agentsInjected, false, "previewOnly 模式不应挂载 agents 监听器");
  assert.equal(sections.length, 1);
  assert.equal(sections[0].name, "preset-team:roster");
  assert.deepEqual(
    tools.map((t) => t.name).sort(),
    ["team_delegate", "team_roster"],
  );
});

test("POST /preview：实时组装、身份句移除、模型变量插值、缓存复用、临时ID隐藏与官方拦截", async () => {
  writeStore({
    version: 3,
    presets: {
      saved: makePreset("saved", {
        removeHarnessIdentity: true,
        model: { provider: "deepseek", model: "deepseek-chat" },
      }),
    },
    presetModels: {},
    projectDefaults: { enabled: false, rules: [] },
  });

  const routes = [];
  const cleanups = [];
  const mountedDefs = new Map();
  let registerCount = 0;
  let unregisterCount = 0;

  class FakeAgentPresets {
    get defaultId() {
      return "standard";
    }
    async register(def) {
      registerCount += 1;
      mountedDefs.set(def.id, def);
      return async () => {
        unregisterCount += 1;
        mountedDefs.delete(def.id);
      };
    }
    async resolve(id) {
      return mountedDefs.has(id) || id === "standard" ? { id } : null;
    }
    async list() {
      return [
        { id: "standard", name: "standard", order: 10 },
        ...[...mountedDefs.values()].map((d) => ({
          id: d.id,
          name: d.name || d.id,
          order: d.order ?? 100,
        })),
      ];
    }
    async remoteExportList() {
      return {
        presets: (await this.list()).map((r) => ({ ...r, isDefault: r.id === "standard" })),
      };
    }
    composedPreset() {
      return undefined;
    }
    async acquireScope(id) {
      const def = mountedDefs.get(id);
      assert.ok(def, `scope not found: ${id}`);
      return {
        key: { presetId: id, def },
        async [Symbol.asyncDispose]() {},
      };
    }
  }

  const realPresets = new FakeAgentPresets();
  const proxiedPresets = new Proxy(realPresets, {
    get(target, prop, receiver) {
      if (prop === Symbol.for("cordis.original")) return target;
      return Reflect.get(target, prop, receiver);
    },
  });

  let remoteRosterDuringTemp = null;
  const fakeSystemPrompt = {
    async assemble({ scope, modelSelection }) {
      const def = scope?.def;
      const plugins = def?.plugins || [];
      if (def?.id?.startsWith("dsh-pe-preview-")) {
        remoteRosterDuringTemp = await proxiedPresets.remoteExportList();
      }
      const filterRow = plugins.find((p) => p.name === "dsh-preset-editor/identity-plugin");
      const filterCfg = filterRow?.config || {};
      const hasIdentityFilter =
        filterRow !== undefined &&
        (Object.keys(filterCfg).length === 0 || filterCfg.removeHarnessIdentity === true);
      const hasProgressFilter = filterCfg.removeProgressUpdates === true;
      const hasSourceFilter = filterCfg.removeHarnessSource === true;
      const personaRow = plugins.find((p) => p.name === "@deepseek-ai/dsh-persona");
      const sections = [
        {
          name: "harness:identity",
          order: -1000,
          text: hasIdentityFilter ? "" : "You are an AI agent powered by DeepSeek Harness.",
          interpolate: false,
        },
        ...(personaRow?.config?.prefix
          ? [
              {
                name: "deployment:persona-prefix",
                order: 0,
                text: personaRow.config.prefix,
              },
            ]
          : []),
        {
          name: "behavior:progress-updates",
          order: 100,
          text: hasProgressFilter ? "" : "Send brief progress updates.",
        },
        {
          name: "harness:source",
          order: 10000,
          text: hasSourceFilter ? "" : "The runtime context names the DeepSeek Harness implementation checkout.",
        },
      ];
      if (plugins.some((p) => p.id === "tool-fs")) {
        sections.push({ name: "tool:read", order: 1100, text: "Use read before edit." });
      }
      if (plugins.some((p) => p.name === "dsh-preset-editor/team-plugin")) {
        sections.push({ name: "preset-team:roster", order: 610, text: "## Preset Agent Team" });
      }
      return {
        sections,
        contexts: hasSourceFilter
          ? []
          : [{ name: "harness:source", text: "Current DeepSeek Harness implementation checkout: \"C:/dsh\"." }],
        variables: {
          provider: modelSelection?.provider,
          model: modelSelection?.model,
        },
        tools: plugins.some((p) => p.id === "tool-fs")
          ? [{ name: "read", description: "Read a file" }]
          : [],
      };
    },
  };

  const webHost = {
    effect: (fn) => {
      const c = fn();
      if (typeof c === "function") cleanups.push(c);
      return () => {};
    },
    webServer: {
      register: (route) => {
        routes.push(route);
        return () => {};
      },
    },
  };

  const fakeCtx = {
    agentPresets: proxiedPresets,
    systemPrompt: fakeSystemPrompt,
    agents: { list: () => [], get: () => undefined, turnBoundaryOf: () => null },
    llm: { stream: () => (async function* () {})() },
    tools: { getAll: () => [] },
    on: () => () => {},
    effect: (fn) => {
      const c = fn();
      if (typeof c === "function") cleanups.push(c);
      return () => {};
    },
    inject: (deps, cb) => {
      if (Array.isArray(deps) && deps.includes("webServer")) cb(webHost);
      return () => {};
    },
    get: (k) => {
      if (k === "agentPresets") return proxiedPresets;
      if (k === "systemPrompt") return fakeSystemPrompt;
      if (k === "modelController") {
        return {
          catalog: async () => ({
            default: { provider: "global-p", model: "global-m" },
            groups: [],
          }),
        };
      }
      return undefined;
    },
  };

  hostIndex.apply(fakeCtx);
  try {
    await new Promise((r) => setTimeout(r, 60));

    // 去重验证：/dsh-preset-editor/subagent-model-guide 只注册一次
    const guideRoutes = routes.filter((r) => r.path === "/dsh-preset-editor/subagent-model-guide");
    assert.equal(guideRoutes.length, 1, "subagent-model-guide 路由不应重复注册");

    const call = async (routePath, method = "POST", body) => {
      const route = routes.find((r) => r.path === routePath);
      assert.ok(route, `route missing: ${routePath}`);
      const req = {
        method,
        url: routePath,
        async *[Symbol.asyncIterator]() {
          if (body !== undefined) yield Buffer.from(JSON.stringify(body));
        },
      };
      const res = {
        status: 0,
        body: "",
        writeHead(s) {
          this.status = s;
        },
        end(b) {
          this.body = b === undefined ? "" : String(b);
        },
      };
      await route.handler(req, res);
      return { status: res.status, json: res.body ? JSON.parse(res.body) : null };
    };

    // 1) 已保存且未修改的预设走缓存作用域快速路径（不触发额外 register）
    const beforeCached = registerCount;
    const cachedRes = await call("/dsh-preset-editor/preview", "POST", {
      preset: core.loadPresetsDoc().presets.saved,
    });
    assert.equal(cachedRes.status, 200);
    assert.equal(cachedRes.json.mode, "live");
    assert.equal(cachedRes.json.usedCachedScope, true);
    assert.equal(registerCount, beforeCached);
    assert.equal(cachedRes.json.harnessIdentityRemoved, true);
    assert.equal(cachedRes.json.harnessIdentityActive, false);
    assert.equal(cachedRes.json.progressUpdatesRemoved, false);
    assert.equal(cachedRes.json.progressUpdatesActive, true);
    assert.equal(cachedRes.json.harnessSourceRemoved, false);
    assert.equal(cachedRes.json.harnessSourceActive, true);
    assert.equal(cachedRes.json.contexts.length, 1);
    assert.equal(
      cachedRes.json.systemPromptText.includes("You are an AI agent powered by DeepSeek Harness."),
      false,
    );
    assert.match(cachedRes.json.systemPromptText, /你是 deepseek-chat（deepseek）助手。/);
    assert.match(cachedRes.json.systemPromptText, /Use read before edit\./);
    assert.deepEqual(
      cachedRes.json.assembledMessages.map((m) => m.role),
      ["system", "user", "assistant"],
    );
    assert.equal(cachedRes.json.tools.length, 1);

    // 2) 未保存/新建草稿使用临时挂载，且临时 ID 不可出现在 remoteExportList 中，完成后清理
    const draftRes = await call("/dsh-preset-editor/preview", "POST", {
      preset: makePreset("", {
        removeHarnessIdentity: false,
        enabledTools: ["tool-fs", "preset-team"],
        team: {
          enabled: true,
          autoEnableBoard: true,
          mode: "on-demand",
          members: [
            { name: "coder", role: "开发", presetId: "standard", systemPrompt: "只写代码" },
            { name: "INVALID NAME", presetId: "" }, // 未填完成员，预览跳过并告警
          ],
        },
        entries: [
          { id: "e1", role: "system", text: "草稿 {{model}} / {{provider}}", enabled: true },
          { id: "e2", role: "user", text: "跳过空条目测试", enabled: false },
          { id: "e3", role: "assistant", text: "   ", enabled: true },
          { id: "e4", role: "user", text: "有效的用户预填充", enabled: true },
        ],
      }),
    });
    assert.equal(draftRes.status, 200);
    assert.equal(draftRes.json.mode, "live");
    assert.equal(draftRes.json.usedCachedScope, false);
    assert.equal(draftRes.json.resolvedModel.source, "global-default");
    assert.match(draftRes.json.systemPromptText, /You are an AI agent powered by DeepSeek Harness\./);
    assert.match(draftRes.json.systemPromptText, /草稿 global-m \/ global-p/);
    assert.match(draftRes.json.systemPromptText, /## Preset Agent Team/);
    assert.equal(draftRes.json.prefillMessages.length, 1);
    assert.equal(draftRes.json.prefillMessages[0].text, "有效的用户预填充");
    assert.ok(draftRes.json.warnings.length >= 1, "未填完团队成员应产生预览警告");
    assert.ok(
      draftRes.json.runtimeDynamicNotes.some((n) => n.name === "preset-team:member-prompt"),
    );
    assert.ok(remoteRosterDuringTemp, "临时挂载期间应已执行组装");
    assert.equal(
      remoteRosterDuringTemp.presets.some((p) => p.id.startsWith("dsh-pe-preview-")),
      false,
      "临时预览 ID 不得泄漏到聊天选择器",
    );
    assert.equal(
      [...mountedDefs.keys()].some((id) => id.startsWith("dsh-pe-preview-")),
      false,
      "预览完成后必须卸载临时预设",
    );
    assert.equal(unregisterCount >= 1, true);

    // 2.5) 同时关闭 progress-updates 与 harness:source（系统段 + 运行时上下文一并移除）
    const filteredRes = await call("/dsh-preset-editor/preview", "POST", {
      preset: makePreset("filtered-all", {
        removeHarnessIdentity: true,
        removeProgressUpdates: true,
        removeHarnessSource: true,
      }),
    });
    assert.equal(filteredRes.status, 200);
    assert.equal(filteredRes.json.harnessIdentityActive, false);
    assert.equal(filteredRes.json.progressUpdatesRemoved, true);
    assert.equal(filteredRes.json.progressUpdatesActive, false);
    assert.equal(filteredRes.json.harnessSourceRemoved, true);
    assert.equal(filteredRes.json.harnessSourceActive, false);
    assert.equal(filteredRes.json.contexts.length, 0);
    assert.equal(filteredRes.json.systemPromptText.includes("Send brief progress updates."), false);
    assert.equal(
      filteredRes.json.systemPromptText.includes("DeepSeek Harness implementation checkout"),
      false,
    );

    // 3) 官方内置预设 ID 一律拒绝（400）
    for (const officialId of ["standard", "chat", "ptc", "minimal", "cordis"]) {
      const denied = await call("/dsh-preset-editor/preview", "POST", {
        preset: makePreset(officialId),
      });
      assert.equal(denied.status, 400, `${officialId} 应返回 400`);
      assert.match(denied.json.error, /官方内置预设/);
    }

    // 4) 非法模板变量返回 400
    const badVar = await call("/dsh-preset-editor/preview", "POST", {
      preset: makePreset("bad-var", {
        entries: [{ id: "e1", role: "system", text: "目录 {{cwd}}", enabled: true }],
      }),
    });
    assert.equal(badVar.status, 400);
    assert.match(badVar.json.error, /cwd/);
  } finally {
    for (const c of cleanups.reverse()) {
      try {
        await c();
      } catch {}
    }
  }
});

test("previewPresetContext：缺少 systemPrompt.assemble 时优雅降级为静态预览", async () => {
  const res = await hostIndex.previewPresetContext(
    {
      get: () => undefined,
      agentPresets: {},
    },
    null,
    makePreset("fallback-test", { removeHarnessIdentity: true }),
  );
  assert.equal(res.ok, true);
  assert.equal(res.mode, "fallback");
  assert.equal(res.resolvedModel.source, "placeholder");
  assert.equal(res.harnessIdentityActive, false);
  assert.equal(res.progressUpdatesActive, true);
  assert.equal(res.harnessSourceActive, true);
  assert.match(res.systemPromptText, /^你是 <model>（<provider>）助手。/);
  assert.match(res.systemPromptText, /Send the user a 1–2 sentence update/);
  assert.match(res.systemPromptText, /DeepSeek Harness implementation checkout/);
  assert.equal(res.warnings.length, 1);
  assert.equal(res.assembledMessages.length, 3);

  const resAllOff = await hostIndex.previewPresetContext(
    { get: () => undefined, agentPresets: {} },
    null,
    makePreset("fallback-all-off", {
      removeHarnessIdentity: true,
      removeDefaultPersona: true,
      removeProgressUpdates: true,
      removeFileReference: true,
      removeDeliverableFileReferences: true,
      removeHarnessSource: true,
      removeWebSurface: true,
      entries: [{ id: "e-sys", role: "system", text: "   ", enabled: true }],
    }),
  );
  assert.equal(resAllOff.harnessIdentityActive, false);
  assert.equal(resAllOff.defaultPersonaActive, false);
  assert.equal(resAllOff.progressUpdatesActive, false);
  assert.equal(resAllOff.fileReferenceActive, false);
  assert.equal(resAllOff.deliverableFileReferencesActive, false);
  assert.equal(resAllOff.harnessSourceActive, false);
  assert.equal(resAllOff.webSurfaceActive, false);
  assert.equal(resAllOff.systemPromptText, "");
  assert.equal(
    resAllOff.runtimeDynamicNotes.some((n) => n.name === "context:file-reference"),
    false,
  );
});
