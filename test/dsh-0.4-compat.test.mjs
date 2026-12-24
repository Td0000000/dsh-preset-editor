// DSH 0.4.0-alpha.1 兼容性回归：预设插件行必须只引用当前发行确实提供的包。
import assert from "node:assert/strict";
import test from "node:test";
import * as core from "../lib/core.js";
import { AVAILABLE_TOOLS, buildToolRows, getDefaultToolIds } from "../lib/tools.js";

const preset = {
  id: "compat",
  name: "兼容性预设",
  enabledTools: getDefaultToolIds(),
  entries: [{ id: "sys", role: "system", text: "hello", enabled: true }],
};

test("0.4 工具行：不再生成 DSH 已移除的 workflow / Ralph 插件行", () => {
  const rows = buildToolRows(getDefaultToolIds(), {});
  const flat = rows.flatMap((row) => (Array.isArray(row.config) ? row.config : [row]));
  assert.equal(flat.some((row) => row?.id === "workflow-ptc"), false);
  assert.equal(flat.some((row) => row?.id === "tool-workflow"), false);
  assert.equal(flat.some((row) => String(row?.name || "").includes("workflow")), false);
  assert.equal(AVAILABLE_TOOLS.some((tool) => tool.id === "tool-subagent" && /工作流/.test(tool.description)), false);
});

test("0.4 工具行：子代理行按官方 standard 平铺，并保留 spawn / fork 配置", () => {
  const rows = buildToolRows(["tool-subagent"], {});
  assert.deepEqual(
    rows.map((row) => row.id),
    ["tool-subagent-control", "tool-subagent", "tool-subagent-fork"],
  );
  assert.equal(rows.some((row) => row.id === "delegation"), false);
  assert.deepEqual(rows.find((row) => row.id === "tool-subagent")?.config, {
    provider: "spawn",
    toolName: "subagent",
    modelSelection: true,
    modelDiscovery: true,
  });
  assert.deepEqual(rows.find((row) => row.id === "tool-subagent-fork")?.config, {
    provider: "fork",
    toolName: "subagent_fork",
  });
});

test("0.4 预设行：包含官方进度提示；技能目录按宿主能力快照注入", () => {
  const withSkills = core.buildPresetPlugins(preset, {
    builtinSkillDirs: ["C:/dsh/dsh-agent-preset/skills"],
  });
  assert.ok(withSkills.some((row) => row.id === "progress-updates" && row.name === "@deepseek-ai/dsh-progress-updates"));
  const skillRow = withSkills.find((row) => row.id === "skill-filesystem");
  assert.deepEqual(skillRow?.config, { customSkillDirs: ["C:/dsh/dsh-agent-preset/skills"] });

  const withoutSkills = core.buildPresetPlugins(preset, {});
  assert.deepEqual(withoutSkills.find((row) => row.id === "skill-filesystem"), {
    id: "skill-filesystem",
    name: "@deepseek-ai/dsh-skill-filesystem",
  });
});

test("0.4 预设定义：团队联动直接写顶层 tool-subagent 的 allowedAgentPresets", () => {
  const plugins = core.buildPresetPlugins(
    {
      ...preset,
      enabledTools: ["tool-subagent", "preset-team"],
      team: {
        enabled: true,
        autoEnableBoard: true,
        mode: "on-demand",
        members: [{ name: "coder", role: "code", presetId: "standard" }],
      },
    },
    { agentPresets: true },
  );
  const subRow = plugins.find((row) => row.id === "tool-subagent");
  assert.ok(subRow, "顶层应存在 tool-subagent 行");
  assert.deepEqual(subRow.config.allowedAgentPresets, ["standard"]);
  assert.equal(plugins.some((row) => row.id === "delegation"), false);
});
