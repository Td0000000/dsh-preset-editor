// 预设级固定子 Agent 团队与共享任务板插件（由 dsh-preset-editor 仅在勾选预设中按需注入）。
//
// 设计原则：
// 1. 严禁在 cordis.patch.yml 中全局挂载；只由 lib/core.js 在启用 preset-team 的预设
//    隔离域内挂载，确保未勾选的自定义预设与官方预设完全不可见。
// 2. 可选服务优雅降级：export const inject = []，通过 ctx.inject(...) / ctx.get(...)
//    按需接入 tools、systemPrompt、agents、agentTeams、subagents、llm、agentPresets，
//    绝不因缺少某个宿主服务导致预设 pending/broken。
// 3. 妥善清理生命周期：agent.ctx.effect() 注册的句柄同时登记到插件自己的 ctx.effect()，
//    无论 Agent 销毁还是插件卸载/重挂载都能双端释放。

export const name = "dsh-preset-editor-team";
export const inject = [];

function sameModelSelection(left, right) {
  if (!left || !right) return false;
  return (
    left.provider === right.provider &&
    left.model === right.model &&
    (left.reasoningEffort || "") === (right.reasoningEffort || "")
  );
}

function formatModelText(model) {
  if (!model || !model.provider || !model.model) return "";
  return (
    `${model.provider}/${model.model}` +
    (model.reasoningEffort ? ` (effort: ${model.reasoningEffort})` : "")
  );
}

function normalizeMember(raw) {
  if (!raw || typeof raw !== "object") return null;
  const memberName = typeof raw.name === "string" ? raw.name.trim().toLowerCase() : "";
  const presetId = typeof raw.presetId === "string" ? raw.presetId.trim() : "";
  if (!memberName || !presetId) return null;
  const role = typeof raw.role === "string" ? raw.role.trim() : "";
  const model =
    raw.model && typeof raw.model === "object" && raw.model.provider && raw.model.model
      ? {
          provider: String(raw.model.provider),
          model: String(raw.model.model),
          ...(raw.model.reasoningEffort ? { reasoningEffort: String(raw.model.reasoningEffort) } : {}),
        }
      : undefined;
  const effectiveModel =
    raw.effectiveModel &&
    typeof raw.effectiveModel === "object" &&
    raw.effectiveModel.provider &&
    raw.effectiveModel.model
      ? {
          provider: String(raw.effectiveModel.provider),
          model: String(raw.effectiveModel.model),
          ...(raw.effectiveModel.reasoningEffort
            ? { reasoningEffort: String(raw.effectiveModel.reasoningEffort) }
            : {}),
        }
      : model;
  const maxDepth =
    Number.isSafeInteger(raw.maxDepth) && raw.maxDepth >= 0 ? raw.maxDepth : undefined;
  const writeScope = typeof raw.writeScope === "string" ? raw.writeScope.trim() : "";
  const systemPrompt = typeof raw.systemPrompt === "string" ? raw.systemPrompt.trim() : "";

  return {
    name: memberName,
    role,
    presetId,
    ...(model ? { model } : {}),
    ...(effectiveModel ? { effectiveModel } : {}),
    ...(maxDepth !== undefined ? { maxDepth } : {}),
    ...(writeScope ? { writeScope } : {}),
    ...(systemPrompt ? { systemPrompt } : {}),
  };
}

function buildRosterSectionText({ agent, presetId, autoEnableBoard, mode, members, boardEnabled }) {
  const isSubagent = agent?.session?.header?.origin === "subagent";
  const lines = [
    "## Preset Agent Team",
    "",
    `Mode: \`${mode}\` (on-demand spawning with fixed teammate roster).`,
    `Shared Task Board: ${
      boardEnabled === true
        ? "enabled (use `team_task_create`, `team_task_list`, `team_task_get`, `team_task_update`)."
        : autoEnableBoard
          ? "configured to auto-enable for root sessions when Team service is available."
          : "off by default (enable via Use Agent Teams if needed)."
    }`,
  ];

  if (members.length === 0) {
    lines.push("", "No fixed teammates are configured yet for this preset.");
  } else {
    lines.push("", "### Fixed Teammate Roster");
    for (const member of members) {
      const details = [`preset: \`${member.presetId}\``];
      const modelLabel = formatModelText(member.effectiveModel || member.model);
      if (modelLabel) details.push(`model: \`${modelLabel}\``);
      if (member.maxDepth !== undefined) details.push(`maxDepth: ${member.maxDepth}`);
      if (member.writeScope) details.push(`writeScope: ${member.writeScope}`);
      if (member.systemPrompt) details.push("inline systemPrompt configured");
      const rolePart = member.role ? ` — ${member.role}` : "";
      lines.push(`- \`${member.name}\`${rolePart} (${details.join(", ")})`);
    }
  }

  if (isSubagent) {
    lines.push(
      "",
      "### Teammate Collaboration SOP",
      "- Check shared tasks with `team_task_list` / `team_task_get` before modifying files, and claim ready work with `team_task_update`.",
      "- Respect your assigned `writeScope` and coordinate overlapping edits explicitly.",
      "- Report findings or completion back to `lead` via `send_message`.",
    );
  } else {
    lines.push(
      "",
      "### Lead Collaboration SOP",
      "- Decompose shared work onto the task board (`team_task_create`) with explicit `write_scopes` and `blocked_by` dependencies before delegating.",
      "- Spawn or continue configured teammates on demand via `team_delegate` (automatically applies each member's fixed `name`, `presetId`, dedicated model, and `maxDepth`).",
      "- Use `send_message`, `list_agents`, and `wait_agent` to follow up and collect teammate results before giving the final response.",
    );
  }

  if (presetId) {
    lines.push(`<!-- preset-team:${presetId} -->`);
  }
  return lines.join("\n");
}

function buildTeamTools({ ctx, members, autoEnableBoard, mode, startedByTeamTool, onChildReady }) {
  const memberByName = new Map(members.map((m) => [m.name, m]));
  const memberNames = members.map((m) => m.name);

  const rosterTool = {
    name: "team_roster",
    host: "independent",
    description:
      "Inspect the preset's fixed subagent team roster, member presets, dedicated models, write scopes, and current shared task board status.",
    parameters: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: false,
        properties: {
          mode: { type: "string" },
          autoEnableBoard: { type: "boolean" },
          boardEnabled: { type: "boolean" },
          members: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              properties: {
                name: { type: "string" },
                role: { type: "string" },
                presetId: { type: "string" },
                model: { type: "string" },
                maxDepth: { type: "integer" },
                writeScope: { type: "string" },
                hasSystemPrompt: { type: "boolean" },
                active: { type: "boolean" },
              },
              required: ["name", "role", "presetId", "hasSystemPrompt", "active"],
            },
          },
        },
        required: ["mode", "autoEnableBoard", "boardEnabled", "members"],
      },
      render: (_args, value) => [{ type: "text", text: JSON.stringify(value) }],
    },
    isConcurrencySafe: () => true,
    async execute(_args, exec) {
      const caller = exec?.agent;
      const agentTeams = ctx.get("agentTeams");
      const subagents = ctx.get("subagents");
      let boardEnabled = false;
      if (caller && agentTeams) {
        try {
          boardEnabled = agentTeams.isEnabled(caller) === true;
        } catch {
          boardEnabled = false;
        }
      }

      const activeNames = new Set();
      if (caller && subagents && typeof subagents.listDescendants === "function") {
        try {
          const root = subagents.rootOf(caller);
          const descendants = await subagents.listDescendants(root.id, exec?.signal);
          for (const entry of descendants || []) {
            if (entry?.name) activeNames.add(entry.name);
            if (entry?.path) activeNames.add(entry.path);
          }
        } catch {
          // 忽略只读发现降级
        }
      }

      return {
        mode,
        autoEnableBoard,
        boardEnabled,
        members: members.map((m) => {
          const modelLabel = formatModelText(m.effectiveModel || m.model);
          return {
            name: m.name,
            role: m.role,
            presetId: m.presetId,
            ...(modelLabel ? { model: modelLabel } : {}),
            ...(m.maxDepth !== undefined ? { maxDepth: m.maxDepth } : {}),
            ...(m.writeScope ? { writeScope: m.writeScope } : {}),
            hasSystemPrompt: Boolean(m.systemPrompt),
            active: activeNames.has(m.name),
          };
        }),
      };
    },
  };

  const memberProp = {
    type: "string",
    description:
      memberNames.length > 0
        ? `Fixed teammate name to delegate to (${memberNames.join(", ")}).`
        : "Fixed teammate name configured in the preset.",
    ...(memberNames.length > 0 ? { enum: memberNames } : {}),
  };

  const delegateTool = {
    name: "team_delegate",
    host: "independent",
    description:
      "Delegate a task to a fixed teammate defined by this preset. Automatically starts (or continues) the named subagent with its bound presetId, dedicated model, and maxDepth.",
    parameters: {
      type: "object",
      properties: {
        member: memberProp,
        task: {
          type: "string",
          description: "Self-contained task instructions for the teammate.",
        },
        label: {
          type: "string",
          description: "Optional short 3-5 word label for display.",
        },
        reuse_existing: {
          type: "boolean",
          description: "If true (default), continue an existing teammate with the same name via send_message instead of failing.",
        },
      },
      required: ["member", "task"],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: false,
        properties: {
          action: { type: "string", enum: ["started", "continued"] },
          member: { type: "string" },
          agent: { type: "string" },
          presetId: { type: "string" },
          model: { type: "string" },
          childId: { type: "string" },
          messageId: { type: "string" },
        },
        required: ["action", "member", "agent", "presetId"],
      },
      render: (_args, value) => [{ type: "text", text: JSON.stringify(value) }],
    },
    isConcurrencySafe: () => true,
    async execute(args, exec) {
      const caller = exec?.agent;
      if (!caller) {
        throw new Error("team_delegate requires a calling agent");
      }
      const memberName = typeof args?.member === "string" ? args.member.trim().toLowerCase() : "";
      const member = memberByName.get(memberName);
      if (!member) {
        throw new Error(
          memberNames.length > 0
            ? `Unknown team member "${memberName}". Available members: ${memberNames.join(", ")}`
            : "No fixed team members are configured on this preset.",
        );
      }
      const taskText = typeof args?.task === "string" ? args.task.trim() : "";
      if (!taskText) {
        throw new Error("team_delegate requires a non-empty task");
      }

      const subagents = ctx.get("subagents");
      if (!subagents) {
        throw new Error("Subagent service (ctx.subagents) is unavailable in this environment");
      }

      const root = subagents.rootOf(caller);
      const targetModel = member.effectiveModel || member.model;
      const modelLabel = formatModelText(targetModel);

      // 如果团队中已存在同名成员（且允许复用），则继续向其发送消息
      if (args?.reuse_existing !== false && typeof subagents.listDescendants === "function") {
        let existing = null;
        try {
          const descendants = await subagents.listDescendants(root.id, exec?.signal);
          existing =
            (descendants || []).find(
              (entry) =>
                entry?.parentId === caller.id &&
                (entry?.name === member.name || entry?.path === member.name),
            ) ||
            (descendants || []).find(
              (entry) => entry?.name === member.name || entry?.path === member.name,
            ) ||
            null;
        } catch {
          existing = null;
        }

        if (existing?.id) {
          if (targetModel && typeof subagents.selectModel === "function") {
            const liveChild = ctx.get("agents")?.get?.(existing.id);
            const currentModel = liveChild?.model?.current?.();
            if (!currentModel || !sameModelSelection(currentModel, targetModel)) {
              try {
                await subagents.selectModel(
                  existing.id,
                  targetModel,
                  { kind: "ancestor", agent: caller },
                  exec?.signal,
                );
              } catch {
                // 若子代理正忙或模型未变，保留其当前模型继续投递
              }
            }
          }
          const messageId = await subagents.sendMessage(
            caller,
            existing.id,
            [{ type: "text", text: taskText }],
            { signal: exec?.signal },
          );
          const liveChild = ctx.get("agents")?.get?.(existing.id);
          if (liveChild) onChildReady?.(liveChild, member);
          return {
            action: "continued",
            member: member.name,
            agent: existing.path || existing.name || member.name,
            presetId: member.presetId,
            ...(modelLabel ? { model: modelLabel } : {}),
            childId: String(existing.id),
            ...(messageId ? { messageId: String(messageId) } : {}),
          };
        }
      }

      const llm = ctx.get("llm");
      if (targetModel && llm && typeof llm.resolveCallConfig === "function") {
        await llm.resolveCallConfig(targetModel, exec?.signal);
      }

      const maxDepth =
        member.maxDepth !== undefined
          ? typeof subagents.resolveMaxDepth === "function"
            ? subagents.resolveMaxDepth(member.maxDepth)
            : member.maxDepth
          : undefined;

      const label =
        typeof args?.label === "string" && args.label.trim()
          ? args.label.trim()
          : member.role
            ? `${member.name}: ${member.role}`.slice(0, 48)
            : member.name;

      const promptLines = [taskText];
      if (member.writeScope) {
        promptLines.push("", `[Assigned Write Scope]: ${member.writeScope}`);
      }

      const started = await subagents.startActivation({
        provider: "spawn",
        name: member.name,
        label,
        prompt: [{ type: "text", text: promptLines.join("\n") }],
        parent: caller,
        agentPreset: member.presetId,
        ...(targetModel ? { agentOptions: targetModel } : {}),
        ...(maxDepth !== undefined ? { maxDepth } : {}),
        signal: exec?.signal,
        delivery: "parent",
      });
      if (started?.childId) {
        startedByTeamTool.add(started.childId);
        const liveChild = ctx.get("agents")?.get?.(started.childId);
        if (liveChild) onChildReady?.(liveChild, member);
      }

      return {
        action: "started",
        member: member.name,
        agent: started?.name || member.name,
        presetId: member.presetId,
        ...(modelLabel ? { model: modelLabel } : {}),
        ...(started?.childId ? { childId: String(started.childId) } : {}),
        ...(started?.messageId ? { messageId: String(started.messageId) } : {}),
      };
    },
  };

  return [rosterTool, delegateTool];
}

export function apply(ctx, config = {}) {
  const presetId = typeof config.presetId === "string" ? config.presetId.trim() : "";
  const autoEnableBoard = config.autoEnableBoard !== false;
  const previewOnly = config.previewOnly === true;
  const mode = typeof config.mode === "string" && config.mode.trim() ? config.mode.trim() : "on-demand";
  const members = (Array.isArray(config.members) ? config.members : [])
    .map(normalizeMember)
    .filter(Boolean);

  const memberByName = new Map(members.map((m) => [m.name, m]));
  const memberByPreset = new Map();
  for (const m of members) {
    if (!memberByPreset.has(m.presetId)) memberByPreset.set(m.presetId, m);
  }

  // 双端清理登记：agent.ctx.effect() 的 disposer 也同步保存在插件自己的 ctx.effect() 中
  const agentDisposers = new Map();
  const memberPromptDisposers = new Map();
  const injectedPromptAgents = new WeakSet();
  const autoEnabledSessionIds = new Set();
  const startedByTeamTool = new Set();

  ctx.effect(() => () => {
    for (const dispose of memberPromptDisposers.values()) {
      try {
        dispose?.();
      } catch {}
    }
    memberPromptDisposers.clear();
    for (const dispose of agentDisposers.values()) {
      try {
        dispose?.();
      } catch {}
    }
    agentDisposers.clear();
    autoEnabledSessionIds.clear();
    startedByTeamTool.clear();
  });

  function leafAgentName(agent) {
    const subagents = ctx.get("subagents");
    if (!subagents || !agent) return "";
    try {
      const selfName = subagents.namesOf?.(agent)?.self || "";
      return selfName.includes("/") ? selfName.split("/").pop() : selfName;
    } catch {
      return "";
    }
  }

  function injectMemberSystemPrompt(child, member) {
    if (!child || !member?.systemPrompt) return;
    if (injectedPromptAgents.has(child)) return;
    const childSystemPrompt = child.ctx?.systemPrompt || ctx.get("systemPrompt");
    if (!childSystemPrompt || typeof childSystemPrompt.section !== "function") return;

    injectedPromptAgents.add(child);
    const order = (childSystemPrompt.getSectionOrder?.("DEPLOYMENT_PERSONA_PREFIX") ?? 0) + 10;
    const registerSection = () =>
      childSystemPrompt.section({
        name: "preset-team:member-prompt",
        order,
        interpolate: false,
        retirement: "The member's inline system prompt no longer applies.",
        // 双重隔离：既注册在 child.ctx 的私有作用域层，又严格校验 agent.id，防止任何同底座普通会话或兄弟代理可见
        text: ({ agent }) => (agent?.id === child.id ? member.systemPrompt : ""),
      });

    if (typeof child.ctx?.effect === "function") {
      const dispose = child.ctx.effect(() => {
        const sectionDispose = registerSection();
        return () => {
          injectedPromptAgents.delete(child);
          memberPromptDisposers.delete(child);
          try {
            sectionDispose?.();
          } catch {}
        };
      });
      memberPromptDisposers.set(child, dispose);
    } else {
      const sectionDispose = registerSection();
      memberPromptDisposers.set(child, () => {
        injectedPromptAgents.delete(child);
        memberPromptDisposers.delete(child);
        try {
          sectionDispose?.();
        } catch {}
      });
    }
  }

  function resolveMemberForResume(agent) {
    if (!agent || agent.session?.header?.origin !== "subagent") return undefined;
    const subagents = ctx.get("subagents");
    if (!subagents) return undefined;
    let root;
    try {
      root = subagents.rootOf?.(agent);
    } catch {
      return undefined;
    }
    if (!root || root === agent) return undefined;
    if (presetId) {
      const rootPreset = ctx.get("agentPresets")?.composedPreset?.(root.ctx);
      if (rootPreset !== presetId) return undefined;
    }
    const childName = leafAgentName(agent);
    return childName ? memberByName.get(childName) : undefined;
  }

  function attachAgentLifecycle(agent) {
    if (!agent?.ctx || typeof agent.ctx.effect !== "function") return;
    if (agentDisposers.has(agent)) return;
    const dispose = agent.ctx.effect(() => () => {
      agentDisposers.delete(agent);
    });
    agentDisposers.set(agent, dispose);
  }

  async function ensureBoardEnabled(agent, source) {
    if (!autoEnableBoard || !agent?.session) return;
    if (agent.session.header?.origin === "subagent" || agent.session.header?.parentSession) return;
    if (source === "resume") return;
    const sessionKey = String(agent.id);
    if (autoEnabledSessionIds.has(sessionKey)) return;

    const agentTeams = ctx.get("agentTeams");
    const subagents = ctx.get("subagents");
    if (!agentTeams || !subagents) return;

    try {
      if (subagents.rootOf(agent) !== agent) return;
    } catch {
      return;
    }

    attachAgentLifecycle(agent);
    try {
      if (agentTeams.isEnabled(agent) === true) {
        autoEnabledSessionIds.add(sessionKey);
        return;
      }
      autoEnabledSessionIds.add(sessionKey);
      await agentTeams.setEnabled(agent, true);
    } catch (error) {
      autoEnabledSessionIds.delete(sessionKey);
      ctx.logger?.warn?.(`[dsh-preset-editor/team-plugin] auto-enable team board failed: ${String(error?.message || error)}`);
    }
  }

  function applyMemberModelIfNeeded(child, info) {
    if (!child || !child.model || typeof child.model.select !== "function") return;
    const subagents = ctx.get("subagents");
    const agents = ctx.get("agents");

    let childName = "";
    try {
      const selfName = subagents?.namesOf?.(child)?.self || "";
      childName = selfName.includes("/") ? selfName.split("/").pop() : selfName;
    } catch {
      childName = "";
    }

    const childPreset = child.session?.header?.agentPreset;
    const member =
      (childName ? memberByName.get(childName) : undefined) ||
      (childPreset ? memberByPreset.get(childPreset) : undefined);
    const targetModel = member?.effectiveModel || member?.model;
    if (!targetModel) return;

    const currentModel = child.model.current?.();
    if (currentModel && sameModelSelection(currentModel, targetModel)) return;

    // 若调用方已显式选用了不同于父级模型的路由，尊重显式覆盖
    const parent = info?.parentSessionId ? agents?.get?.(info.parentSessionId) : undefined;
    const parentModel = parent?.model?.current?.();
    if (parentModel && currentModel && !sameModelSelection(parentModel, currentModel)) {
      return;
    }

    const llm = ctx.get("llm");
    Promise.resolve(
      llm && typeof llm.resolveCallConfig === "function" ? llm.resolveCallConfig(targetModel) : targetModel,
    )
      .then(() => {
        if (ctx.get("agents")?.get?.(child.id) !== child) return;
        child.model.select(targetModel);
      })
      .catch((error) => {
        ctx.logger?.warn?.(
          `[dsh-preset-editor/team-plugin] apply model for member "${member.name}" skipped: ${String(error?.message || error)}`,
        );
      });
  }

  // 1. 隔离域系统提示词：团队花名册与协作 SOP
  ctx.inject(["systemPrompt"], (promptCtx) => {
    promptCtx.systemPrompt.section({
      name: "preset-team:roster",
      order: Math.max((promptCtx.systemPrompt.getSectionOrder?.("TEAM_POLICY") ?? 600) + 10, 610),
      interpolate: false,
      retirement: "The preset team configuration is no longer active.",
      text: ({ agent }) => {
        let boardEnabled = false;
        const agentTeams = ctx.get("agentTeams");
        if (agent && agentTeams) {
          try {
            boardEnabled = agentTeams.isEnabled(agent) === true;
          } catch {
            boardEnabled = false;
          }
        }
        return buildRosterSectionText({
          agent,
          presetId,
          autoEnableBoard,
          mode,
          members,
          boardEnabled,
        });
      },
    });
  });

  // 2. 隔离域专属团队工具（仅勾选该能力的预设可见并可调用）
  ctx.inject(["tools"], (toolsCtx) => {
    const definitions = buildTeamTools({
      ctx,
      members,
      autoEnableBoard,
      mode,
      startedByTeamTool,
      onChildReady: (child, member) => {
        attachAgentLifecycle(child);
        injectMemberSystemPrompt(child, member);
      },
    });
    for (const def of definitions) {
      toolsCtx.tools.register(def);
    }
  });

  // 3. 会话生命周期与共享任务板自动开启 + 子代理模型联动 + 成员内联系统提示词注入
  //    （预览临时挂载模式下跳过，避免对线上存活会话附加监听器或自动开启任务板）
  if (!previewOnly) {
    ctx.inject(["agents"], (agentsCtx) => {
      agentsCtx.on("agent/created", ({ agent, source }) => {
        attachAgentLifecycle(agent);
        if (agent?.session?.header?.origin === "subagent") {
          const resumeMember = resolveMemberForResume(agent);
          if (resumeMember) injectMemberSystemPrompt(agent, resumeMember);
        }
        ensureBoardEnabled(agent, source).catch(() => undefined);
      });

      agentsCtx.on("agent/disposed", ({ agent }) => {
        const disposePrompt = memberPromptDisposers.get(agent);
        if (disposePrompt) {
          memberPromptDisposers.delete(agent);
          try {
            disposePrompt();
          } catch {}
        }
        const dispose = agentDisposers.get(agent);
        if (dispose) {
          agentDisposers.delete(agent);
          try {
            dispose();
          } catch {}
        }
        if (agent?.id !== undefined) {
          autoEnabledSessionIds.delete(String(agent.id));
          startedByTeamTool.delete(agent.id);
        }
      });

      // 空白会话从默认预设切换到本预设时不会再触发 agent/created，通过 agent-preset/selected 补全开启
      agentsCtx.on(
        "session/event",
        (session, event) => {
          if (!session || event?.type !== "agent-preset/selected") return;
          if (presetId && event?.data?.agentPreset !== presetId) return;
          const agent = agentsCtx.agents.get?.(session.id);
          if (!agent) return;
          const composed = agentsCtx.get("agentPresets")?.composedPreset?.(agent.ctx);
          if (presetId && composed !== presetId) return;
          ensureBoardEnabled(agent, "preset-selected").catch(() => undefined);
        },
        { global: true },
      );

      // subagent/start 按树根作用域派发：覆盖首次创建与冷恢复续聊，即使子代理使用其它 presetId（如 standard）也能注入内联提示词与切换模型
      agentsCtx.on("subagent/start", (info) => {
        if (!info?.id) return;
        const child = agentsCtx.agents.get?.(info.id);
        if (!child) return;
        attachAgentLifecycle(child);
        const childName = leafAgentName(child);
        const exactMember = childName ? memberByName.get(childName) : undefined;
        if (exactMember) {
          injectMemberSystemPrompt(child, exactMember);
        }
        if (startedByTeamTool.has(info.id)) {
          startedByTeamTool.delete(info.id);
          return;
        }
        applyMemberModelIfNeeded(child, info);
      });

      // 插件激活时若已有归属本预设的 blank 根会话，补充开启任务板
      try {
        for (const agent of agentsCtx.agents.list?.() || []) {
          const composed = agentsCtx.get("agentPresets")?.composedPreset?.(agent.ctx);
          if (presetId && composed !== presetId) continue;
          const boundary = agentsCtx.agents.turnBoundaryOf?.(agent.session);
          if (boundary && boundary.openTurnStartSeq === null && boundary.lastTurn === 0) {
            ensureBoardEnabled(agent, "startup").catch(() => undefined);
          }
        }
      } catch {}
    });
  }
}
