// 预设级固定子 Agent 团队与共享任务面板测试
// 运行：node --test test/preset-team.test.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "dsh-preset-editor-team-"));
process.env.DSH_HOME = tmpHome;

const core = await import("../lib/core.js");
const tools = await import("../lib/tools.js");
const teamPlugin = await import("../lib/team-plugin.js");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

function storeFile() {
  return path.join(tmpHome, "preset-editor.json");
}

function writeDoc(doc) {
  fs.writeFileSync(storeFile(), JSON.stringify(doc, null, 2), "utf8");
}

function basePreset(id = "lead-team", extra = {}) {
  return {
    id,
    name: id,
    description: "",
    order: 100,
    enabledTools: ["time-context", "tool-subagent"],
    entries: [{ id: "e-1", role: "system", text: "You are the team lead.", enabled: true }],
    ...extra,
  };
}

test.beforeEach(() => {
  writeDoc({ version: 3, presets: {}, presetModels: {}, projectDefaults: { enabled: false, rules: [] } });
});

test("全局隔离检查：cordis.patch.yml 禁止挂载 team-plugin / dsh-agent-team，package.json 导出 ./team-plugin", () => {
  const patchText = fs.readFileSync(path.join(repoRoot, "cordis.patch.yml"), "utf8");
  assert.equal(patchText.includes("team-plugin"), false, "cordis.patch.yml 严禁全局挂载 team-plugin");
  assert.equal(patchText.includes("dsh-agent-team"), false, "cordis.patch.yml 严禁全局挂载 dsh-agent-team");
  assert.equal(patchText.includes("dsh-tool-agent-team"), false, "cordis.patch.yml 严禁全局挂载 dsh-tool-agent-team");

  const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf8"));
  assert.equal(pkg.exports?.["./team-plugin"], "./lib/team-plugin.js");
  assert.ok(fs.existsSync(path.join(repoRoot, "lib/team-plugin.js")));

  const teamTool = tools.AVAILABLE_TOOLS.find((t) => t.id === "preset-team");
  assert.ok(teamTool, "AVAILABLE_TOOLS 应包含 preset-team");
  assert.equal(teamTool.defaultEnabled, false, "preset-team 默认关闭");
  assert.equal(tools.getDefaultToolIds().includes("preset-team"), false);
});

test("向后兼容与未勾选严格隔离：旧文档无 team 字段正常加载，未勾选 preset-team 不生成团队行", () => {
  writeDoc({
    version: 3,
    presets: {
      legacy: {
        id: "legacy",
        name: "旧版预设",
        enabledTools: ["time-context", "tool-subagent"],
        entries: [{ id: "1", role: "system", text: "hello", enabled: true }],
      },
    },
  });
  const doc = core.loadPresetsDoc();
  assert.equal(doc.presets.legacy.team, undefined, "旧版预设应保持无 team 字段");

  const legacyPlugins = core.buildPresetPlugins(doc.presets.legacy, { agentPresets: true });
  assert.equal(legacyPlugins.some((p) => p.name === "dsh-preset-editor/team-plugin"), false);
  const legacySubagent = legacyPlugins.find((p) => p.id === "tool-subagent");
  assert.equal(legacySubagent?.config?.allowedAgentPresets, undefined);

  // 即使历史配置里曾留有成员，只要未勾选 preset-team，buildPresetPlugins 也绝不注入
  const uncheckedWithDraft = core.normalizePreset(
    basePreset("unchecked", {
      enabledTools: ["time-context", "tool-subagent"],
      team: {
        enabled: false,
        autoEnableBoard: true,
        mode: "on-demand",
        members: [{ name: "reviewer", role: "review", presetId: "standard" }],
      },
    }),
  );
  const uncheckedPlugins = core.buildPresetPlugins(uncheckedWithDraft, { agentPresets: true });
  assert.equal(uncheckedPlugins.some((p) => p.name === "dsh-preset-editor/team-plugin"), false);
  assert.equal(uncheckedPlugins.some((p) => p.id === "team-subagent-control"), false);
  const uncheckedSub = uncheckedPlugins.find((p) => p.id === "tool-subagent");
  assert.equal(uncheckedSub?.config?.allowedAgentPresets, undefined);

  // 显式传 enabledTools（未包含 preset-team）但 team.enabled 仍为 true 时，enabledTools 优先（team.enabled 收敛为 false）
  const normFromTools = core.normalizePresetTeam(
    { enabled: true, members: [{ name: "reviewer", role: "review", presetId: "standard" }] },
    ["time-context"],
  );
  assert.equal(normFromTools.enabled, false);
  assert.equal(core.normalizePresetTeam({ enabled: true, members: [] }).enabled, true);
});

test("取消勾选 preset-team 但保留含已删/无效 presetId 的草稿成员时可正常保存且不注入团队插件行", async () => {
  const saved = await core.savePreset(
    basePreset("draft-kept", {
      enabledTools: ["time-context", "tool-subagent"],
      team: {
        enabled: true,
        autoEnableBoard: true,
        mode: "on-demand",
        members: [{ name: "reviewer", role: "review", presetId: "deleted-or-missing-preset" }],
      },
    }),
    { isPresetAvailable: () => false },
  );
  assert.equal(saved.preset.team.enabled, false);
  assert.equal(saved.preset.team.members.length, 1);
  assert.equal(saved.preset.team.members[0].presetId, "deleted-or-missing-preset");

  const plugins = core.buildPresetPlugins(saved.preset, { agentPresets: true });
  assert.equal(plugins.some((p) => p.name === "dsh-preset-editor/team-plugin"), false);
  assert.equal(plugins.some((p) => p.id === "team-subagent-control"), false);
});

test("勾选 preset-team 后 buildPresetPlugins 正确注入 team-plugin、联动 allowedAgentPresets 与有效模型", () => {
  const teamPreset = core.normalizePreset(
    basePreset("lead-team", {
      enabledTools: ["time-context", "tool-subagent", "preset-team"],
      team: {
        enabled: true,
        autoEnableBoard: true,
        mode: "on-demand",
        members: [
          {
            name: " Reviewer ",
            role: "代码审查",
            presetId: "review-preset",
            model: { provider: "deepseek", model: "deepseek-reasoner", reasoningEffort: "high" },
            maxDepth: 1,
            writeScope: "只读",
          },
          {
            name: "coder",
            role: "功能实现",
            presetId: "coder-preset",
          },
          {
            name: "tester",
            role: "测试验证",
            presetId: "review-preset",
          },
        ],
      },
    }),
  );

  const plugins = core.buildPresetPlugins(teamPreset, {
    agentPresets: true,
    findPresetModel: (id) =>
      id === "coder-preset" ? { provider: "deepseek", model: "deepseek-chat" } : undefined,
  });

  const teamRow = plugins.find((p) => p.name === "dsh-preset-editor/team-plugin");
  assert.ok(teamRow, "勾选 preset-team 后应生成 dsh-preset-editor/team-plugin 行");
  assert.equal(teamRow.config.presetId, "lead-team");
  assert.equal(teamRow.config.autoEnableBoard, true);
  assert.equal(teamRow.config.mode, "on-demand");
  assert.equal(teamRow.config.members.length, 3);
  assert.equal(teamRow.config.members[0].name, "reviewer");
  assert.deepEqual(teamRow.config.members[0].effectiveModel, {
    provider: "deepseek",
    model: "deepseek-reasoner",
    reasoningEffort: "high",
  });
  assert.deepEqual(teamRow.config.members[1].effectiveModel, {
    provider: "deepseek",
    model: "deepseek-chat",
  });
  assert.equal(teamRow.config.members[2].effectiveModel, undefined);

  // tool-subagent 联动 allowedAgentPresets（去重）
  const subRow = plugins.find((p) => p.id === "tool-subagent");
  assert.deepEqual(subRow?.config?.allowedAgentPresets, ["review-preset", "coder-preset"]);
  assert.equal(plugins.some((p) => p.id === "team-subagent-control"), false, "已有 tool-subagent 时不重复挂载 control");

  // 若未勾选 tool-subagent 但勾选了 preset-team，补充 tool-subagent-control（提供 send_message/list_agents/wait_agent）
  const onlyTeamPreset = core.normalizePreset(
    basePreset("only-team", {
      enabledTools: ["time-context", "preset-team"],
      team: { enabled: true, autoEnableBoard: true, members: [{ name: "coder", role: "code", presetId: "standard" }] },
    }),
  );
  const onlyTeamPlugins = core.buildPresetPlugins(onlyTeamPreset, { agentPresets: true });
  assert.ok(onlyTeamPlugins.some((p) => p.id === "team-subagent-control"));
  assert.ok(onlyTeamPlugins.some((p) => p.name === "dsh-preset-editor/team-plugin"));
});

test("team 校验：成员名规范化/保留名/重复/非法格式、子预设存在性、maxDepth 校验", async () => {
  await core.savePreset(basePreset("worker-a"));

  // 合法成员名自动 trim + lowercase
  const saved = await core.savePreset(
    basePreset("lead-ok", {
      enabledTools: ["time-context", "preset-team"],
      team: {
        enabled: true,
        members: [{ name: "  Worker-1 ", role: "impl", presetId: "worker-a", maxDepth: 1 }],
      },
    }),
    { isPresetAvailable: (id) => id === "worker-a" || id === "standard" },
  );
  assert.equal(saved.preset.team.members[0].name, "worker-1");

  // 保留名 lead 拒绝
  assert.throws(
    () =>
      core.normalizePreset(
        basePreset("bad-lead", {
          enabledTools: ["preset-team"],
          team: { enabled: true, members: [{ name: "lead", role: "x", presetId: "worker-a" }] },
        }),
      ),
    /lead/,
  );

  // 非法字符拒绝
  assert.throws(
    () =>
      core.normalizePreset(
        basePreset("bad-char", {
          enabledTools: ["preset-team"],
          team: { enabled: true, members: [{ name: "bad_name", role: "x", presetId: "worker-a" }] },
        }),
      ),
    /不合法/,
  );

  // 团队内重复成员名拒绝
  assert.throws(
    () =>
      core.normalizePreset(
        basePreset("dup-member", {
          enabledTools: ["preset-team"],
          team: {
            enabled: true,
            members: [
              { name: "reviewer", role: "r1", presetId: "worker-a" },
              { name: "Reviewer", role: "r2", presetId: "worker-a" },
            ],
          },
        }),
      ),
    /重复/,
  );

  // 成员引用的 presetId 不存在时保存报错
  await assert.rejects(
    core.savePreset(
      basePreset("missing-ref", {
        enabledTools: ["preset-team"],
        team: {
          enabled: true,
          members: [{ name: "reviewer", role: "r", presetId: "non-existent" }],
        },
      }),
      { isPresetAvailable: (id) => id === "worker-a" },
    ),
    /不存在/,
  );

  // 非法 maxDepth 拒绝
  assert.throws(
    () =>
      core.normalizePreset(
        basePreset("bad-depth", {
          enabledTools: ["preset-team"],
          team: {
            enabled: true,
            members: [{ name: "reviewer", role: "r", presetId: "worker-a", maxDepth: -1 }],
          },
        }),
      ),
    /maxDepth/,
  );
});

test("deletePreset 级联清理其它预设 team.members 中引用该预设的条目，planPresetDeletion 预览影响", async () => {
  await core.savePreset(basePreset("worker-review"));
  await core.savePreset(basePreset("worker-code"));
  await core.savePreset(
    basePreset("lead-team", {
      enabledTools: ["time-context", "preset-team"],
      team: {
        enabled: true,
        autoEnableBoard: true,
        members: [
          { name: "reviewer", role: "review", presetId: "worker-review" },
          { name: "coder", role: "code", presetId: "worker-code" },
        ],
      },
    }),
  );

  const plan = core.planPresetDeletion("worker-review");
  assert.equal(plan.affectedTeamMembers.length, 1);
  assert.equal(plan.affectedTeamMembers[0].presetId, "lead-team");
  assert.deepEqual(plan.affectedTeamMembers[0].members, ["reviewer"]);

  const deleted = await core.deletePreset("worker-review");
  assert.equal(deleted.removedTeamMembers.length, 1);
  assert.deepEqual(deleted.removedTeamMembers[0].members, ["reviewer"]);

  const doc = core.loadPresetsDoc();
  assert.deepEqual(
    doc.presets["lead-team"].team.members.map((m) => m.name),
    ["coder"],
    "被删除预设对应的成员应级联清理，其它成员保留",
  );
});

test("导入与导出无损保留 team 配置，且校验成员引用的子预设", async () => {
  await core.savePreset(basePreset("worker-review"));
  const { preset: saved } = await core.savePreset(
    basePreset("lead-team", {
      enabledTools: ["time-context", "tool-subagent", "preset-team"],
      team: {
        enabled: true,
        autoEnableBoard: false,
        mode: "on-demand",
        members: [
          {
            name: "reviewer",
            role: "代码审查",
            presetId: "worker-review",
            model: { provider: "deepseek", model: "deepseek-reasoner" },
            maxDepth: 2,
            writeScope: "仅读",
          },
        ],
      },
    }),
  );

  const exportedSingle = core.exportPreset("lead-team");
  assert.deepEqual(exportedSingle.team, saved.team);

  // 清空后作为整包导入
  const fullBackup = {
    version: 3,
    presets: {
      "worker-review": core.exportPreset("worker-review"),
      "lead-team": exportedSingle,
    },
  };
  writeDoc({ version: 3, presets: {}, presetModels: {}, projectDefaults: { enabled: false, rules: [] } });
  const importedDoc = await core.importPresetData(fullBackup);
  assert.deepEqual(importedDoc.presets["lead-team"].team, saved.team);

  // 导入引用不存在子预设的团队应报错
  await assert.rejects(
    core.importPresetData(
      basePreset("orphan-team", {
        enabledTools: ["preset-team"],
        team: { enabled: true, members: [{ name: "ghost", role: "x", presetId: "missing-sub" }] },
      }),
      { isPresetAvailable: () => false },
    ),
    /不存在/,
  );
});

test("team-plugin 运行时：可选服务优雅降级、自动开启任务板、模型切换与双端 effect 清理", async () => {
  // 1) 缺失可选服务时绝不抛错（inject 为空，ctx.get 返回 undefined）
  assert.deepEqual(teamPlugin.inject, []);
  const emptyCleanups = [];
  const bareCtx = {
    effect: (fn) => {
      const c = fn();
      if (typeof c === "function") emptyCleanups.push(c);
      return () => {};
    },
    inject: () => () => {},
    get: () => undefined,
    on: () => () => {},
  };
  assert.doesNotThrow(() => teamPlugin.apply(bareCtx, { presetId: "p1", members: [] }));
  for (const fn of emptyCleanups) fn();

  // 2) 完整运行时模拟：验证 section / tools / autoEnableBoard / team_delegate / subagent/start 模型联动 / cleanup
  const handlers = new Map();
  const registeredSections = [];
  const registeredTools = new Map();
  const pluginCleanups = [];
  const agentEffectCleanups = [];
  const setEnabledCalls = [];
  const startActivationCalls = [];
  const sendMessageCalls = [];
  const selectModelCalls = [];
  const agentsMap = new Map();
  const descendants = [];
  let boardEnabled = false;

  const rootAgent = {
    id: "root-1",
    session: { id: "root-1", header: { id: "root-1", origin: "user" } },
    model: {
      current: () => ({ provider: "deepseek", model: "deepseek-chat" }),
      select: () => {},
    },
    ctx: {
      effect: (fn) => {
        const c = fn();
        let disposed = false;
        return () => {
          if (disposed) return;
          disposed = true;
          agentEffectCleanups.push(c);
          if (typeof c === "function") c();
        };
      },
    },
  };
  agentsMap.set(rootAgent.id, rootAgent);

  const subagents = {
    rootOf: (a) => (a === rootAgent ? rootAgent : rootAgent),
    namesOf: (a) => ({ self: a.name || "reviewer", parent: "lead" }),
    listDescendants: async () => descendants,
    resolveMaxDepth: (d) => d,
    startActivation: async (spec) => {
      startActivationCalls.push(spec);
      const childId = "child-" + startActivationCalls.length;
      descendants.push({ id: childId, parentId: spec.parent.id, name: spec.name, path: spec.name });
      return { childId, name: spec.name, messageId: "msg-1" };
    },
    sendMessage: async (sender, targetId, content) => {
      sendMessageCalls.push({ sender: sender.id, targetId, content });
      return "msg-cont";
    },
    selectModel: async (childId, selection) => {
      selectModelCalls.push({ childId, selection });
      return selection;
    },
  };

  const agentTeams = {
    isEnabled: () => boardEnabled,
    setEnabled: async (agent, enabled) => {
      setEnabledCalls.push({ agentId: agent.id, enabled });
      boardEnabled = enabled;
    },
  };

  const services = {
    systemPrompt: {
      getSectionOrder: () => 600,
      section: (def) => {
        registeredSections.push(def);
        return () => {};
      },
    },
    tools: {
      register: (def) => {
        registeredTools.set(def.name, def);
        return () => {
          registeredTools.delete(def.name);
        };
      },
    },
    agents: {
      get: (id) => agentsMap.get(id),
      list: () => [...agentsMap.values()],
      turnBoundaryOf: () => ({ openTurnStartSeq: null, lastTurn: 0 }),
    },
    agentTeams,
    subagents,
    agentPresets: {
      composedPreset: () => "lead-team",
    },
    llm: {
      resolveCallConfig: async (cfg) => cfg,
    },
  };

  const makeCtx = () => ({
    logger: { warn: () => {} },
    get: (k) => services[k],
    effect: (fn) => {
      const c = fn();
      if (typeof c === "function") pluginCleanups.push(c);
      return () => {};
    },
    on: (event, handler) => {
      if (!handlers.has(event)) handlers.set(event, []);
      handlers.get(event).push(handler);
      return () => {};
    },
    inject: (deps, cb) => {
      const childCtx = {
        ...makeCtx(),
        ...Object.fromEntries(deps.map((d) => [d, services[d]])),
      };
      cb(childCtx);
      return () => {};
    },
  });

  teamPlugin.apply(makeCtx(), {
    presetId: "lead-team",
    autoEnableBoard: true,
    mode: "on-demand",
    members: [
      {
        name: "reviewer",
        role: "代码审查",
        presetId: "review-preset",
        effectiveModel: { provider: "deepseek", model: "deepseek-reasoner", reasoningEffort: "high" },
        maxDepth: 1,
        writeScope: "只读",
      },
    ],
  });

  // 等待 startup ensureBoardEnabled 微任务完成
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(boardEnabled, true, "根会话应自动开启共享任务面板");
  assert.equal(setEnabledCalls.length, 1);

  // 验证 systemPrompt section（interpolate: false + 花名册内容）
  assert.equal(registeredSections.length, 1);
  assert.equal(registeredSections[0].interpolate, false);
  const promptText = registeredSections[0].text({ agent: rootAgent });
  assert.ok(promptText.includes("reviewer"));
  assert.ok(promptText.includes("review-preset"));
  assert.ok(promptText.includes("deepseek/deepseek-reasoner"));
  assert.ok(promptText.includes("team_delegate"));

  // 验证工具注册与执行
  assert.ok(registeredTools.has("team_roster"));
  assert.ok(registeredTools.has("team_delegate"));

  const rosterOut = await registeredTools.get("team_roster").execute({}, { agent: rootAgent });
  assert.equal(rosterOut.boardEnabled, true);
  assert.equal(rosterOut.members[0].active, false);

  // 第一次委派 -> startActivation 并传入固定 presetId + agentOptions + maxDepth
  const started = await registeredTools.get("team_delegate").execute(
    { member: "reviewer", task: "请审查 lib/core.js" },
    { agent: rootAgent },
  );
  assert.equal(started.action, "started");
  assert.equal(startActivationCalls.length, 1);
  assert.equal(startActivationCalls[0].name, "reviewer");
  assert.equal(startActivationCalls[0].agentPreset, "review-preset");
  assert.deepEqual(startActivationCalls[0].agentOptions, {
    provider: "deepseek",
    model: "deepseek-reasoner",
    reasoningEffort: "high",
  });
  assert.equal(startActivationCalls[0].maxDepth, 1);

  // 再次委派同成员 -> 复用 sendMessage
  const continued = await registeredTools.get("team_delegate").execute(
    { member: "reviewer", task: "补充检查边界条件" },
    { agent: rootAgent },
  );
  assert.equal(continued.action, "continued");
  assert.equal(sendMessageCalls.length, 1);
  assert.equal(sendMessageCalls[0].targetId, "child-1");

  // 模拟直接通过标准 subagent 启动同名子代理（未显式切换模型） -> subagent/start 自动切换成员模型
  let childSelectedModel = null;
  const manualChild = {
    id: "child-manual",
    name: "reviewer",
    session: { id: "child-manual", header: { id: "child-manual", origin: "subagent", agentPreset: "review-preset" } },
    model: {
      current: () => ({ provider: "deepseek", model: "deepseek-chat" }),
      select: (sel) => {
        childSelectedModel = sel;
      },
    },
    ctx: { effect: () => () => {} },
  };
  agentsMap.set(manualChild.id, manualChild);
  for (const h of handlers.get("subagent/start") || []) {
    h({ id: manualChild.id, parentSessionId: rootAgent.id });
  }
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(childSelectedModel, {
    provider: "deepseek",
    model: "deepseek-reasoner",
    reasoningEffort: "high",
  });

  // 验证插件卸载清理 agent.ctx.effect
  for (const cleanup of pluginCleanups) cleanup();
  assert.ok(agentEffectCleanups.length >= 1, "插件卸载应清理所有 agent.ctx.effect");
});

test("成员内联 systemPrompt：数据规范化、导入导出保留与 buildPresetPlugins 透传", async () => {
  const { preset: saved } = await core.savePreset(
    basePreset("inline-lead", {
      enabledTools: ["tool-fs", "tool-subagent", "preset-team"],
      team: {
        enabled: true,
        autoEnableBoard: true,
        mode: "on-demand",
        members: [
          {
            name: "auditor",
            role: "安全审计",
            presetId: "standard",
            systemPrompt: "  你专责安全审计 {{unregistered_var}}，只输出可复现问题。  ",
          },
          {
            name: "helper",
            role: "辅助检查",
            presetId: "minimal",
            systemPrompt: "   ",
          },
        ],
      },
    }),
    { isPresetAvailable: (id) => id === "standard" || id === "minimal" },
  );

  assert.equal(saved.team.members[0].systemPrompt, "你专责安全审计 {{unregistered_var}}，只输出可复现问题。");
  assert.equal("systemPrompt" in saved.team.members[1], false, "纯空白 systemPrompt 应被省略");

  // 导出后再导入：无损保留 systemPrompt，且兼容旧版无 systemPrompt 成员
  const exported = core.exportPreset("inline-lead");
  writeDoc({ version: 3, presets: {}, presetModels: {}, projectDefaults: { enabled: false, rules: [] } });
  const importedDoc = await core.importPresetData(exported, {
    onConflict: "overwrite",
    isPresetAvailable: (id) => id === "standard" || id === "minimal",
  });
  const importedLead = importedDoc.presets["inline-lead"];
  assert.ok(importedLead);
  assert.equal(
    importedLead.team.members[0].systemPrompt,
    "你专责安全审计 {{unregistered_var}}，只输出可复现问题。",
  );

  // 向后兼容：缺少 systemPrompt 字段的旧版成员仍正常加载
  assert.equal("systemPrompt" in importedLead.team.members[1], false);

  // buildPresetPlugins 透传内联 systemPrompt 到 dsh-preset-editor/team-plugin
  const plugins = core.buildPresetPlugins(importedLead, { agentPresets: true });
  const teamRow = plugins.find((p) => p.name === "dsh-preset-editor/team-plugin");
  assert.ok(teamRow);
  const teamCfg = teamRow.config;
  assert.equal(teamCfg.members[0].presetId, "standard");
  assert.equal(
    teamCfg.members[0].systemPrompt,
    "你专责安全审计 {{unregistered_var}}，只输出可复现问题。",
  );
  assert.equal("systemPrompt" in teamCfg.members[1], false);
});

test("成员内联 systemPrompt 运行时严格隔离：仅目标子代理可见，恢复重连生效，销毁/卸载清理", async () => {
  const registeredSections = [];
  const childSections = [];
  const registeredTools = new Map();
  const handlers = new Map();
  const pluginCleanups = [];
  const childEffectDisposers = [];

  const rootAgent = {
    id: "root-inline",
    session: { id: "root-inline", header: { id: "root-inline", origin: "user" } },
    ctx: { effect: () => () => {} },
  };
  const childAuditor = {
    id: "child-auditor",
    name: "auditor",
    session: { id: "child-auditor", header: { id: "child-auditor", origin: "subagent", agentPreset: "standard" } },
    ctx: {
      systemPrompt: {
        getSectionOrder: () => 500,
        section: (def) => {
          childSections.push({ owner: "child-auditor", def, disposed: false });
          return () => {
            const rec = childSections.find((s) => s.def === def);
            if (rec) rec.disposed = true;
          };
        },
      },
      effect: (fn) => {
        const clean = fn();
        const wrapper = () => {
          if (typeof clean === "function") clean();
        };
        childEffectDisposers.push(wrapper);
        return wrapper;
      },
    },
  };
  const siblingCoder = {
    id: "child-coder",
    name: "coder",
    session: { id: "child-coder", header: { id: "child-coder", origin: "subagent", agentPreset: "standard" } },
    ctx: { effect: () => () => {} },
  };
  const unrelatedStandardSession = {
    id: "other-standard-session",
    session: { id: "other-standard-session", header: { id: "other-standard-session", origin: "user", agentPreset: "standard" } },
    ctx: { effect: () => () => {} },
  };

  const agentsMap = new Map([
    [rootAgent.id, rootAgent],
    [childAuditor.id, childAuditor],
    [siblingCoder.id, siblingCoder],
    [unrelatedStandardSession.id, unrelatedStandardSession],
  ]);

  const services = {
    systemPrompt: {
      getSectionOrder: () => 600,
      section: (def) => {
        registeredSections.push(def);
        return () => {};
      },
    },
    tools: {
      register: (def) => {
        registeredTools.set(def.name, def);
        return () => registeredTools.delete(def.name);
      },
    },
    agents: {
      get: (id) => agentsMap.get(id),
      list: () => [...agentsMap.values()],
      turnBoundaryOf: () => null,
    },
    subagents: {
      rootOf: (a) => {
        if (a?.session?.header?.origin === "subagent") return rootAgent;
        return a;
      },
      namesOf: (a) => ({ self: a.name || a.id, ancestors: [] }),
      listDescendants: async () => [],
      resolveMaxDepth: (d) => d,
      startActivation: async (spec) => {
        const child = spec.name === "auditor" ? childAuditor : siblingCoder;
        for (const h of handlers.get("subagent/start") || []) {
          h({ id: child.id, parentSessionId: rootAgent.id });
        }
        return { childId: child.id, name: spec.name, messageId: "msg-inline-1" };
      },
    },
    agentPresets: {
      composedPreset: (c) => (c === rootAgent.ctx ? "lead-inline" : "standard"),
    },
    agentTeams: {
      isEnabled: () => true,
      setEnabled: async () => {},
    },
  };

  const makeCtx = () => ({
    logger: { warn: () => {} },
    get: (k) => services[k],
    effect: (fn) => {
      const c = fn();
      if (typeof c === "function") pluginCleanups.push(c);
      return () => {};
    },
    on: (event, handler) => {
      if (!handlers.has(event)) handlers.set(event, []);
      handlers.get(event).push(handler);
      return () => {};
    },
    inject: (deps, cb) => {
      const childCtx = {
        ...makeCtx(),
        ...Object.fromEntries(deps.map((d) => [d, services[d]])),
      };
      cb(childCtx);
      return () => {};
    },
  });

  teamPlugin.apply(makeCtx(), {
    presetId: "lead-inline",
    autoEnableBoard: true,
    mode: "on-demand",
    members: [
      {
        name: "auditor",
        role: "安全审计",
        presetId: "standard",
        systemPrompt: "AUDITOR_ONLY_INLINE_PROMPT {{raw_braces_ok}}",
      },
      {
        name: "coder",
        role: "编码实现",
        presetId: "standard",
      },
    ],
  });

  // team_roster 返回 hasSystemPrompt 标记
  const rosterOut = await registeredTools.get("team_roster").execute({}, { agent: rootAgent });
  assert.equal(rosterOut.members.find((m) => m.name === "auditor")?.hasSystemPrompt, true);
  assert.equal(rosterOut.members.find((m) => m.name === "coder")?.hasSystemPrompt, false);

  // 通过 team_delegate 启动 auditor（底座为 standard）
  await registeredTools.get("team_delegate").execute(
    { member: "auditor", task: "请审计鉴权逻辑" },
    { agent: rootAgent },
  );

  // 验证 child.ctx.systemPrompt.section 被注册且仅注册 1 次、interpolate: false
  assert.equal(childSections.length, 1);
  assert.equal(childSections[0].def.name, "preset-team:member-prompt");
  assert.equal(childSections[0].def.interpolate, false);
  assert.equal(childSections[0].def.text({ agent: childAuditor }), "AUDITOR_ONLY_INLINE_PROMPT {{raw_braces_ok}}");
  // 同底座兄弟子代理、Lead、普通 standard 会话均不可见
  assert.equal(childSections[0].def.text({ agent: siblingCoder }), "");
  assert.equal(childSections[0].def.text({ agent: rootAgent }), "");
  assert.equal(childSections[0].def.text({ agent: unrelatedStandardSession }), "");
  assert.equal(childSections[0].disposed, false);

  // 模拟 agent/disposed -> 应立即清理该子代理的内联 section
  for (const h of handlers.get("agent/disposed") || []) {
    h({ agent: childAuditor });
  }
  assert.equal(childSections[0].disposed, true);

  // 模拟冷恢复（agent/created with origin: "subagent"）-> 重新向新实例注入
  const restoredAuditor = {
    id: "child-auditor-restored",
    name: "auditor",
    session: { id: "child-auditor-restored", header: { id: "child-auditor-restored", origin: "subagent", agentPreset: "standard" } },
    ctx: {
      systemPrompt: childAuditor.ctx.systemPrompt,
      effect: childAuditor.ctx.effect,
    },
  };
  for (const h of handlers.get("agent/created") || []) {
    h({ agent: restoredAuditor, source: "resume" });
  }
  assert.equal(childSections.length, 2);
  assert.equal(childSections[1].def.text({ agent: restoredAuditor }), "AUDITOR_ONLY_INLINE_PROMPT {{raw_braces_ok}}");
  assert.equal(childSections[1].disposed, false);

  // 模拟插件卸载 -> 双端清理 disposer 应全部执行
  for (const cleanup of pluginCleanups) cleanup();
  assert.equal(childSections[1].disposed, true);
});

test("subagentOnly：规范化、向后兼容、导入导出与目录默认双向拦截", async () => {
  // 1) 默认主预设省略 subagentOnly（向后兼容）；subagentOnly: true 持久化保留
  const { preset: mainP } = await core.savePreset(basePreset("main-p"));
  assert.equal("subagentOnly" in mainP, false);

  const { preset: subP } = await core.savePreset(
    basePreset("sub-auditor", {
      subagentOnly: true,
      enabledTools: ["time-context", "tool-fs-search"],
      model: { provider: "deepseek", model: "deepseek-reasoner", reasoningEffort: "high" },
      entries: [
        { id: "e-1", role: "system", text: "你是子 Agent 专属审计员", enabled: true },
        { id: "e-2", role: "user", text: "只检查安全边界", enabled: true },
        { id: "e-3", role: "assistant", text: "收到，仅输出可执行证据。", enabled: true },
      ],
    }),
  );
  assert.equal(subP.subagentOnly, true);

  // 2) 导入/导出无损保留 subagentOnly
  const exported = core.exportPreset("sub-auditor");
  assert.equal(exported.subagentOnly, true);
  writeDoc({ version: 3, presets: {}, presetModels: {}, projectDefaults: { enabled: false, rules: [] } });
  const importedDoc = await core.importPresetData(exported, { onConflict: "overwrite" });
  assert.equal(importedDoc.presets["sub-auditor"].subagentOnly, true);

  // 3) 目录默认禁止绑定 subagentOnly: true 预设
  const projDir = path.join(tmpHome, "proj-subagent-block");
  await assert.rejects(
    core.saveProjectDefaults(
      { enabled: true, rules: [{ path: projDir, presetId: "sub-auditor", enabled: true }] },
      { isPresetAvailable: (id) => id === "sub-auditor" || id === "standard" },
    ),
    /子 Agent 预设/,
  );

  // 4) 主预设已被目录规则引用时，禁止切换为 subagentOnly: true
  await core.savePreset(basePreset("bound-main"));
  await core.saveProjectDefaults(
    { enabled: true, rules: [{ path: projDir, presetId: "bound-main", enabled: true }] },
    { isPresetAvailable: (id) => id === "bound-main" || id === "standard" },
  );
  await assert.rejects(
    core.savePreset(
      basePreset("bound-main", { subagentOnly: true }),
      { onConflict: "overwrite" },
    ),
    /目录默认/,
  );

  // 5) 团队成员可以引用 subagentOnly 预设，且删除时级联清理团队成员引用
  await core.savePreset(
    basePreset("lead-with-sub", {
      enabledTools: ["time-context", "tool-subagent", "preset-team"],
      team: {
        enabled: true,
        members: [{ name: "auditor", role: "审计", presetId: "sub-auditor" }],
      },
    }),
    { isPresetAvailable: (id) => id === "sub-auditor" || id === "standard" },
  );

  const built = core.buildPresetPlugins(core.loadPresetsDoc().presets["lead-with-sub"], {
    agentPresets: true,
    findPresetModel: (id) => core.findPresetModelBinding(core.loadPresetsDoc(), id),
  });
  const subRow = built.find((p) => p.id === "tool-subagent");
  assert.deepEqual(subRow?.config?.allowedAgentPresets, ["sub-auditor"]);
  const teamRow = built.find((p) => p.name === "dsh-preset-editor/team-plugin");
  assert.deepEqual(teamRow?.config?.members?.[0]?.effectiveModel, {
    provider: "deepseek",
    model: "deepseek-reasoner",
    reasoningEffort: "high",
  });

  const plan = core.planPresetDeletion("sub-auditor");
  assert.equal(plan.affectedTeamMembers.length, 1);
  assert.equal(plan.affectedTeamMembers[0].presetId, "lead-with-sub");
  const delRes = await core.deletePreset("sub-auditor");
  assert.equal(delRes.removedTeamMembers.length, 1);
  assert.deepEqual(core.loadPresetsDoc().presets["lead-with-sub"].team.members, []);
});

test("subagentOnly 运行时：聊天选择器隐藏过滤、内部解析/子代理预填充/模型完整生效与卸载还原", async () => {
  const mainEntry = basePreset("visible-main", {
    name: "主对话预设",
    enabledTools: ["time-context", "tool-subagent", "preset-team"],
    team: {
      enabled: true,
      members: [{ name: "hidden-worker", role: "专职工作", presetId: "hidden-sub" }],
    },
  });
  const subEntry = basePreset("hidden-sub", {
    name: "子代理专用",
    subagentOnly: true,
    enabledTools: ["time-context", "tool-fs-search"],
    model: { provider: "deepseek", model: "deepseek-reasoner", reasoningEffort: "high" },
    entries: [
      { id: "e-1", role: "system", text: "HIDDEN_SUB_SYSTEM", enabled: true },
      { id: "e-2", role: "user", text: "HIDDEN_SUB_USER_PREFILL", enabled: true },
      { id: "e-3", role: "assistant", text: "HIDDEN_SUB_ASST_PREFILL", enabled: true },
    ],
  });
  writeDoc({
    version: 3,
    presets: {
      "hidden-sub": core.normalizePreset(subEntry),
      "visible-main": core.normalizePreset(mainEntry),
    },
    presetModels: {},
    projectDefaults: { enabled: false, rules: [] },
  });

  const hostIndex = await import("../lib/index.js");

  // 模拟真实 AgentPresetRegistry 类实例 + Cordis original Proxy 包装
  class FakeRegistry {
    async list() {
      return [
        { id: "standard", name: "standard", order: 10 },
        { id: "visible-main", name: "主对话预设", order: 100 },
        { id: "hidden-sub", name: "子代理专用", order: 100 },
      ];
    }
    async remoteExportList() {
      return {
        presets: (await this.list()).map((r) => ({ ...r, isDefault: r.id === "standard" })),
      };
    }
    async resolve(id) {
      return { id: id || "standard" };
    }
    composedPreset(agentCtx) {
      return agentCtx?.presetId;
    }
    async register() {
      return () => {};
    }
  }

  const realRegistry = new FakeRegistry();
  const proxiedRegistry = new Proxy(realRegistry, {
    get(target, prop, receiver) {
      if (prop === Symbol.for("cordis.original")) return target;
      return Reflect.get(target, prop, receiver);
    },
  });

  const cleanups = [];
  const events = new Map();
  const routes = [];
  const agentsById = new Map();
  const streamedRequests = [];

  const subAgent = {
    id: "sub-agent-1",
    session: { id: "sub-agent-1", header: { id: "sub-agent-1", origin: "subagent", agentPreset: "hidden-sub" } },
    ctx: { presetId: "hidden-sub" },
  };
  agentsById.set(subAgent.id, subAgent);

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
    agentPresets: proxiedRegistry,
    agents: {
      get: (id) => agentsById.get(id),
      turnBoundaryOf: () => ({ openTurnStartSeq: null, lastTurn: 0 }),
    },
    llm: {
      resolveCallConfig: async (c) => c,
      stream: async (opts) => {
        streamedRequests.push(opts);
        return { ok: true };
      },
    },
    tools: { getAll: () => [] },
    on: (ev, fn) => {
      if (!events.has(ev)) events.set(ev, []);
      events.get(ev).push(fn);
      return () => {};
    },
    effect: (fn) => {
      const c = fn();
      if (typeof c === "function") cleanups.push(c);
      return () => {};
    },
    inject: (deps, cb) => {
      if (Array.isArray(deps) && deps.includes("webServer")) cb(webHost);
      return () => {};
    },
    get: (name) => {
      if (name === "agentPresets") return proxiedRegistry;
      return undefined;
    },
  };

  hostIndex.apply(fakeCtx);
  try {
    await new Promise((r) => setTimeout(r, 20));

    // 1) remoteExportList（聊天选择器 & 官方设置默认预设出口）自动隐藏 subagentOnly 预设，但保留主预设与官方预设
    const remoteList = await proxiedRegistry.remoteExportList();
    assert.deepEqual(
      remoteList.presets.map((p) => p.id),
      ["standard", "visible-main"],
    );
    // 原型上的 method 未被污染（Gateway methodParameterNames 依赖原型链解析）
    assert.equal(Object.hasOwn(realRegistry, "remoteExportList"), true);
    assert.notEqual(FakeRegistry.prototype.remoteExportList, realRegistry.remoteExportList);

    // 2) 内部 agentPresets.list() 与 resolve("hidden-sub") 仍可正常访问
    const internalList = await proxiedRegistry.list();
    assert.deepEqual(internalList.map((p) => p.id), ["standard", "visible-main", "hidden-sub"]);
    assert.deepEqual(await proxiedRegistry.resolve("hidden-sub"), { id: "hidden-sub" });

    // 3) dsh-preset-editor 自己的 HTTP /state 接口完整返回全部预设并附带 subagentOnly 标记
    const stateRoute = routes.find((r) => r.path === "/dsh-preset-editor/state");
    assert.ok(stateRoute);
    let stateStatus = 0;
    let stateBody = "";
    await stateRoute.handler(
      { method: "GET", url: "/dsh-preset-editor/state" },
      {
        writeHead: (s) => {
          stateStatus = s;
        },
        end: (b) => {
          stateBody = b;
        },
      },
    );
    assert.equal(stateStatus, 200);
    const stateJson = JSON.parse(stateBody);
    const subRoster = stateJson.presetRoster.find((r) => r.id === "hidden-sub");
    const mainRoster = stateJson.presetRoster.find((r) => r.id === "visible-main");
    assert.equal(subRoster?.subagentOnly, true);
    assert.equal(mainRoster?.subagentOnly, false);

    // 4) 子代理使用 subagentOnly 预设时，llm/stream 请求级 user/assistant 预填充正常生效
    const llmHandlers = events.get("llm/stream") || [];
    assert.ok(llmHandlers.length >= 1);
    await llmHandlers[0](
      {
        sessionId: subAgent.id,
        provider: "deepseek",
        model: "deepseek-reasoner",
        messages: [
          { role: "system", content: "HIDDEN_SUB_SYSTEM" },
          { role: "user", content: "请开始任务" },
        ],
      },
      async () => {},
    );
    assert.equal(streamedRequests.length, 1);
    assert.deepEqual(
      streamedRequests[0].messages.map((m) => m.role),
      ["system", "user", "assistant", "user"],
    );
    assert.deepEqual(streamedRequests[0].messages[1].content, [
      { type: "text", text: "HIDDEN_SUB_USER_PREFILL" },
    ]);
    assert.deepEqual(streamedRequests[0].messages[2].content, [
      { type: "text", text: "HIDDEN_SUB_ASST_PREFILL" },
    ]);
  } finally {
    // 5) 插件卸载清理：恢复原始 remoteExportList 并释放 fs.watchFile
    for (const cleanup of cleanups) await cleanup();
  }
  assert.equal(Object.hasOwn(realRegistry, "remoteExportList"), false);
  const restoredList = await proxiedRegistry.remoteExportList();
  assert.deepEqual(restoredList.presets.map((p) => p.id), ["standard", "visible-main", "hidden-sub"]);
});

test("subagentModelGuide：默认空不注入、多选模型开关自动联动、无能力预设不注入、原文注入与全库导入导出", async () => {
  // 1) 默认空文档 -> subagentModelGuide 缺省且 normalizeDoc 视为无内容（空）
  const emptyDoc = core.normalizeDoc({ version: 3, presets: {} });
  assert.equal(emptyDoc.subagentModelGuide, undefined);

  // 全库导入导出保留
  const savedRes = await core.saveSubagentModelGuide("use flash for search\nuse reasoner {{raw}} for review");
  assert.equal(savedRes.subagentModelGuide, "use flash for search\nuse reasoner {{raw}} for review");
  const fullSnapshot = core.loadPresetsDoc();
  assert.equal(fullSnapshot.subagentModelGuide, "use flash for search\nuse reasoner {{raw}} for review");

  writeDoc({ version: 3, presets: {}, presetModels: {}, projectDefaults: { enabled: false, rules: [] } });
  const restored = await core.importPresetData({
    version: 3,
    presets: {},
    subagentModelGuide: "use flash for search\nuse reasoner {{raw}} for review",
  });
  assert.equal(restored.subagentModelGuide, "use flash for search\nuse reasoner {{raw}} for review");

  // 2) 运行时自动识别 + HTTP 路由 + 实时开关联动
  const hostIndex = await import("../lib/index.js");
  let selectionToggle = true;
  let selectionRoutes = [{ provider: "deepseek", model: "deepseek-reasoner" }];

  const standardAgent = {
    id: "agent-standard",
    ctx: {
      tools: {
        getAll: () => [
          { name: "list_subagent_models", parameters: { provider: {}, model: {} } },
          { name: "subagent", parameters: { prompt: {}, provider: {}, model: {} } },
        ],
      },
    },
  };
  const ptcAgent = {
    id: "agent-ptc",
    ctx: {},
  };
  const chatAgent = {
    id: "agent-chat",
    ctx: {
      tools: {
        getAll: () => [{ name: "web_search", parameters: { query: {} } }],
      },
    },
  };

  const registeredSections = [];
  const routes = [];
  const cleanups = [];

  const subagentModelSelection = {
    config: {
      enabled: { get: () => selectionToggle },
      allowedModels: { get: () => selectionRoutes },
    },
    allowedRoutes() {
      if (!selectionToggle) return undefined;
      if (selectionRoutes.length === 0) {
        throw new Error("enabled subagent model selection requires at least one allowed model");
      }
      return selectionRoutes;
    },
  };

  const fakeCtx = {
    agentPresets: {
      get defaultId() {
        return "standard";
      },
      list: async () => [{ id: "standard", name: "standard", order: 10 }],
      register: async () => () => {},
      resolve: async (id) => ({ id }),
      composedPreset: () => undefined,
    },
    agents: {
      get: () => undefined,
      turnBoundaryOf: () => ({ openTurnStartSeq: null, lastTurn: 0 }),
    },
    tools: {
      getAll: (scope) => {
        if (scope === ptcAgent) {
          return [{ name: "subagent", parameters: { properties: { prompt: {}, provider: {}, model: {} } } }];
        }
        return [];
      },
    },
    systemPrompt: {
      getSectionOrder: () => 700,
      section: (def) => {
        registeredSections.push(def);
        return () => {};
      },
    },
    on: () => () => {},
    effect: (fn) => {
      const c = fn();
      if (typeof c === "function") cleanups.push(c);
      return () => {};
    },
    inject: (deps, cb) => {
      if (Array.isArray(deps) && deps.includes("systemPrompt")) {
        cb({ systemPrompt: fakeCtx.systemPrompt });
      }
      if (Array.isArray(deps) && deps.includes("webServer")) {
        cb({
          effect: fakeCtx.effect,
          webServer: {
            register: (r) => {
              routes.push(r);
              return () => {};
            },
          },
        });
      }
      return () => {};
    },
    get: (k) => {
      if (k === "subagentModelSelection") return subagentModelSelection;
      if (k === "tools") return fakeCtx.tools;
      if (k === "agentPresets") return fakeCtx.agentPresets;
      return undefined;
    },
  };

  hostIndex.apply(fakeCtx);
  try {
    await new Promise((r) => setTimeout(r, 20));
    const guideSection = registeredSections.find((s) => s.name === "preset-editor:subagent-model-guide");
    assert.ok(guideSection);
    assert.equal(guideSection.interpolate, false);

    // A) 多选开启 + 文本非空 + standard / ptc（均具多模型子代理工具）-> 原样注入（无任何包装）
    assert.equal(guideSection.text({ agent: standardAgent }), "use flash for search\nuse reasoner {{raw}} for review");
    assert.equal(guideSection.text({ agent: ptcAgent }), "use flash for search\nuse reasoner {{raw}} for review");

    // B) chat 等无子代理多模型工具的会话 -> 不注入
    assert.equal(guideSection.text({ agent: chatAgent }), "");

    // C) DSH 开关关闭 -> 下一轮立即自动失效
    selectionToggle = false;
    assert.equal(guideSection.text({ agent: standardAgent }), "");

    // D) 开关打开但未授权任何模型（allowedRoutes 抛错）-> 也不注入
    selectionToggle = true;
    selectionRoutes = [];
    assert.equal(guideSection.text({ agent: standardAgent }), "");
    assert.equal(hostIndex.probeSubagentModelSelection(fakeCtx).enabled, false);

    // 恢复授权模型 -> 重新生效
    selectionRoutes = [{ provider: "deepseek", model: "deepseek-chat" }];
    assert.equal(guideSection.text({ agent: standardAgent }), "use flash for search\nuse reasoner {{raw}} for review");
    assert.equal(hostIndex.probeSubagentModelSelection(fakeCtx).enabled, true);

    // E) HTTP 接口保存清空 + /state 返回
    const postGuide = routes.find((r) => r.path === "/dsh-preset-editor/subagent-model-guide");
    const getState = routes.find((r) => r.path === "/dsh-preset-editor/state");
    assert.ok(postGuide && getState);

    const makePostReq = (obj) => {
      const s = (async function* () {
        yield Buffer.from(JSON.stringify(obj));
      })();
      s.method = "POST";
      return s;
    };

    let postBody = "";
    await postGuide.handler(makePostReq({ guide: "" }), { writeHead: () => {}, end: (b) => { postBody = b; } });
    const clearedJson = JSON.parse(postBody);
    assert.equal(clearedJson.ok, true);
    assert.equal(clearedJson.subagentModelGuide, "");
    // 内容为空时即使开关开启也不注入任何字符
    assert.equal(guideSection.text({ agent: standardAgent }), "");

    // 通过 HTTP 写入新说明并在 GET /state 检查
    await postGuide.handler(
      makePostReq({ guide: "model A -> fast\nmodel B -> deep" }),
      { writeHead: () => {}, end: (b) => { postBody = b; } },
    );
    assert.equal(JSON.parse(postBody).subagentModelGuide, "model A -> fast\nmodel B -> deep");

    let stateBody = "";
    await getState.handler(
      { method: "GET", url: "/dsh-preset-editor/state" },
      { writeHead: () => {}, end: (b) => { stateBody = b; } },
    );
    const stateJson = JSON.parse(stateBody);
    assert.equal(stateJson.subagentModelGuide, "model A -> fast\nmodel B -> deep");
    assert.equal(stateJson.subagentModelSelection.enabled, true);
    assert.equal(guideSection.text({ agent: standardAgent }), "model A -> fast\nmodel B -> deep");
  } finally {
    for (const cleanup of cleanups) await cleanup();
  }
});
