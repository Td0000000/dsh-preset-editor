// dsh-preset-editor 前端 UI 客户端插件
// 无需编译构建，纯原生 React + DSH CSS 变量实现，原生适配 DSH 浅色 / 深色主题

window.__ModuleLoader__.load({
  id: "dsh-preset-editor",
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    const react = require("react");
    const h = react.createElement;
    const { useState, useEffect, useCallback, useMemo, useRef } = react;

    const name = "dsh-preset-editor";
    const inject = ["slots"];
    // 供「项目目录选择」等可选客户端服务使用；在 apply(ctx) 时绑定。
    let clientCtx = null;
    // 可选：官方 uiWorkspace 服务（原生目录选择器）。桌面端存在，纯库环境可能没有。
    let directoryPicker = null;

    const STYLE_ID = "dsh-pe-styles";
    const SCOPED_CSS = `
.dsh-pe {
  width: 100%;
  max-width: 960px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  color: var(--dsw-alias-label-primary, #e5e7eb);
  font-family: inherit;
  padding: 4px 0 36px;
  box-sizing: border-box;
  --dsh-pe-ink: var(--dsw-alias-label-primary, #e5e7eb);
  --dsh-pe-muted: var(--dsw-alias-label-secondary, var(--dsw-alias-label-tertiary, #9ca3af));
  --dsh-pe-dim: var(--dsw-alias-label-dimmed, var(--dsw-alias-label-caption, #6b7280));
  --dsh-pe-card-bg: var(--dsw-alias-settings-card-fill, var(--dsw-alias-bg-layer-3, rgba(128,128,128,0.06)));
  --dsh-pe-card-stroke: var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l2, rgba(128,128,128,0.22)));
  --dsh-pe-platform: var(--dsw-alias-bg-module-platform, var(--dsw-alias-bg-layer-2, rgba(128,128,128,0.08)));
  --dsh-pe-layer-1: var(--dsw-alias-bg-layer-1, rgba(128,128,128,0.12));
  --dsh-pe-layer-2: var(--dsw-alias-bg-layer-2, rgba(128,128,128,0.07));
  --dsh-pe-layer-3: var(--dsw-alias-bg-layer-3, rgba(128,128,128,0.04));
  --dsh-pe-hover: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.1));
  --dsh-pe-border: var(--dsw-alias-border-l3, rgba(128,128,128,0.26));
  --dsh-pe-border-soft: var(--dsw-alias-border-l2, rgba(128,128,128,0.16));
  --dsh-pe-primary-fill: var(--dsw-alias-button-primary-fill, #2563eb);
  --dsh-pe-primary-hover: var(--dsw-alias-button-primary-hover, #1d4ed8);
  --dsh-pe-on-primary: var(--dsw-alias-label-primary-inverted, #ffffff);
  --dsh-pe-info: var(--dsw-alias-state-business-primary, #3b82f6);
  --dsh-pe-success: var(--dsw-alias-state-success-primary, #10b981);
  --dsh-pe-warn: var(--dsw-alias-state-warn-primary, #f59e0b);
  --dsh-pe-warn-label: var(--dsw-alias-state-warn-label, var(--dsw-alias-state-warn-primary, #d97706));
  --dsh-pe-danger: var(--dsw-alias-state-error-primary, #ef4444);
  --dsh-pe-assistant: #8b5cf6;
  --dsh-pe-code: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace);
}
.dsh-pe *, .dsh-pe *::before, .dsh-pe *::after { box-sizing: border-box; }
.dsh-pe-mono { font-family: var(--dsh-pe-code); }

/* 顶部标题栏 */
.dsh-pe-topbar {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  flex-wrap: wrap;
}
.dsh-pe-title {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--dsh-pe-ink);
  line-height: 1.25;
}
.dsh-pe-subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--dsh-pe-muted);
  line-height: 1.5;
}
.dsh-pe-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

/* Segmented Tabs (DSH 原生分段导航风格) */
.dsh-pe-tabs-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--dsh-pe-border-soft);
}
.dsh-pe-tabs {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px;
  border-radius: var(--dsw-radius-lg, 10px);
  background: var(--dsh-pe-platform);
  border: 1px solid var(--dsh-pe-border-soft);
}
.dsh-pe-tab {
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  color: var(--dsh-pe-muted);
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  padding: 6px 14px;
  border-radius: calc(var(--dsw-radius-lg, 10px) - 2px);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}
.dsh-pe-tab:hover {
  color: var(--dsh-pe-ink);
}
.dsh-pe-tab.is-active {
  background: var(--dsh-pe-layer-3);
  color: var(--dsh-pe-ink);
  font-weight: 600;
  border-color: var(--dsh-pe-border);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}
.dsh-pe-tab-count {
  font-size: 11px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--dsh-pe-hover);
  color: var(--dsh-pe-muted);
}
.dsh-pe-tab.is-active .dsh-pe-tab-count {
  color: var(--dsh-pe-ink);
}
.dsh-pe-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  display: inline-block;
  flex-shrink: 0;
}
.dsh-pe-dot.is-on { background: var(--dsh-pe-success); }
.dsh-pe-dot.is-off { background: var(--dsh-pe-dim); opacity: 0.6; }
.dsh-pe-dot.is-warn { background: var(--dsh-pe-warn); }

/* 按钮体系 */
.dsh-pe-btn {
  appearance: none;
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  line-height: 1;
  padding: 8px 14px;
  border-radius: var(--dsw-radius-md, 8px);
  border: 1px solid var(--dsh-pe-border);
  background: var(--dsh-pe-card-bg);
  color: var(--dsh-pe-ink);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  white-space: nowrap;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease;
}
.dsh-pe-btn:hover:not(:disabled) {
  background: var(--dsh-pe-hover);
  border-color: var(--dsw-alias-border-l4, var(--dsh-pe-border));
}
.dsh-pe-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.dsh-pe-btn-primary {
  background: var(--dsh-pe-primary-fill);
  border-color: transparent;
  color: var(--dsh-pe-on-primary);
  font-weight: 600;
}
.dsh-pe-btn-primary:hover:not(:disabled) {
  background: var(--dsh-pe-primary-hover);
  border-color: transparent;
}
.dsh-pe-btn-ghost {
  background: transparent;
  border-color: transparent;
  color: var(--dsh-pe-muted);
}
.dsh-pe-btn-ghost:hover:not(:disabled) {
  background: var(--dsh-pe-hover);
  border-color: transparent;
  color: var(--dsh-pe-ink);
}
.dsh-pe-btn-danger {
  border-color: color-mix(in srgb, var(--dsh-pe-danger) 42%, transparent);
  background: color-mix(in srgb, var(--dsh-pe-danger) 11%, transparent);
  color: var(--dsh-pe-danger);
}
.dsh-pe-btn-danger:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsh-pe-danger) 18%, transparent);
  border-color: color-mix(in srgb, var(--dsh-pe-danger) 60%, transparent);
}
.dsh-pe-btn-danger-text {
  color: var(--dsh-pe-danger);
}
.dsh-pe-btn-danger-text:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsh-pe-danger) 10%, transparent);
  border-color: color-mix(in srgb, var(--dsh-pe-danger) 35%, transparent);
  color: var(--dsh-pe-danger);
}
.dsh-pe-btn-sm {
  padding: 5px 10px;
  font-size: 12px;
  border-radius: var(--dsw-radius-sm, 6px);
}
.dsh-pe-btn-xs {
  padding: 4px 8px;
  font-size: 11.5px;
  border-radius: var(--dsw-radius-sm, 6px);
}
.dsh-pe-btn-dashed {
  border-style: dashed;
  background: transparent;
  color: var(--dsh-pe-muted);
}
.dsh-pe-btn-dashed:hover:not(:disabled) {
  color: var(--dsh-pe-ink);
  border-color: var(--dsh-pe-info);
}

/* 卡片与表单控件 */
.dsh-pe-card {
  background: var(--dsh-pe-card-bg);
  border: 1px solid var(--dsh-pe-card-stroke);
  border-radius: var(--dsw-radius-xl, 12px);
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.dsh-pe-preset-card {
  background: var(--dsh-pe-card-bg);
  border: 1px solid var(--dsh-pe-card-stroke);
  border-radius: var(--dsw-radius-xl, 12px);
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 11px;
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease, transform 0.16s ease;
}
.dsh-pe-preset-card:hover {
  border-color: var(--dsw-alias-border-selected, var(--dsh-pe-info));
  background: var(--dsh-pe-hover);
}
.dsh-pe-preset-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
  gap: 12px;
}
.dsh-pe-section-title {
  margin: 0;
  font-size: 14px;
  font-weight: 650;
  color: var(--dsh-pe-ink);
}
.dsh-pe-section-sub {
  font-size: 12px;
  color: var(--dsh-pe-muted);
  line-height: 1.5;
}
.dsh-pe-label {
  display: block;
  font-size: 12px;
  font-weight: 500;
  color: var(--dsh-pe-muted);
  margin-bottom: 5px;
}
.dsh-pe-input, .dsh-pe-select, .dsh-pe-textarea {
  width: 100%;
  font-family: inherit;
  font-size: 13px;
  color: var(--dsh-pe-ink);
  background: var(--dsh-pe-layer-2);
  border: 1px solid var(--dsh-pe-border);
  border-radius: var(--dsw-radius-md, 8px);
  padding: 8px 11px;
  outline: none;
  transition: border-color 0.15s ease, box-shadow 0.15s ease, background-color 0.15s ease;
}
.dsh-pe-input:hover:not(:disabled),
.dsh-pe-select:hover:not(:disabled),
.dsh-pe-textarea:hover:not(:disabled) {
  border-color: var(--dsw-alias-border-l4, var(--dsh-pe-border));
}
.dsh-pe-input:focus,
.dsh-pe-select:focus,
.dsh-pe-textarea:focus {
  border-color: var(--dsh-pe-info);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsh-pe-info) 20%, transparent);
}
.dsh-pe-input:disabled,
.dsh-pe-select:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.dsh-pe-select {
  cursor: pointer;
}
.dsh-pe-textarea {
  min-height: 112px;
  font-family: var(--dsh-pe-code);
  font-size: 12.5px;
  line-height: 1.62;
  padding: 10px 12px;
  resize: vertical;
}

/* 徽章与状态条 */
.dsh-pe-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.45;
  white-space: nowrap;
  background: var(--dsh-pe-hover);
  color: var(--dsh-pe-muted);
}
.dsh-pe-pill-info {
  background: color-mix(in srgb, var(--dsh-pe-info) 13%, transparent);
  color: var(--dsh-pe-info);
}
.dsh-pe-pill-success {
  background: color-mix(in srgb, var(--dsh-pe-success) 13%, transparent);
  color: var(--dsh-pe-success);
}
.dsh-pe-pill-warn {
  background: color-mix(in srgb, var(--dsh-pe-warn) 14%, transparent);
  color: var(--dsh-pe-warn-label);
}
.dsh-pe-pill-danger {
  background: color-mix(in srgb, var(--dsh-pe-danger) 13%, transparent);
  color: var(--dsh-pe-danger);
}
.dsh-pe-pill-assistant {
  background: color-mix(in srgb, var(--dsh-pe-assistant) 14%, transparent);
  color: var(--dsh-pe-assistant);
}
.dsh-pe-code-pill {
  font-family: var(--dsh-pe-code);
  font-size: 11px;
  padding: 2px 7px;
  border-radius: var(--dsw-radius-xs, 4px);
  background: var(--dsh-pe-platform);
  border: 1px solid var(--dsh-pe-border-soft);
  color: var(--dsh-pe-muted);
  word-break: break-all;
}

/* 提示横幅 */
.dsh-pe-banner {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 13px;
  border-radius: var(--dsw-radius-md, 8px);
  font-size: 12.5px;
  line-height: 1.55;
  border: 1px solid var(--dsh-pe-border-soft);
  background: var(--dsh-pe-platform);
  color: var(--dsh-pe-ink);
}
.dsh-pe-banner-info {
  border-color: color-mix(in srgb, var(--dsh-pe-info) 32%, transparent);
  background: color-mix(in srgb, var(--dsh-pe-info) 9%, transparent);
}
.dsh-pe-banner-ok {
  border-color: color-mix(in srgb, var(--dsh-pe-success) 36%, transparent);
  background: color-mix(in srgb, var(--dsh-pe-success) 10%, transparent);
  color: var(--dsh-pe-success);
}
.dsh-pe-banner-warn {
  border-color: color-mix(in srgb, var(--dsh-pe-warn) 38%, transparent);
  background: color-mix(in srgb, var(--dsh-pe-warn) 10%, transparent);
  color: var(--dsh-pe-warn-label);
}
.dsh-pe-banner-error {
  border-color: color-mix(in srgb, var(--dsh-pe-danger) 40%, transparent);
  background: color-mix(in srgb, var(--dsh-pe-danger) 11%, transparent);
  color: var(--dsh-pe-danger);
}

/* DSH 原生胶囊开关 */
.dsh-pe-switch-wrap {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  user-select: none;
}
.dsh-pe-switch-wrap.is-disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.dsh-pe-switch {
  position: relative;
  width: 36px;
  height: 20px;
  border-radius: 999px;
  border: 1px solid transparent;
  padding: 0;
  background: var(--dsh-pe-border);
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color 0.16s ease;
}
.dsh-pe-switch:disabled {
  cursor: not-allowed;
}
.dsh-pe-switch.is-checked {
  background: var(--dsh-pe-primary-fill);
}
.dsh-pe-switch-thumb {
  position: absolute;
  top: 1px;
  left: 1px;
  width: 16px;
  height: 16px;
  border-radius: 999px;
  background: var(--dsh-pe-on-primary);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
  transition: transform 0.16s ease;
}
.dsh-pe-switch.is-checked .dsh-pe-switch-thumb {
  transform: translateX(16px);
}

/* 消息条目块 */
.dsh-pe-entry {
  background: var(--dsh-pe-card-bg);
  border: 1px solid var(--dsh-pe-card-stroke);
  border-left-width: 3px;
  border-radius: var(--dsw-radius-xl, 12px);
  padding: 13px 15px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  transition: opacity 0.15s ease, border-color 0.15s ease;
}
.dsh-pe-entry.is-system { border-left-color: var(--dsh-pe-info); }
.dsh-pe-entry.is-user { border-left-color: var(--dsh-pe-success); }
.dsh-pe-entry.is-assistant { border-left-color: var(--dsh-pe-assistant); }
.dsh-pe-entry.is-disabled { opacity: 0.58; }

.dsh-pe-chip-btn {
  appearance: none;
  border: 1px solid color-mix(in srgb, var(--dsh-pe-info) 32%, transparent);
  background: color-mix(in srgb, var(--dsh-pe-info) 9%, transparent);
  color: var(--dsh-pe-info);
  font-family: var(--dsh-pe-code);
  font-size: 11px;
  font-weight: 600;
  padding: 3px 8px;
  border-radius: var(--dsw-radius-sm, 6px);
  cursor: pointer;
  transition: background-color 0.15s ease;
}
.dsh-pe-chip-btn:hover {
  background: color-mix(in srgb, var(--dsh-pe-info) 18%, transparent);
}

/* 弹窗 */
.dsh-pe-modal-overlay {
  position: fixed;
  inset: 0;
  background: var(--dsw-alias-bg-mask-1, rgba(0, 0, 0, 0.58));
  backdrop-filter: var(--dsw-mask-blur, blur(4px));
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 9999;
  padding: 20px;
}
.dsh-pe-modal {
  background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-overlay, #1b1d22));
  border: 1px solid var(--dsh-pe-border);
  border-radius: var(--dsw-radius-panel, 16px);
  width: 100%;
  max-width: 720px;
  max-height: 86vh;
  display: flex;
  flex-direction: column;
  box-shadow: var(--dsw-elevation-prominent, 0 22px 48px rgba(0, 0, 0, 0.45));
  overflow: hidden;
  color: var(--dsh-pe-ink);
}
.dsh-pe-modal-head {
  padding: 16px 20px;
  border-bottom: 1px solid var(--dsh-pe-border-soft);
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}
.dsh-pe-modal-body {
  padding: 18px 20px;
  overflow-y: auto;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.dsh-pe-modal-foot {
  padding: 12px 20px;
  border-top: 1px solid var(--dsh-pe-border-soft);
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  background: var(--dsh-pe-platform);
}
.dsh-pe-tool-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border-radius: var(--dsw-radius-md, 8px);
  border: 1px solid var(--dsh-pe-border-soft);
  background: var(--dsh-pe-card-bg);
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}
.dsh-pe-tool-item:hover {
  background: var(--dsh-pe-hover);
}
.dsh-pe-tool-item.is-checked {
  border-color: var(--dsh-pe-info);
  background: color-mix(in srgb, var(--dsh-pe-info) 9%, transparent);
}
.dsh-pe-clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.dsh-pe-team-member {
  background: var(--dsh-pe-platform);
  border: 1px solid var(--dsh-pe-border-soft);
  border-radius: var(--dsw-radius-lg, 10px);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.dsh-pe-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 42px 24px;
  gap: 10px;
}
.dsh-pe-empty-icon {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--dsh-pe-platform);
  border: 1px solid var(--dsh-pe-border-soft);
  color: var(--dsh-pe-muted);
  margin-bottom: 4px;
}
.dsh-pe-modal-wide {
  max-width: 880px;
}
.dsh-pe-preview-stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 8px;
}
.dsh-pe-preview-stat {
  padding: 9px 12px;
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsh-pe-platform);
  border: 1px solid var(--dsh-pe-border-soft);
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.dsh-pe-preview-stat-label {
  font-size: 11px;
  color: var(--dsh-pe-dim);
}
.dsh-pe-preview-stat-value {
  font-size: 13.5px;
  font-weight: 650;
  color: var(--dsh-pe-ink);
  font-family: var(--dsh-pe-code);
}
.dsh-pe-preview-msg {
  background: var(--dsh-pe-card-bg);
  border: 1px solid var(--dsh-pe-card-stroke);
  border-left-width: 3px;
  border-radius: var(--dsw-radius-lg, 10px);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dsh-pe-preview-msg.is-system { border-left-color: var(--dsh-pe-info); }
.dsh-pe-preview-msg.is-user { border-left-color: var(--dsh-pe-success); }
.dsh-pe-preview-msg.is-assistant { border-left-color: var(--dsh-pe-assistant); }
.dsh-pe-preview-pre {
  margin: 0;
  padding: 10px 12px;
  border-radius: var(--dsw-radius-md, 8px);
  border: 1px solid var(--dsh-pe-border-soft);
  background: var(--dsh-pe-platform);
  color: var(--dsh-pe-ink);
  font-family: var(--dsh-pe-code);
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 360px;
  overflow-y: auto;
}
`;

    // 内联 SVG 图标集（避免 emoji 在不同平台渲染杂乱）
    const ICON_PATHS = {
      plus: ["M12 5v14", "M5 12h14"],
      upload: ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "M17 8l-5-5-5 5", "M12 3v12"],
      download: ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "M7 10l5 5 5-5", "M12 15V3"],
      info: ["M12 16v-4", "M12 8h.01", "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z"],
      alert: ["M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z", "M12 9v4", "M12 17h.01"],
      check: ["M20 6L9 17l-5-5"],
      close: ["M18 6L6 18", "M6 6l12 12"],
      back: ["M19 12H5", "M12 19l-7-7 7-7"],
      wrench: ["M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"],
      cpu: ["M4 4h16v16H4z", "M9 9h6v6H9z", "M9 1v3", "M15 1v3", "M9 20v3", "M15 20v3", "M20 9h3", "M20 14h3", "M1 9h3", "M1 14h3"],
      folder: ["M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"],
      refresh: ["M23 4v6h-6", "M1 20v-6h6", "M3.51 9a9 9 0 0 1 14.85-3.36L23 10", "M1 14l4.64 4.36A9 9 0 0 0 20.49 15"],
      trash: ["M3 6h18", "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6", "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"],
      edit: ["M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7", "M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"],
      up: ["M18 15l-6-6-6 6"],
      down: ["M6 9l6 6 6-6"],
      search: ["M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z", "M21 21l-4.35-4.35"],
      layers: ["M12 2L2 7l10 5 10-5-10-5z", "M2 17l10 5 10-5", "M2 12l10 5 10-5"],
      eye: ["M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z", "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"],
      copy: ["M9 9h10v10H9z", "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"],
    };

    function Icon({ name: iconName, size = 14 }) {
      const paths = ICON_PATHS[iconName] || [];
      return h("svg", {
        width: size,
        height: size,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 1.9,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": "true",
        style: { flexShrink: 0, display: "inline-block" },
      }, paths.map((d, i) => h("path", { key: i, d })));
    }

    function CapsuleSwitch({ checked, onChange, disabled, label, title }) {
      return h("span", {
        className: "dsh-pe-switch-wrap" + (disabled ? " is-disabled" : ""),
        title,
        onClick: (e) => {
          if (disabled) return;
          e.stopPropagation();
          onChange(!checked);
        },
      },
        h("button", {
          type: "button",
          role: "switch",
          "aria-checked": Boolean(checked),
          disabled: Boolean(disabled),
          className: "dsh-pe-switch" + (checked ? " is-checked" : ""),
          onClick: (e) => {
            e.stopPropagation();
            if (!disabled) onChange(!checked);
          },
        }, h("span", { className: "dsh-pe-switch-thumb" })),
        label ? h("span", { style: { fontSize: "12px", color: checked ? "var(--dsh-pe-ink)" : "var(--dsh-pe-muted)" } }, label) : null,
      );
    }

    // 与后端 lib/core.js 以及 DSH dsh-system-prompt interpolate() 完全对齐的模板变量校验器
    const TEMPLATE_VAR_NAME_RE = /^[a-z][a-z0-9_]*$/;
    const TEMPLATE_GROUP_AT_RE = /^\{\{([^{}]*)\}\}/;
    const SUPPORTED_VARS = ["model", "provider"];

    function findUnsupportedTemplateVariables(text) {
      const found = new Set();
      if (typeof text !== "string" || text.length === 0) return [];
      let last = 0;
      for (let open = text.indexOf("{{"); open >= 0; open = text.indexOf("{{", last)) {
        const match = TEMPLATE_GROUP_AT_RE.exec(text.slice(open));
        if (match === null) {
          const close = text.indexOf("}}", open + 2);
          if (close >= 0) {
            found.add(text.slice(open, close + 2));
            last = close + 2;
            continue;
          }
          break;
        }
        const raw = String(match[1] ?? "");
        if (!TEMPLATE_VAR_NAME_RE.test(raw) || !SUPPORTED_VARS.includes(raw)) {
          found.add(match[0]);
        }
        last = open + match[0].length;
      }
      return Array.from(found);
    }

    const ROLE_OPTIONS = [
      { key: "system", label: "system", pillClass: "dsh-pe-pill-info" },
      { key: "user", label: "user", pillClass: "dsh-pe-pill-success" },
      { key: "assistant", label: "assistant", pillClass: "dsh-pe-pill-assistant" },
    ];

    // DSH 0.4.0-alpha.1 默认全局注入（非插件、非工具）且可按自定义预设独立关闭的 7 项系统提示词。
    const BUILTIN_PROMPT_FILTERS = [
      {
        key: "removeHarnessIdentity",
        section: "harness:identity",
        title: "移除 Harness 默认身份句",
        pill: "已去身份句",
        desc: "隐藏 \"You are an AI agent powered by DeepSeek Harness.\"。",
      },
      {
        key: "removeDefaultPersona",
        section: "deployment:persona-prefix",
        title: "移除留空时的默认编程助手人设",
        pill: "无默认人设",
        desc: "仅在自定义 system 留空时生效，屏蔽桌面端默认 \"You are a coding agent powered by the {{model}} model.\"；填写了自定义 system 时本就已覆盖。",
      },
      {
        key: "removeProgressUpdates",
        section: "behavior:progress-updates",
        title: "移除进度汇报指导",
        pill: "无进度播报",
        desc: "不再要求模型在开始与关键节点播报 1–2 句进度更新，减少工作汇报口吻。",
      },
      {
        key: "removeFileReference",
        section: "context:file-reference",
        title: "移除 @ 文件引用解析指导",
        pill: "无@引用指导",
        desc: "屏蔽解释 @文件路径 / @目录/ 语法的默认提示（通过预设作用域拦截，不影响官方预设）。",
      },
      {
        key: "removeDeliverableFileReferences",
        section: "ui:deliverable-file-references",
        title: "移除交付物与文件链接排版指导",
        pill: "无交付排版",
        desc: "屏蔽强制绝对路径 Markdown 链接、#L24 行号及附带说明等默认输出排版规范。",
      },
      {
        key: "removeHarnessSource",
        section: "harness:source",
        title: "移除 DSH 源码开发上下文",
        pill: "无源码提示",
        desc: "屏蔽系统提示词与运行时上下文中的 DSH 源码/安装目录说明，减少开发语境干扰。",
      },
      {
        key: "removeWebSurface",
        section: "app:web-surface",
        title: "移除 DSH Web GUI 开发上下文",
        pill: "无WebGUI提示",
        desc: "屏蔽系统提示词与运行时上下文中的 Web GUI URL、HMR、pnpm run dev:web 等前端开发说明。",
      },
    ];
    const FILTERABLE_SECTION_NAMES = new Set(BUILTIN_PROMPT_FILTERS.map((f) => f.section));

    function formatModelLabel(model) {
      if (!model || !model.provider || !model.model) return "";
      return model.provider + " / " + model.model + (model.reasoningEffort ? " · " + model.reasoningEffort : "");
    }

    function sameBoundModel(a, b) {
      const norm = (x) =>
        x && x.provider && x.model
          ? `${x.provider}\0${x.model}\0${x.reasoningEffort || ""}`
          : x && x.provider
          ? `${x.provider}\0\0${x.reasoningEffort || ""}`
          : "";
      return norm(a) === norm(b);
    }

    function normalizeProjectSnapshot(value) {
      const src = value && typeof value === "object" ? value : {};
      const rules = Array.isArray(src.rules) ? src.rules : [];
      return JSON.stringify({
        enabled: src.enabled === true,
        rules: rules.map((r) => ({
          path: String(r.path || ""),
          presetId: String(r.presetId || ""),
          enabled: r.enabled !== false,
          subfolders: r.subfolders !== false,
        })),
      });
    }

    function downloadFile(content, filename, contentType = "application/json") {
      const blob = new Blob([content], { type: contentType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }

    function renderGroupedPresetOptions(options, config = {}) {
      const recommendSubagent = config.recommendSubagent === true;
      const customSubagents = recommendSubagent
        ? options.filter((o) => o.source !== "official" && o.subagentOnly === true)
        : [];
      const customMain = recommendSubagent
        ? options.filter((o) => o.source !== "official" && o.subagentOnly !== true)
        : options.filter((o) => o.source !== "official");
      const official = options.filter((o) => o.source === "official");
      const labelOf = (o) =>
        (o.displayName || o.name || o.id) +
        " (" + o.id + ")" +
        (o.subagentOnly ? " [子 Agent 预设]" : "") +
        (o.broken ? " [挂载失败]" : "");
      if (recommendSubagent) {
        return [
          customSubagents.length > 0
            ? h("optgroup", { key: "subagent-only", label: "子 Agent 预设（推荐）" },
                customSubagents.map((o) => h("option", { key: o.id, value: o.id }, labelOf(o))))
            : null,
          official.length > 0
            ? h("optgroup", { key: "official", label: "官方内置预设" },
                official.map((o) => h("option", { key: o.id, value: o.id }, labelOf(o))))
            : null,
          customMain.length > 0
            ? h("optgroup", { key: "custom-main", label: "自定义主预设" },
                customMain.map((o) => h("option", { key: o.id, value: o.id }, labelOf(o))))
            : null,
        ];
      }
      return [
        customMain.length > 0
          ? h("optgroup", { key: "custom", label: "自定义预设" },
              customMain.map((o) => h("option", { key: o.id, value: o.id }, labelOf(o))))
          : null,
        official.length > 0
          ? h("optgroup", { key: "official", label: "官方内置预设" },
              official.map((o) => h("option", { key: o.id, value: o.id }, labelOf(o))))
          : null,
      ];
    }

    // 任意预设（自定义 / 官方内置）的默认模型绑定卡片
    function PresetModelRow({ preset, providers, onSave, disabled, catalogLoaded }) {
      const initial = preset.boundModel || null;
      const boundProvider = initial && initial.provider ? initial.provider : "";
      const boundModel = initial && initial.model ? initial.model : "";
      const boundEffort = initial && initial.reasoningEffort ? initial.reasoningEffort : "";
      const [draft, setDraft] = useState(initial);
      const [saving, setSaving] = useState(false);
      const [error, setError] = useState("");

      useEffect(() => {
        setDraft(
          boundProvider && boundModel
            ? {
                provider: boundProvider,
                model: boundModel,
                ...(boundEffort ? { reasoningEffort: boundEffort } : {}),
              }
            : null,
        );
      }, [boundProvider, boundModel, boundEffort]);

      const providerId = draft && draft.provider ? draft.provider : "";
      const providerEntry = providers.find((p) => p.id === providerId);
      const models = providerEntry ? providerEntry.models || [] : [];
      const modelEntry = models.find((m) => m.id === (draft && draft.model));
      const efforts = (modelEntry && modelEntry.reasoning && modelEntry.reasoning.efforts) || [];
      const dirty = !sameBoundModel(draft, initial);
      const incomplete = Boolean(draft && draft.provider && !draft.model);
      const staleSaved = Boolean(
        catalogLoaded &&
        providers.length > 0 &&
        initial &&
        initial.provider &&
        initial.model &&
        (() => {
          const sp = providers.find((p) => p.id === initial.provider);
          return !sp || !(sp.models || []).some((m) => m.id === initial.model);
        })(),
      );

      const commit = () => {
        setSaving(true);
        setError("");
        Promise.resolve(onSave(preset.id, draft))
          .then((result) => {
            if (result && result.ok === false) setError(result.error || "保存失败");
          })
          .catch((e) => setError(e && e.message ? e.message : String(e)))
          .finally(() => setSaving(false));
      };

      const clearBinding = () => {
        setDraft(null);
        setError("");
        if (!initial) return;
        setSaving(true);
        Promise.resolve(onSave(preset.id, null))
          .then((result) => {
            if (result && result.ok === false) setError(result.error || "清除失败");
          })
          .catch((e) => setError(e && e.message ? e.message : String(e)))
          .finally(() => setSaving(false));
      };

      return h("div", { className: "dsh-pe-card", style: { padding: "14px 16px", gap: "11px" } },
        // 顶部标题 + 状态
        h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px", flexWrap: "wrap" } },
          h("div", { style: { flex: 1, minWidth: "200px" } },
            h("div", { style: { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" } },
              h("span", { style: { fontSize: "14px", fontWeight: 650, color: "var(--dsh-pe-ink)" } },
                preset.displayName || preset.name),
              h("span", { className: "dsh-pe-code-pill" }, preset.id),
              preset.source === "official"
                ? h("span", { className: "dsh-pe-pill dsh-pe-pill-info" }, "官方")
                : preset.subagentOnly
                ? h("span", { className: "dsh-pe-pill dsh-pe-pill-assistant" }, "子 Agent 预设")
                : h("span", { className: "dsh-pe-pill" }, "自定义"),
              preset.isDefault
                ? h("span", { className: "dsh-pe-pill dsh-pe-pill-success" }, "DSH 默认")
                : null,
            ),
            preset.displayDescription
              ? h("div", { style: { fontSize: "12px", color: "var(--dsh-pe-muted)", marginTop: "4px", lineHeight: 1.45 } },
                  preset.displayDescription)
              : null,
          ),
          h("div", { style: { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" } },
            dirty
              ? h("span", { className: "dsh-pe-pill dsh-pe-pill-warn" },
                  h("span", { className: "dsh-pe-dot is-warn" }), "未保存")
              : preset.boundModel
              ? h("span", { className: "dsh-pe-pill dsh-pe-pill-success" },
                  h(Icon, { name: "cpu", size: 12 }), formatModelLabel(preset.boundModel))
              : h("span", { className: "dsh-pe-pill" }, "跟随全局默认"),
          ),
        ),

        // 控件行：Provider / Model / Effort + 操作
        h("div", {
          style: {
            display: "grid",
            gridTemplateColumns: "minmax(150px, 1fr) minmax(170px, 1.3fr) minmax(130px, 0.9fr) auto",
            gap: "8px",
            alignItems: "end",
          },
        },
          h("div", null,
            h("label", { className: "dsh-pe-label" }, "上游 Provider"),
            h("select", {
              className: "dsh-pe-select",
              value: providerId,
              onChange: (e) => {
                const nextProvider = e.target.value;
                if (!nextProvider) { setDraft(null); return; }
                const firstModel = ((providers.find((p) => p.id === nextProvider) || {}).models || [])[0];
                const defaultEffort = firstModel && firstModel.reasoning && firstModel.reasoning.defaultEffort;
                setDraft(firstModel
                  ? { provider: nextProvider, model: firstModel.id, ...(defaultEffort ? { reasoningEffort: defaultEffort } : {}) }
                  : { provider: nextProvider, model: "" });
              },
            },
              h("option", { value: "" }, "不绑定（跟随默认）"),
              providers.map((p) => h("option", { key: p.id, value: p.id }, (p.name || p.id) + " (" + p.id + ")")),
            ),
          ),
          h("div", null,
            h("label", { className: "dsh-pe-label" }, "模型"),
            h("select", {
              className: "dsh-pe-select",
              value: (draft && draft.model) || "",
              disabled: !providerEntry,
              onChange: (e) => {
                const modelId = e.target.value;
                if (!modelId) { setDraft(draft ? { ...draft, model: "" } : null); return; }
                const entry = models.find((m) => m.id === modelId);
                const defaultEffort = entry && entry.reasoning && entry.reasoning.defaultEffort;
                setDraft({ provider: providerId, model: modelId, ...(defaultEffort ? { reasoningEffort: defaultEffort } : {}) });
              },
            },
              h("option", { value: "" }, providerEntry ? "选择模型…" : "先选上游"),
              models.map((m) => h("option", { key: m.id, value: m.id }, (m.name || m.id) + " (" + m.id + ")")),
            ),
          ),
          h("div", null,
            h("label", { className: "dsh-pe-label" }, "思考强度"),
            h("select", {
              className: "dsh-pe-select",
              value: (draft && draft.reasoningEffort) || "",
              disabled: efforts.length === 0,
              onChange: (e) => {
                const effort = e.target.value;
                setDraft({ provider: providerId, model: (draft && draft.model) || "", ...(effort ? { reasoningEffort: effort } : {}) });
              },
            },
              h("option", { value: "" }, efforts.length ? "跟随模型默认" : "无选项"),
              efforts.map((effort) => h("option", { key: effort.id, value: effort.id }, (effort.name || effort.id) + " (" + effort.id + ")")),
            ),
          ),
          h("div", { style: { display: "flex", gap: "6px", alignItems: "center" } },
            h("button", {
              type: "button",
              className: "dsh-pe-btn dsh-pe-btn-sm " + (dirty ? "dsh-pe-btn-primary" : ""),
              disabled: disabled || saving || incomplete,
              onClick: commit,
            }, saving ? "保存中…" : "保存"),
            (draft || initial)
              ? h("button", {
                  type: "button",
                  className: "dsh-pe-btn dsh-pe-btn-sm dsh-pe-btn-ghost",
                  disabled: disabled || saving,
                  onClick: clearBinding,
                }, "清除")
              : null,
          ),
        ),

        staleSaved
          ? h("div", { className: "dsh-pe-banner dsh-pe-banner-warn", style: { padding: "7px 10px", fontSize: "12px" } },
              h(Icon, { name: "alert", size: 14 }),
              h("span", null, "已绑定的模型当前不在 DSH 模型目录中，运行时会自动跳过并保持会话当前模型。"))
          : null,
        error
          ? h("div", { className: "dsh-pe-banner dsh-pe-banner-error", style: { padding: "7px 10px", fontSize: "12px" } },
              h(Icon, { name: "alert", size: 14 }),
              h("span", null, error))
          : null,
      );
    }

    function PresetEditorMain() {
      // 视图: 'presets' (预设库) | 'models' (默认模型) | 'projects' (目录默认) | 'create' | 'edit'
      const [view, setView] = useState("presets");
      const [doc, setDoc] = useState(null);
      const [allTools, setAllTools] = useState([]);
      const [runtimeTools, setRuntimeTools] = useState([]);
      const [filteredDshCount, setFilteredDshCount] = useState(0);
      const [notice, setNotice] = useState({ kind: "idle", text: "" });
      const [busy, setBusy] = useState(false);

      // 预设库筛选与编辑草稿
      const [presetQuery, setPresetQuery] = useState("");
      const [subagentQuery, setSubagentQuery] = useState("");
      const [returnTab, setReturnTab] = useState("presets");
      const [draft, setDraft] = useState(null);
      const [showToolsModal, setShowToolsModal] = useState(false);
      const [toolQuery, setToolQuery] = useState("");
      const [showVariablesModal, setShowVariablesModal] = useState(false);
      const [deleteConfirmId, setDeleteConfirmId] = useState(null);
      const [deleteImpact, setDeleteImpact] = useState(null);
      const [saveConflict, setSaveConflict] = useState(null);

      // 最终上下文拼接预览（仅限自定义预设与子 Agent 预设）
      const [previewOpen, setPreviewOpen] = useState(false);
      const [previewLoading, setPreviewLoading] = useState(false);
      const [previewData, setPreviewData] = useState(null);
      const [previewError, setPreviewError] = useState("");
      const [previewTab, setPreviewTab] = useState("assembled");
      const [previewTarget, setPreviewTarget] = useState(null);
      const [copiedKey, setCopiedKey] = useState("");

      // 目录默认预设
      const [projectDraft, setProjectDraft] = useState(null);
      const [projectInfo, setProjectInfo] = useState(null);
      const [projectRuntime, setProjectRuntime] = useState(null);
      const [newRule, setNewRule] = useState({ path: "", presetId: "", enabled: true, subfolders: true });
      const [projectBusy, setProjectBusy] = useState(false);
      const [showDiagnostics, setShowDiagnostics] = useState(false);

      // 预设名册（自定义 + 官方内置）与上游模型目录
      const [presetRoster, setPresetRoster] = useState([]);
      const [modelCatalog, setModelCatalog] = useState(null);
      const [expandedMemberPrompts, setExpandedMemberPrompts] = useState({});
      const [modelBusy, setModelBusy] = useState(false);

      // 子代理多模型用途说明（默认 ""，零预填充，自动绑定 DSH subagentModelSelection 开关）
      const [subagentModelGuideSaved, setSubagentModelGuideSaved] = useState("");
      const [subagentModelGuideDraft, setSubagentModelGuideDraft] = useState("");
      const [subagentModelSelection, setSubagentModelSelection] = useState(null);
      const [guideBusy, setGuideBusy] = useState(false);

      const fileInputRef = useRef(null);

      // 注入作用域样式
      useEffect(() => {
        if (typeof document === "undefined" || !document.head) return;
        let styleEl = document.getElementById(STYLE_ID);
        if (!styleEl) {
          styleEl = document.createElement("style");
          styleEl.id = STYLE_ID;
          document.head.appendChild(styleEl);
        }
        styleEl.textContent = SCOPED_CSS;
      }, []);

      // Esc 关闭弹窗
      useEffect(() => {
        if (!showToolsModal && !showVariablesModal && !previewOpen) return;
        const onKeyDown = (e) => {
          if (e.key === "Escape") {
            setShowToolsModal(false);
            setShowVariablesModal(false);
            setPreviewOpen(false);
          }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
      }, [showToolsModal, showVariablesModal, previewOpen]);

      const cloneProjectDefaults = (value) => {
        const src = value && typeof value === "object" ? value : {};
        return {
          enabled: src.enabled === true,
          rules: Array.isArray(src.rules) ? JSON.parse(JSON.stringify(src.rules)) : [],
        };
      };

      // 加载所有预设与状态
      const syncGuideFromPayload = (d) => {
        const nextSaved =
          typeof d?.subagentModelGuide === "string"
            ? d.subagentModelGuide
            : typeof d?.doc?.subagentModelGuide === "string"
            ? d.doc.subagentModelGuide
            : "";
        setSubagentModelGuideSaved((prevSaved) => {
          setSubagentModelGuideDraft((prevDraft) => (prevDraft === prevSaved ? nextSaved : prevDraft));
          return nextSaved;
        });
        if (d?.subagentModelSelection !== undefined) {
          setSubagentModelSelection(d.subagentModelSelection || null);
        }
      };

      const loadState = useCallback(() => {
        setBusy(true);
        fetch("/dsh-preset-editor/state", { cache: "no-store" })
          .then((r) => r.json())
          .then((d) => {
            if (d.ok) {
              setDoc(d.doc);
              setProjectInfo(d.projectDefaultsInfo || null);
              setProjectRuntime(d.projectRuntime || null);
              setPresetRoster(d.presetRoster || []);
              syncGuideFromPayload(d);
            } else {
              setNotice({ kind: "error", text: "读取预设失败: " + (d.error || "") });
            }
          })
          .catch((e) => setNotice({ kind: "error", text: "网络请求异常: " + e.message }))
          .finally(() => setBusy(false));
      }, []);

      // 单独刷新「目录默认预设」：会重置未保存草稿
      const loadProjects = useCallback(() => {
        setBusy(true);
        fetch("/dsh-preset-editor/state", { cache: "no-store" })
          .then((r) => r.json())
          .then((d) => {
            if (d.ok) {
              setDoc(d.doc);
              setProjectInfo(d.projectDefaultsInfo || null);
              setProjectRuntime(d.projectRuntime || null);
              setPresetRoster(d.presetRoster || []);
              setProjectDraft(cloneProjectDefaults(d.doc && d.doc.projectDefaults));
              syncGuideFromPayload(d);
            } else {
              setNotice({ kind: "error", text: "读取目录默认预设失败: " + (d.error || "") });
            }
          })
          .catch((e) => setNotice({ kind: "error", text: "网络请求异常: " + e.message }))
          .finally(() => setBusy(false));
      }, []);

      // 加载可用 AI 工具列表
      const loadTools = useCallback(() => {
        fetch("/dsh-preset-editor/tools", { cache: "no-store" })
          .then((r) => r.json())
          .then((d) => {
            if (d.ok) {
              setAllTools(d.tools || []);
              setRuntimeTools(d.runtimeTools || []);
              setFilteredDshCount(Number(d.filteredDshCount) || 0);
            }
          })
          .catch(() => {});
      }, []);

      // 加载当前 DSH 已配置上游的模型目录
      const loadModels = useCallback(() => {
        setModelBusy(true);
        fetch("/dsh-preset-editor/models", { cache: "no-store" })
          .then((r) => r.json())
          .then((d) => {
            if (d.subagentModelSelection !== undefined || typeof d.subagentModelGuide === "string") {
              syncGuideFromPayload(d);
            }
            if (d.ok) {
              setModelCatalog(d);
            } else {
              const errMsg = d.error || "未知错误";
              setModelCatalog({ ok: false, error: errMsg, providers: [], default: null });
              setNotice({ kind: "error", text: "读取模型目录失败: " + errMsg });
            }
          })
          .catch((e) => {
            const errMsg = e && e.message ? e.message : String(e);
            setModelCatalog({ ok: false, error: errMsg, providers: [], default: null });
            setNotice({ kind: "error", text: "读取模型目录失败: " + errMsg });
          })
          .finally(() => setModelBusy(false));
      }, []);

      // 保存或清空「子代理多模型用途说明」
      const handleSaveSubagentModelGuide = useCallback((nextText) => {
        setGuideBusy(true);
        const payload = typeof nextText === "string" ? nextText : "";
        return fetch("/dsh-preset-editor/subagent-model-guide", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ guide: payload }),
        })
          .then((r) => r.json())
          .then((d) => {
            if (d.ok) {
              if (d.doc) setDoc(d.doc);
              const savedVal = typeof d.subagentModelGuide === "string" ? d.subagentModelGuide : "";
              setSubagentModelGuideSaved(savedVal);
              setSubagentModelGuideDraft(savedVal);
              if (d.subagentModelSelection !== undefined) {
                setSubagentModelSelection(d.subagentModelSelection || null);
              }
              setNotice({
                kind: "ok",
                text: savedVal ? "已保存子代理多模型用途说明。" : "已清空子代理多模型用途说明，当前不再注入。",
              });
            } else {
              setNotice({ kind: "error", text: "保存失败: " + (d.error || "") });
            }
          })
          .catch((e) => setNotice({ kind: "error", text: "保存失败: " + e.message }))
          .finally(() => setGuideBusy(false));
      }, []);

      // 保存/清除任意预设的默认模型绑定
      const handleSavePresetModel = useCallback((presetId, model) => {
        return fetch("/dsh-preset-editor/preset-model", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ presetId, model }),
        })
          .then((r) => r.json())
          .then((d) => {
            if (d.ok) {
              setDoc(d.doc);
              if (Array.isArray(d.presetRoster)) {
                setPresetRoster(d.presetRoster);
              }
              setNotice({
                kind: "ok",
                text: model
                  ? `已更新预设「${presetId}」的默认模型绑定`
                  : `已清除预设「${presetId}」的默认模型绑定`,
              });
              return { ok: true };
            }
            setNotice({ kind: "error", text: "保存模型绑定失败: " + (d.error || "") });
            return { ok: false, error: d.error || "保存失败" };
          })
          .catch((e) => {
            setNotice({ kind: "error", text: "保存模型绑定失败: " + e.message });
            return { ok: false, error: e.message };
          });
      }, []);

      useEffect(() => {
        loadState();
        loadTools();
        loadModels();
      }, [loadState, loadTools, loadModels]);

      useEffect(() => {
        if (notice.kind !== "idle") {
          const t = setTimeout(() => setNotice({ kind: "idle", text: "" }), 5500);
          return () => clearTimeout(t);
        }
      }, [notice]);

      const presetsList = useMemo(() => (doc && doc.presets ? Object.values(doc.presets) : []), [doc]);
      const mainPresetsList = useMemo(
        () => presetsList.filter((p) => p && p.subagentOnly !== true),
        [presetsList],
      );
      const subagentPresetsList = useMemo(
        () => presetsList.filter((p) => p && p.subagentOnly === true),
        [presetsList],
      );

      // 新建/编辑预设
      const emptyTeamConfig = () => ({
        enabled: true,
        autoEnableBoard: true,
        mode: "on-demand",
        members: [],
      });

      const handleOpenCreate = (opts = {}) => {
        const subagentOnly = opts?.subagentOnly === true || (opts?.subagentOnly === undefined && view === "subagents");
        const fromTab = opts?.fromTab || (view === "subagents" ? "subagents" : "presets");
        const defaultToolIds = allTools.filter((t) => t.defaultEnabled).map((t) => t.id);
        loadModels();
        setReturnTab(fromTab);
        setDraft({
          id: "",
          name: "",
          description: "",
          subagentOnly,
          ...Object.fromEntries(BUILTIN_PROMPT_FILTERS.map((f) => [f.key, false])),
          model: null,
          team: null,
          enabledTools: defaultToolIds.length > 0
            ? defaultToolIds
            : ["time-context", "tool-bash", "tool-pwsh", "tool-fs", "tool-fs-search", "tool-jobs", "tool-web", "tool-skill", "tool-ask-user", "tool-todo", "tool-present", "tool-goal", "plan-mode", "tool-subagent", "tool-schedule", "compaction"],
          entries: [
            { id: "e-1", role: "system", text: "", enabled: true },
            { id: "e-2", role: "user", text: "", enabled: true },
            { id: "e-3", role: "assistant", text: "", enabled: true },
          ],
        });
        setExpandedMemberPrompts({});
        setView("create");
        setNotice({ kind: "idle", text: "" });
        setSaveConflict(null);
      };

      const handleOpenEdit = (preset, fromTab) => {
        const copy = JSON.parse(JSON.stringify(preset));
        if (copy.entries && copy.entries.length > 0) {
          copy.entries[0].role = "system";
          copy.entries[0].enabled = true;
        }
        if (!copy.model || typeof copy.model !== "object") copy.model = null;
        if (!copy.team || typeof copy.team !== "object") copy.team = null;
        copy.subagentOnly = copy.subagentOnly === true;
        for (const f of BUILTIN_PROMPT_FILTERS) {
          copy[f.key] = copy[f.key] === true;
        }
        loadModels();
        setReturnTab(fromTab || (view === "subagents" || copy.subagentOnly ? "subagents" : "presets"));
        setExpandedMemberPrompts({});
        setDraft(copy);
        setView("edit");
        setNotice({ kind: "idle", text: "" });
        setSaveConflict(null);
        setDeleteConfirmId(null);
        setDeleteImpact(null);
      };

      const handleCancel = () => {
        setDraft(null);
        setExpandedMemberPrompts({});
        setSaveConflict(null);
        setDeleteConfirmId(null);
        setDeleteImpact(null);
        setView(returnTab || "presets");
      };

      const buildDraftPayload = useCallback((src) => {
        const idClean = String(src?.id || "").trim().toLowerCase();
        const teamToolEnabled = Array.isArray(src?.enabledTools) && src.enabledTools.includes("preset-team");
        const preparedTeam = src?.team
          ? {
              enabled: teamToolEnabled,
              autoEnableBoard: src.team.autoEnableBoard !== false,
              mode: src.team.mode || "on-demand",
              members: (Array.isArray(src.team.members) ? src.team.members : []).map((m) => {
                const maxDepthVal =
                  m.maxDepth !== undefined && m.maxDepth !== null && m.maxDepth !== ""
                    ? Number(m.maxDepth)
                    : undefined;
                return {
                  name: String(m.name || "").trim().toLowerCase(),
                  role: String(m.role || "").trim(),
                  presetId: String(m.presetId || "").trim(),
                  ...(m.model && m.model.provider && m.model.model
                    ? {
                        model: {
                          provider: m.model.provider,
                          model: m.model.model,
                          ...(m.model.reasoningEffort ? { reasoningEffort: m.model.reasoningEffort } : {}),
                        },
                      }
                    : {}),
                  ...(maxDepthVal !== undefined && Number.isSafeInteger(maxDepthVal) ? { maxDepth: maxDepthVal } : {}),
                  ...(m.writeScope && String(m.writeScope).trim() ? { writeScope: String(m.writeScope).trim() } : {}),
                  ...(m.systemPrompt && String(m.systemPrompt).trim() ? { systemPrompt: String(m.systemPrompt).trim() } : {}),
                };
              }),
            }
          : teamToolEnabled
            ? emptyTeamConfig()
            : undefined;
        return {
          ...src,
          id: idClean,
          subagentOnly: src?.subagentOnly === true,
          ...Object.fromEntries(BUILTIN_PROMPT_FILTERS.map((f) => [f.key, src?.[f.key] === true])),
          model: src?.model && src.model.provider && src.model.model
            ? {
                provider: src.model.provider,
                model: src.model.model,
                ...(src.model.reasoningEffort ? { reasoningEffort: src.model.reasoningEffort } : {}),
              }
            : null,
          ...(preparedTeam ? { team: preparedTeam } : { team: undefined }),
        };
      }, []);

      const runContextPreview = useCallback((sourcePreset, options = {}) => {
        if (!sourcePreset) return;
        const payload = buildDraftPayload(sourcePreset);
        setPreviewTarget(options.fromDraft ? "draft" : sourcePreset);
        setPreviewOpen(true);
        setPreviewLoading(true);
        setPreviewError("");
        setCopiedKey("");
        if (!options.keepTab) setPreviewTab("assembled");

        fetch("/dsh-preset-editor/preview", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ preset: payload }),
        })
          .then((r) => r.json())
          .then((d) => {
            if (d && d.ok) {
              setPreviewData(d);
            } else {
              setPreviewData(null);
              setPreviewError((d && d.error) || "预览请求失败");
            }
          })
          .catch((e) => {
            setPreviewData(null);
            setPreviewError("预览请求异常: " + (e && e.message ? e.message : String(e)));
          })
          .finally(() => setPreviewLoading(false));
      }, [buildDraftPayload]);

      const copyTextWithFeedback = useCallback((key, text) => {
        const value = String(text || "");
        const markCopied = () => {
          setCopiedKey(key);
          setTimeout(() => {
            setCopiedKey((prev) => (prev === key ? "" : prev));
          }, 1800);
        };
        if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          navigator.clipboard.writeText(value).then(markCopied).catch(() => {});
          return;
        }
        try {
          if (typeof document !== "undefined" && document.createElement && document.body) {
            const ta = document.createElement("textarea");
            ta.value = value;
            ta.style.position = "fixed";
            ta.style.opacity = "0";
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            document.body.removeChild(ta);
            markCopied();
          }
        } catch {}
      }, []);

      const submitPreset = (onConflict) => {
        const payload = buildDraftPayload(draft);
        setBusy(true);
        return fetch("/dsh-preset-editor/save", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            preset: payload,
            onConflict,
          }),
        })
          .then((r) => r.json())
          .then((d) => {
            if (d.ok) {
              setDoc(d.doc);
              if (Array.isArray(d.presetRoster)) {
                setPresetRoster(d.presetRoster);
              } else {
                loadState();
              }
              setNotice({
                kind: "ok",
                text: draft.subagentOnly
                  ? `子 Agent 预设「${draft.name}」已保存（已在聊天选择器隐藏，可在固定团队中选用）。`
                  : `预设「${draft.name}」已保存并同步，新会话即可选用。`,
              });
              setView(returnTab || (draft.subagentOnly ? "subagents" : "presets"));
              setDraft(null);
              setSaveConflict(null);
            } else {
              setNotice({ kind: "error", text: "保存失败: " + (d.error || "") });
            }
          })
          .catch((e) => setNotice({ kind: "error", text: "保存请求失败: " + e.message }))
          .finally(() => setBusy(false));
      };

      const handleSave = () => {
        if (!draft) return;
        const idClean = draft.id.trim().toLowerCase();
        if (!idClean) {
          setNotice({ kind: "error", text: "请输入预设 ID。" });
          return;
        }
        if (!/^[a-z0-9][a-z0-9-]*$/.test(idClean)) {
          setNotice({ kind: "error", text: "预设 ID 只能包含小写字母、数字和连字符（-），且必须以字母或数字开头。" });
          return;
        }
        if (!draft.name.trim()) {
          setNotice({ kind: "error", text: "请输入预设显示名称。" });
          return;
        }
        if (!draft.entries || draft.entries.length === 0) {
          setNotice({ kind: "error", text: "预设消息列表不能为空，第 #1 条必须是启用的 system 提示词。" });
          return;
        }
        if (draft.entries[0].role !== "system" || draft.entries[0].enabled !== true) {
          setNotice({ kind: "error", text: "第 #1 条必须固定为 system 且保持启用状态。" });
          return;
        }

        const badVars = new Set();
        for (const entry of draft.entries) {
          if (entry.role !== "system" || entry.enabled === false) continue;
          for (const bad of findUnsupportedTemplateVariables(entry.text)) {
            badVars.add(bad);
          }
        }
        if (badVars.size > 0) {
          setNotice({
            kind: "error",
            text: `system 提示词里存在不支持或格式错误的模板变量：${Array.from(badVars).join("、")}。只支持 {{model}} 和 {{provider}}。`,
          });
          return;
        }

        const boundModel =
          draft.model && draft.model.provider && draft.model.model
            ? {
                provider: draft.model.provider,
                model: draft.model.model,
                ...(draft.model.reasoningEffort ? { reasoningEffort: draft.model.reasoningEffort } : {}),
              }
            : null;
        if (draft.model && (draft.model.provider || draft.model.model) && !boundModel) {
          setNotice({ kind: "error", text: "绑定默认模型需要同时选择上游与模型，或清空绑定。" });
          return;
        }

        if (Array.isArray(draft.enabledTools) && draft.enabledTools.includes("preset-team")) {
          const teamMembers = Array.isArray(draft.team && draft.team.members) ? draft.team.members : [];
          const seenMemberNames = new Set();
          for (let i = 0; i < teamMembers.length; i += 1) {
            const member = teamMembers[i] || {};
            const mName = String(member.name || "").trim().toLowerCase();
            if (!mName) {
              setNotice({ kind: "error", text: `第 ${i + 1} 位团队成员名称不能为空。` });
              return;
            }
            if (mName === "lead" || !/^[a-z][a-z0-9-]{0,31}$/.test(mName)) {
              setNotice({
                kind: "error",
                text: `团队成员名称「${mName}」不合法：须为 1~32 位小写字母/数字/连字符（以字母开头），且不能使用保留名 lead。`,
              });
              return;
            }
            if (seenMemberNames.has(mName)) {
              setNotice({ kind: "error", text: `团队成员名称重复：「${mName}」，请保持团队内唯一。` });
              return;
            }
            seenMemberNames.add(mName);
            if (!String(member.presetId || "").trim()) {
              setNotice({ kind: "error", text: `团队成员「${mName}」必须选择一个绑定的子预设。` });
              return;
            }
            if (member.model && ((member.model.provider && !member.model.model) || (!member.model.provider && member.model.model))) {
              setNotice({ kind: "error", text: `团队成员「${mName}」的专属模型需要同时选择上游与模型。` });
              return;
            }
            if (member.maxDepth !== undefined && member.maxDepth !== null && member.maxDepth !== "") {
              const md = Number(member.maxDepth);
              if (!Number.isSafeInteger(md) || md < 0) {
                setNotice({ kind: "error", text: `团队成员「${mName}」的 maxDepth 必须是非负整数。` });
                return;
              }
            }
          }
        }

        if (view === "create") {
          const existing =
            (doc && doc.presets ? doc.presets[idClean] : undefined) ||
            presetRoster.find((row) => row.id === idClean);
          if (existing) {
            setSaveConflict({ id: idClean, name: (existing && (existing.name || existing.displayName)) || idClean });
            setNotice({ kind: "error", text: `预设 ID「${idClean}」已存在，请确认覆盖或另存为新 ID。` });
            return;
          }
          submitPreset("error");
          return;
        }
        submitPreset("overwrite");
      };

      const loadDeleteImpact = useCallback((id) => {
        setDeleteImpact(null);
        fetch("/dsh-preset-editor/delete", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id, dryRun: true }),
        })
          .then((r) => r.json())
          .then((d) => {
            if (
              d.ok &&
              ((Array.isArray(d.rules) && d.rules.length > 0) ||
                (Array.isArray(d.affectedTeamMembers) && d.affectedTeamMembers.length > 0))
            ) {
              setDeleteImpact({
                id,
                rules: Array.isArray(d.rules) ? d.rules : [],
                modelBinding: d.modelBinding || null,
                affectedTeamMembers: Array.isArray(d.affectedTeamMembers) ? d.affectedTeamMembers : [],
              });
            }
          })
          .catch(() => {});
      }, []);

      const handleDelete = (id) => {
        setBusy(true);
        fetch("/dsh-preset-editor/delete", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id }),
        })
          .then((r) => r.json())
          .then((d) => {
            if (d.ok) {
              setDoc(d.doc);
              if (Array.isArray(d.presetRoster)) {
                setPresetRoster(d.presetRoster);
              } else {
                loadState();
              }
              const removedRules = Array.isArray(d.removedRules) ? d.removedRules : [];
              const removedTeamMembers = Array.isArray(d.removedTeamMembers) ? d.removedTeamMembers : [];
              const parts = [];
              if (removedRules.length > 0) parts.push(`清理了 ${removedRules.length} 条目录规则`);
              if (removedTeamMembers.length > 0) parts.push(`同步移除了 ${removedTeamMembers.length} 个预设团队中的成员引用`);
              const extra = parts.length > 0 ? "（" + parts.join("，") + "）" : "";
              setNotice({ kind: "ok", text: "预设已删除" + extra + "。" });
              if (removedRules.length > 0) {
                setProjectDraft(cloneProjectDefaults(d.doc && d.doc.projectDefaults));
                setProjectInfo((prev) => {
                  const base = prev && typeof prev === "object" ? prev : {};
                  const rules = Array.isArray(base.rules) ? base.rules : [];
                  return { ...base, rules: rules.filter((rule) => rule.presetId !== id) };
                });
              }
              if (view === "edit" && draft && draft.id === id) {
                setView(returnTab || (draft.subagentOnly ? "subagents" : "presets"));
                setDraft(null);
              }
            } else {
              setNotice({ kind: "error", text: "删除失败: " + (d.error || "") });
            }
          })
          .catch((e) => setNotice({ kind: "error", text: "删除失败: " + e.message }))
          .finally(() => {
            setBusy(false);
            setDeleteConfirmId(null);
            setDeleteImpact(null);
          });
      };

      const handleExportSingle = (id, presetName) => {
        fetch("/dsh-preset-editor/export?id=" + encodeURIComponent(id))
          .then((r) => r.text())
          .then((text) => {
            downloadFile(text, `preset-${presetName || id}.json`);
            setNotice({ kind: "ok", text: `预设「${presetName || id}」已导出。` });
          })
          .catch((e) => setNotice({ kind: "error", text: "导出失败: " + e.message }));
      };

      const handleImportClick = () => {
        if (fileInputRef.current) fileInputRef.current.click();
      };

      const handleFileSelected = (event) => {
        const file = event.target.files && event.target.files[0];
        event.target.value = "";
        if (!file) return;

        const reader = new FileReader();
        reader.onload = () => {
          const raw = String(reader.result || "").trim();
          if (!raw) {
            setNotice({ kind: "error", text: "文件内容为空。" });
            return;
          }
          let isFullBackup = false;
          try {
            const parsed = JSON.parse(raw);
            isFullBackup = Boolean(parsed && parsed.presets && typeof parsed.presets === "object");
          } catch {
            setNotice({ kind: "error", text: "文件不是有效的 JSON 格式。" });
            return;
          }
          setBusy(true);
          fetch("/dsh-preset-editor/import", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ raw, onConflict: isFullBackup ? "overwrite" : "error" }),
          })
            .then((r) => r.json())
            .then((d) => {
              if (d.ok) {
                setDoc(d.doc);
                if (Array.isArray(d.presetRoster)) {
                  setPresetRoster(d.presetRoster);
                } else {
                  loadState();
                }
                setNotice({ kind: "ok", text: "预设导入成功，已同步到官方自定义预设。" });
                setView("presets");
              } else {
                setNotice({ kind: "error", text: "导入失败: " + (d.error || "") });
              }
            })
            .catch((e) => setNotice({ kind: "error", text: "导入失败: " + e.message }))
            .finally(() => setBusy(false));
        };
        reader.onerror = () => setNotice({ kind: "error", text: "读取文件失败。" });
        reader.readAsText(file);
      };

      // ── 目录默认预设操作 ──
      const updateProjectRule = (index, patch) => {
        setProjectDraft((prev) => {
          if (!prev) return prev;
          const rules = prev.rules.map((rule, i) => (i === index ? { ...rule, ...patch } : rule));
          return { ...prev, rules };
        });
      };

      const handleAddProjectRule = () => {
        const pathValue = String(newRule.path || "").trim();
        if (!pathValue) {
          setNotice({ kind: "error", text: "请填写或选择项目文件夹路径。" });
          return;
        }
        if (!newRule.presetId) {
          setNotice({ kind: "error", text: "请选择该文件夹对应的默认预设。" });
          return;
        }
        setProjectDraft((prev) => {
          const base = prev || { enabled: false, rules: [] };
          const rule = {
            id: "pd-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
            path: pathValue,
            presetId: newRule.presetId,
            enabled: newRule.enabled !== false,
            subfolders: newRule.subfolders !== false,
          };
          return { ...base, rules: [...base.rules, rule] };
        });
        setNewRule({ path: "", presetId: "", enabled: true, subfolders: true });
        setNotice({ kind: "ok", text: "规则已添加到草稿，点击「保存设置」后生效。" });
      };

      const handleRemoveProjectRule = (index) => {
        setProjectDraft((prev) => {
          if (!prev) return prev;
          return { ...prev, rules: prev.rules.filter((_, i) => i !== index) };
        });
      };

      const handlePickProjectDirectory = (ruleIndex = null) => {
        let pick;
        try {
          if (directoryPicker && typeof directoryPicker.pick === "function") {
            pick = directoryPicker.pick;
          } else {
            const service =
              (clientCtx && clientCtx.uiWorkspace) ||
              (clientCtx && typeof clientCtx.get === "function" && clientCtx.get("uiWorkspace")) ||
              null;
            if (service && typeof service.pickDirectory === "function") {
              pick = () => service.pickDirectory();
            }
          }
        } catch {
          pick = undefined;
        }
        if (typeof pick !== "function") {
          setNotice({ kind: "error", text: "当前环境不支持原生目录选择器，请直接粘贴绝对路径。" });
          return;
        }
        Promise.resolve()
          .then(() => pick())
          .then((picked) => {
            if (typeof picked === "string" && picked.trim()) {
              if (typeof ruleIndex === "number") {
                updateProjectRule(ruleIndex, { path: picked });
              } else {
                setNewRule((prev) => ({ ...prev, path: picked }));
              }
            }
          })
          .catch((error) => {
            setNotice({ kind: "error", text: "打开目录选择器失败: " + (error && error.message ? error.message : error) });
          });
      };

      const handleSaveProjects = () => {
        if (!projectDraft) return;
        setProjectBusy(true);
        fetch("/dsh-preset-editor/projects", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ projectDefaults: projectDraft }),
        })
          .then((r) => r.json())
          .then((d) => {
            if (d.ok) {
              setDoc(d.doc);
              setProjectInfo(d.projectDefaultsInfo || null);
              setProjectDraft(cloneProjectDefaults(d.doc && d.doc.projectDefaults));
              setNotice({ kind: "ok", text: "目录默认预设已保存，新建会话即按工作目录生效。" });
            } else {
              setNotice({ kind: "error", text: "保存失败: " + (d.error || "") });
            }
          })
          .catch((e) => setNotice({ kind: "error", text: "保存请求失败: " + e.message }))
          .finally(() => setProjectBusy(false));
      };

      // ── 草稿条目操作 ──
      const updateDraftField = (key, val) => {
        setDraft((prev) => ({ ...prev, [key]: val }));
      };

      const updateEntry = (idx, patch) => {
        setDraft((prev) => {
          const entries = prev.entries.map((e, i) => {
            if (i !== idx) return e;
            if (idx === 0) return { ...e, ...patch, role: "system", enabled: true };
            return { ...e, ...patch };
          });
          return { ...prev, entries };
        });
      };

      const appendTemplateVar = (idx, token) => {
        setDraft((prev) => {
          const entries = prev.entries.map((e, i) => {
            if (i !== idx) return e;
            const current = String(e.text || "");
            const sep = current.length === 0 || /[\s\n]$/.test(current) ? "" : " ";
            return { ...e, text: current + sep + token };
          });
          return { ...prev, entries };
        });
      };

      const addEntry = (role = "user") => {
        setDraft((prev) => ({
          ...prev,
          entries: [
            ...prev.entries,
            { id: "e-" + Date.now() + "-" + Math.random().toString(36).slice(2, 5), role, text: "", enabled: true },
          ],
        }));
      };

      const removeEntry = (idx) => {
        if (idx === 0) return;
        setDraft((prev) => ({
          ...prev,
          entries: prev.entries.filter((_, i) => i !== idx),
        }));
      };

      const moveEntry = (idx, dir) => {
        const targetIdx = idx + dir;
        if (idx === 0 || targetIdx <= 0) return;
        setDraft((prev) => {
          if (targetIdx >= prev.entries.length) return prev;
          const copy = [...prev.entries];
          const item = copy[idx];
          copy[idx] = copy[targetIdx];
          copy[targetIdx] = item;
          return { ...prev, entries: copy };
        });
      };

      const toggleTool = (toolId) => {
        setDraft((prev) => {
          const set = new Set(prev.enabledTools || []);
          const willEnable = !set.has(toolId);
          if (willEnable) set.add(toolId);
          else set.delete(toolId);
          let nextTeam = prev.team || null;
          if (toolId === "preset-team") {
            if (willEnable) {
              nextTeam = nextTeam && typeof nextTeam === "object"
                ? { ...emptyTeamConfig(), ...nextTeam, enabled: true }
                : emptyTeamConfig();
            } else if (nextTeam && typeof nextTeam === "object") {
              nextTeam = { ...nextTeam, enabled: false };
            }
          }
          return { ...prev, enabledTools: Array.from(set), team: nextTeam };
        });
      };

      const updateTeamField = (key, val) => {
        setDraft((prev) => {
          const base = prev.team && typeof prev.team === "object" ? prev.team : emptyTeamConfig();
          return { ...prev, team: { ...base, [key]: val } };
        });
      };

      const addTeamMember = () => {
        setDraft((prev) => {
          const base = prev.team && typeof prev.team === "object" ? prev.team : emptyTeamConfig();
          const list = Array.isArray(base.members) ? base.members : [];
          const used = new Set(list.map((m) => String(m.name || "").trim().toLowerCase()));
          let idx = list.length + 1;
          while (used.has(`member-${idx}`)) idx += 1;
          const defaultPreset =
            (presetRoster.find((r) => r.id === "standard" && r.id !== prev.id) ||
              presetRoster.find((r) => r.id !== prev.id) ||
              presetRoster[0] ||
              {}).id || "standard";
          return {
            ...prev,
            team: {
              ...base,
              members: [
                ...list,
                {
                  name: `member-${idx}`,
                  role: "",
                  presetId: defaultPreset,
                  model: null,
                  maxDepth: "",
                  writeScope: "",
                  systemPrompt: "",
                },
              ],
            },
          };
        });
      };

      const updateTeamMember = (index, patch) => {
        setDraft((prev) => {
          const base = prev.team && typeof prev.team === "object" ? prev.team : emptyTeamConfig();
          const list = Array.isArray(base.members) ? base.members : [];
          return {
            ...prev,
            team: {
              ...base,
              members: list.map((m, i) => (i === index ? { ...m, ...patch } : m)),
            },
          };
        });
      };

      const removeTeamMember = (index) => {
        setDraft((prev) => {
          const base = prev.team && typeof prev.team === "object" ? prev.team : emptyTeamConfig();
          const list = Array.isArray(base.members) ? base.members : [];
          return {
            ...prev,
            team: {
              ...base,
              members: list.filter((_, i) => i !== index),
            },
          };
        });
        setExpandedMemberPrompts((prev) => {
          const next = {};
          for (const [k, v] of Object.entries(prev)) {
            const ki = Number(k);
            if (!Number.isInteger(ki) || ki === index) continue;
            next[ki > index ? ki - 1 : ki] = v;
          }
          return next;
        });
      };

      const toggleMemberPrompt = (index) => {
        setExpandedMemberPrompts((prev) => ({ ...prev, [index]: !prev[index] }));
      };

      // ── 顶部标题栏与分段导航 ──
      const isEditingView = view === "create" || view === "edit";
      const boundCount = presetRoster.filter((r) => r.boundModel && r.boundModel.provider && r.boundModel.model).length;
      const projectRuleCount = doc && doc.projectDefaults && Array.isArray(doc.projectDefaults.rules)
        ? doc.projectDefaults.rules.length
        : 0;
      const projectEnabled = Boolean(doc && doc.projectDefaults && doc.projectDefaults.enabled);

      const renderTopChrome = () => {
        return h("div", { style: { display: "flex", flexDirection: "column", gap: "14px" } },
          !isEditingView
            ? h("div", { className: "dsh-pe-topbar" },
                h("div", null,
                  h("h1", { className: "dsh-pe-title" }, "预设编辑"),
                  h("p", { className: "dsh-pe-subtitle" },
                    "可视化编排预设提示词、请求级预填充、绑定默认模型，并按项目文件夹自动切换预设。"),
                ),
                h("div", { className: "dsh-pe-actions" },
                  h("button", { type: "button", className: "dsh-pe-btn", onClick: handleImportClick },
                    h(Icon, { name: "upload", size: 14 }), "导入"),
                  h("button", { type: "button", className: "dsh-pe-btn", onClick: () => setShowVariablesModal(true) },
                    h(Icon, { name: "info", size: 14 }), "预设说明"),
                  h("button", {
                    type: "button",
                    className: "dsh-pe-btn dsh-pe-btn-primary",
                    onClick: () =>
                      handleOpenCreate({
                        subagentOnly: view === "subagents",
                        fromTab: view === "subagents" ? "subagents" : "presets",
                      }),
                  },
                    h(Icon, { name: "plus", size: 14 }), view === "subagents" ? "新建子 Agent 预设" : "新建预设"),
                ),
              )
            : null,

          !isEditingView
            ? h("div", { className: "dsh-pe-tabs-row" },
                h("div", { className: "dsh-pe-tabs", role: "tablist", "aria-label": "预设编辑器视图" },
                  h("button", {
                    type: "button",
                    role: "tab",
                    "aria-selected": view === "presets",
                    className: "dsh-pe-tab" + (view === "presets" ? " is-active" : ""),
                    onClick: () => { setView("presets"); setDraft(null); loadState(); },
                  },
                    "预设库",
                    h("span", { className: "dsh-pe-tab-count" }, String(mainPresetsList.length)),
                  ),
                  h("button", {
                    type: "button",
                    role: "tab",
                    "aria-selected": view === "subagents",
                    className: "dsh-pe-tab" + (view === "subagents" ? " is-active" : ""),
                    onClick: () => { setView("subagents"); setDraft(null); loadState(); },
                  },
                    "子 Agent 预设",
                    h("span", { className: "dsh-pe-tab-count" }, String(subagentPresetsList.length)),
                  ),
                  h("button", {
                    type: "button",
                    role: "tab",
                    "aria-selected": view === "models",
                    className: "dsh-pe-tab" + (view === "models" ? " is-active" : ""),
                    onClick: () => { setView("models"); setDraft(null); loadModels(); },
                  },
                    "默认模型",
                    h("span", { className: "dsh-pe-tab-count" }, `${boundCount}/${presetRoster.length}`),
                  ),
                  h("button", {
                    type: "button",
                    role: "tab",
                    "aria-selected": view === "projects",
                    className: "dsh-pe-tab" + (view === "projects" ? " is-active" : ""),
                    onClick: () => { setView("projects"); setDraft(null); loadProjects(); },
                  },
                    h("span", { className: "dsh-pe-dot " + (projectEnabled ? "is-on" : "is-off") }),
                    "目录默认",
                    h("span", { className: "dsh-pe-tab-count" }, String(projectRuleCount)),
                  ),
                ),
                h("span", { style: { fontSize: "12px", color: "var(--dsh-pe-dim)" } },
                  view === "presets"
                    ? "保存后直接同步至 DSH 预设选择器"
                    : view === "subagents"
                    ? "聊天界面隐藏，仅用于团队成员与子代理调度"
                    : view === "models"
                    ? "支持绑定自定义主预设、子 Agent 预设与官方内置预设"
                    : "新建空白会话时按工作目录匹配（不含子 Agent 预设）"),
              )
            : null,

          notice.kind !== "idle"
            ? h("div", {
                className: "dsh-pe-banner " + (notice.kind === "ok" ? "dsh-pe-banner-ok" : "dsh-pe-banner-error"),
                style: { alignItems: "center", justifyContent: "space-between" },
              },
                h("div", { style: { display: "flex", alignItems: "center", gap: "8px", minWidth: 0 } },
                  h(Icon, { name: notice.kind === "ok" ? "check" : "alert", size: 15 }),
                  h("span", null, notice.text),
                ),
                h("button", {
                  type: "button",
                  className: "dsh-pe-btn dsh-pe-btn-xs dsh-pe-btn-ghost",
                  style: { color: "currentColor", padding: "2px 6px" },
                  onClick: () => setNotice({ kind: "idle", text: "" }),
                  title: "关闭提示",
                }, h(Icon, { name: "close", size: 13 })),
              )
            : null,

          h("input", {
            type: "file",
            accept: ".json,application/json",
            ref: fileInputRef,
            style: { display: "none" },
            onChange: handleFileSelected,
          }),
        );
      };

      // ── 损坏条目处理 ──
      const invalidPresets = doc && Array.isArray(doc.invalidPresets) ? doc.invalidPresets : [];
      const handlePurgeInvalid = (keys) => {
        setBusy(true);
        fetch("/dsh-preset-editor/purge-invalid", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(keys ? { keys } : {}),
        })
          .then((r) => r.json())
          .then((d) => {
            if (d.ok) {
              setDoc(d.doc);
              setNotice({ kind: "ok", text: `已清理 ${(d.removed || []).length} 条无法加载的条目。` });
            } else {
              setNotice({ kind: "error", text: "清理失败: " + (d.error || "") });
            }
          })
          .catch((e) => setNotice({ kind: "error", text: "清理失败: " + e.message }))
          .finally(() => setBusy(false));
      };

      const renderInvalidPresets = () => {
        if (invalidPresets.length === 0) return null;
        return h("div", { className: "dsh-pe-card", style: { borderColor: "color-mix(in srgb, var(--dsh-pe-warn) 40%, transparent)" } },
          h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap" } },
            h("div", { style: { display: "flex", alignItems: "center", gap: "8px", color: "var(--dsh-pe-warn-label)", fontWeight: 650, fontSize: "13.5px" } },
              h(Icon, { name: "alert", size: 15 }),
              `${invalidPresets.length} 条预设因格式不合法未加载（原样保留在存储文件中）`,
            ),
            h("button", {
              type: "button",
              className: "dsh-pe-btn dsh-pe-btn-sm",
              disabled: busy,
              onClick: () => handlePurgeInvalid(),
            }, "清理损坏条目"),
          ),
          h("div", { style: { display: "flex", flexDirection: "column", gap: "6px" } },
            invalidPresets.map((entry) =>
              h("div", {
                key: entry.key,
                style: {
                  padding: "8px 10px",
                  borderRadius: "var(--dsw-radius-sm, 6px)",
                  border: "1px solid var(--dsh-pe-border-soft)",
                  background: "var(--dsh-pe-platform)",
                },
              },
                h("span", { className: "dsh-pe-code-pill", style: { color: "var(--dsh-pe-ink)", fontWeight: 600 } }, entry.key),
                h("div", { style: { fontSize: "12px", color: "var(--dsh-pe-muted)", marginTop: "4px" } }, entry.error || ""),
              ),
            ),
          ),
        );
      };

      // ── Tab 1 & Tab 2 共享列表视图（主预设库 / 子 Agent 预设专用库） ──
      const renderPresetCollectionView = ({ items, query, setQuery, isSubagentTab }) => {
        if (!doc) {
          return h("div", { className: "dsh-pe-card" },
            h("span", { style: { fontSize: "13px", color: "var(--dsh-pe-muted)" } }, "正在读取预设…"));
        }

        const tabKey = isSubagentTab ? "subagents" : "presets";
        if (items.length === 0) {
          return h("div", { style: { display: "flex", flexDirection: "column", gap: "14px" } },
            !isSubagentTab ? renderInvalidPresets() : null,
            h("div", { className: "dsh-pe-card dsh-pe-empty" },
              h("div", { className: "dsh-pe-empty-icon" }, h(Icon, { name: "layers", size: 22 })),
              h("div", { style: { fontSize: "15px", fontWeight: 650, color: "var(--dsh-pe-ink)" } },
                isSubagentTab ? "还没有子 Agent 预设" : "还没有主对话预设"),
              h("div", { style: { fontSize: "13px", color: "var(--dsh-pe-muted)", maxWidth: "460px", lineHeight: 1.6 } },
                isSubagentTab
                  ? "子 Agent 预设不会出现在聊天顶部的预设选择器中，专门用于固定子 Agent 团队成员与子代理调度，可完整编排 system / user / assistant 预填充、工具集与默认模型。"
                  : "创建你的第一个主对话预设：组合专属系统人格、请求级 user / assistant 预填充与工具集合，保存后即可在对话顶部切换。"),
              h("div", { style: { display: "flex", gap: "8px", marginTop: "8px", flexWrap: "wrap", justifyContent: "center" } },
                h("button", {
                  type: "button",
                  className: "dsh-pe-btn dsh-pe-btn-primary",
                  onClick: () => handleOpenCreate({ subagentOnly: isSubagentTab, fromTab: tabKey }),
                },
                  h(Icon, { name: "plus", size: 14 }), isSubagentTab ? "新建子 Agent 预设" : "新建第一个预设"),
                h("button", { type: "button", className: "dsh-pe-btn", onClick: handleImportClick },
                  h(Icon, { name: "upload", size: 14 }), "导入 JSON 预设"),
              ),
            ),
          );
        }

        const q = query.trim().toLowerCase();
        const filteredPresets = q
          ? items.filter((p) =>
              (p.name || "").toLowerCase().includes(q) ||
              (p.id || "").toLowerCase().includes(q) ||
              (p.description || "").toLowerCase().includes(q))
          : items;

        return h("div", { style: { display: "flex", flexDirection: "column", gap: "14px" } },
          !isSubagentTab ? renderInvalidPresets() : null,
          isSubagentTab
            ? h("div", { className: "dsh-pe-banner dsh-pe-banner-info" },
                h(Icon, { name: "info", size: 15 }),
                h("span", null,
                  "这里的预设已标记为「子 Agent 预设」（",
                  h("code", { className: "dsh-pe-code-pill" }, "subagentOnly: true"),
                  "）：对聊天顶部与默认预设选择器隐藏，可在固定团队的成员配置中选择，拉起子代理时完整生效 system / user / assistant 预填充、工具集与默认模型。"))
            : null,

          // 工具条
          h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap" } },
            items.length >= 2
              ? h("div", { style: { position: "relative", flex: "1", maxWidth: "300px", minWidth: "200px" } },
                  h("span", {
                    style: {
                      position: "absolute",
                      left: "10px",
                      top: "50%",
                      transform: "translateY(-50%)",
                      color: "var(--dsh-pe-dim)",
                      pointerEvents: "none",
                      display: "inline-flex",
                    },
                  }, h(Icon, { name: "search", size: 14 })),
                  h("input", {
                    className: "dsh-pe-input",
                    style: { paddingLeft: "32px", fontSize: "12.5px" },
                    placeholder: isSubagentTab ? "搜索子 Agent 预设名称、ID 或描述…" : "搜索预设名称、ID 或描述…",
                    value: query,
                    onChange: (e) => setQuery(e.target.value),
                  }),
                )
              : h("div"),
            h("div", { style: { display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" } },
              h("span", { style: { fontSize: "12px", color: "var(--dsh-pe-muted)" } },
                q
                  ? `匹配 ${filteredPresets.length} / ${items.length} 个${isSubagentTab ? "子 Agent " : ""}预设`
                  : `共 ${items.length} 个${isSubagentTab ? "子 Agent " : "主对话"}预设`),
              isSubagentTab
                ? h("button", {
                    type: "button",
                    className: "dsh-pe-btn dsh-pe-btn-sm dsh-pe-btn-primary",
                    onClick: () => handleOpenCreate({ subagentOnly: true, fromTab: "subagents" }),
                  }, h(Icon, { name: "plus", size: 13 }), "新建子 Agent 预设")
                : null,
            ),
          ),

          filteredPresets.length === 0
            ? h("div", { className: "dsh-pe-card dsh-pe-empty", style: { padding: "28px 20px" } },
                h("div", { style: { fontSize: "13px", color: "var(--dsh-pe-muted)" } }, `未找到匹配「${query}」的预设`),
                h("button", { type: "button", className: "dsh-pe-btn dsh-pe-btn-sm", onClick: () => setQuery("") }, "清除筛选"),
              )
            : h("div", { className: "dsh-pe-preset-grid" },
                filteredPresets.map((p) => {
                  const toolCount = (p.enabledTools || []).length;
                  const entries = p.entries || [];
                  const sysCount = entries.filter((e) => e.role === "system").length;
                  const userCount = entries.filter((e) => e.role === "user").length;
                  const asstCount = entries.filter((e) => e.role === "assistant").length;
                  const modelText = formatModelLabel(p.model);

                  return h("div", {
                    key: p.id,
                    className: "dsh-pe-preset-card",
                    onClick: () => handleOpenEdit(p, tabKey),
                  },
                    // 头部
                    h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" } },
                      h("div", { style: { minWidth: 0, flex: 1 } },
                        h("div", { style: { fontSize: "15px", fontWeight: 650, color: "var(--dsh-pe-ink)", wordBreak: "break-word" } },
                          p.name || p.id),
                        h("div", { style: { marginTop: "4px", display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" } },
                          h("span", { className: "dsh-pe-code-pill" }, p.id),
                          p.subagentOnly === true
                            ? h("span", { className: "dsh-pe-pill dsh-pe-pill-assistant" }, "子 Agent 预设")
                            : null,
                          (() => {
                            const activeFilters = BUILTIN_PROMPT_FILTERS.filter((f) => p[f.key] === true);
                            if (activeFilters.length === 0) return null;
                            if (activeFilters.length <= 2) {
                              return activeFilters.map((f) =>
                                h("span", { key: f.key, className: "dsh-pe-pill dsh-pe-pill-success" }, f.pill),
                              );
                            }
                            return h("span", {
                              className: "dsh-pe-pill dsh-pe-pill-success",
                              title: activeFilters.map((f) => f.title).join("、"),
                            }, `已过滤 ${activeFilters.length} 项内置提示`);
                          })(),
                        ),
                      ),
                      h("span", { className: "dsh-pe-pill dsh-pe-pill-info" },
                        h(Icon, { name: "wrench", size: 11 }), `${toolCount} 工具`),
                    ),

                    // 默认模型一行
                    h("div", { style: { display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", minHeight: "20px" } },
                      modelText
                        ? h("span", { className: "dsh-pe-pill dsh-pe-pill-success", style: { maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis" } },
                            h(Icon, { name: "cpu", size: 11 }), modelText)
                        : h("span", { style: { fontSize: "12px", color: "var(--dsh-pe-dim)" } }, "默认模型：跟随 DSH 全局默认"),
                    ),

                    // 描述
                    p.description
                      ? h("p", {
                          className: "dsh-pe-clamp-2",
                          style: { margin: 0, fontSize: "12.5px", color: "var(--dsh-pe-muted)", lineHeight: 1.5 },
                        }, p.description)
                      : null,

                    // 条目统计 + 操作行
                    h("div", {
                      style: {
                        marginTop: "auto",
                        paddingTop: "10px",
                        borderTop: "1px solid var(--dsh-pe-border-soft)",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "8px",
                        flexWrap: "wrap",
                      },
                      onClick: (e) => e.stopPropagation(),
                    },
                      h("div", { style: { display: "flex", gap: "5px", flexWrap: "wrap", alignItems: "center" } },
                        h("span", { className: "dsh-pe-pill dsh-pe-pill-info" }, `sys ${sysCount}`),
                        userCount > 0 ? h("span", { className: "dsh-pe-pill dsh-pe-pill-success" }, `user ${userCount}`) : null,
                        asstCount > 0 ? h("span", { className: "dsh-pe-pill dsh-pe-pill-assistant" }, `asst ${asstCount}`) : null,
                        (p.enabledTools || []).includes("preset-team")
                          ? h("span", { className: "dsh-pe-pill dsh-pe-pill-warn" },
                              `团队 ${(p.team && Array.isArray(p.team.members) ? p.team.members.length : 0)}人`)
                          : null,
                      ),
                      h("div", { style: { display: "flex", gap: "4px", alignItems: "center" } },
                        h("button", {
                          type: "button",
                          className: "dsh-pe-btn dsh-pe-btn-xs",
                          title: "预览最终拼接后的系统提示词与上下文预填充",
                          onClick: (e) => { e.stopPropagation(); runContextPreview(p); },
                        }, h(Icon, { name: "eye", size: 11 }), "预览"),
                        h("button", {
                          type: "button",
                          className: "dsh-pe-btn dsh-pe-btn-xs",
                          onClick: (e) => { e.stopPropagation(); handleOpenEdit(p, tabKey); },
                        }, "编辑"),
                        h("button", {
                          type: "button",
                          className: "dsh-pe-btn dsh-pe-btn-xs",
                          onClick: (e) => { e.stopPropagation(); handleExportSingle(p.id, p.name); },
                        }, "导出"),
                        deleteConfirmId === p.id
                          ? h("div", { style: { display: "inline-flex", gap: "4px" } },
                              h("button", {
                                type: "button",
                                className: "dsh-pe-btn dsh-pe-btn-xs dsh-pe-btn-danger",
                                onClick: (e) => { e.stopPropagation(); handleDelete(p.id); },
                              }, "确认删除"),
                              h("button", {
                                type: "button",
                                className: "dsh-pe-btn dsh-pe-btn-xs dsh-pe-btn-ghost",
                                onClick: (e) => { e.stopPropagation(); setDeleteConfirmId(null); setDeleteImpact(null); },
                              }, "取消"),
                            )
                          : h("button", {
                              type: "button",
                              className: "dsh-pe-btn dsh-pe-btn-xs dsh-pe-btn-danger-text",
                              onClick: (e) => { e.stopPropagation(); setDeleteConfirmId(p.id); loadDeleteImpact(p.id); },
                            }, "删除"),
                      ),
                    ),

                    deleteConfirmId === p.id && deleteImpact && deleteImpact.id === p.id
                      ? h("div", {
                          className: "dsh-pe-banner dsh-pe-banner-warn",
                          style: { padding: "8px 10px", fontSize: "12px" },
                          onClick: (e) => e.stopPropagation(),
                        },
                          h(Icon, { name: "alert", size: 14 }),
                          h("span", null,
                            deleteImpact.rules && deleteImpact.rules.length > 0
                              ? `删除将清理 ${deleteImpact.rules.length} 条目录规则：${deleteImpact.rules.map((rule) => rule.path).join("、")}。`
                              : "",
                            deleteImpact.affectedTeamMembers && deleteImpact.affectedTeamMembers.length > 0
                              ? `将同步移除团队引用：${deleteImpact.affectedTeamMembers.map((item) => `${item.presetName} (${item.members.join(", ")})`).join("；")}。`
                              : "",
                            deleteImpact.modelBinding ? "（含默认模型绑定）" : ""),
                        )
                      : null,
                  );
                }),
              ),
        );
      };

      // ── Tab 2: 默认模型绑定视图（自定义 + 官方内置） ──
      const renderModelsView = () => {
        const rows = presetRoster || [];
        const providers = (modelCatalog && modelCatalog.providers) || [];
        const catalogLoaded = Boolean(modelCatalog && modelCatalog.ok);
        const catalogFailed = Boolean(modelCatalog && modelCatalog.ok === false);
        const catalogEmpty = Boolean(catalogLoaded && providers.length === 0 && !modelBusy);
        const defaultSelection = (modelCatalog && modelCatalog.default) || null;
        const customMainRows = rows.filter((r) => r.source !== "official" && r.subagentOnly !== true);
        const subagentRows = rows.filter((r) => r.source !== "official" && r.subagentOnly === true);
        const officialRows = rows.filter((r) => r.source === "official");

        return h("div", { style: { display: "flex", flexDirection: "column", gap: "16px" } },
          // 顶部全局模型摘要卡片
          h("div", { className: "dsh-pe-card", style: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" } },
            h("div", { style: { flex: 1, minWidth: "240px" } },
              h("div", { style: { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" } },
                h("span", { className: "dsh-pe-section-title" }, "DSH 当前全局默认模型"),
                defaultSelection
                  ? h("span", { className: "dsh-pe-code-pill", style: { color: "var(--dsh-pe-ink)" } },
                      formatModelLabel(defaultSelection))
                  : h("span", { className: "dsh-pe-pill" }, modelBusy ? "读取中…" : "未设置或不可用"),
              ),
              h("div", { className: "dsh-pe-section-sub", style: { marginTop: "4px" } },
                "为任意预设绑定首选上游模型与思考强度：新对话未手动改过模型时自动套用，用户手动改选后不会被覆盖。"),
            ),
            h("button", {
              type: "button",
              className: "dsh-pe-btn dsh-pe-btn-sm",
              disabled: modelBusy,
              onClick: loadModels,
            }, h(Icon, { name: "refresh", size: 13 }), modelBusy ? "刷新中…" : "刷新模型目录"),
          ),

          // 子代理多模型用途说明（默认空，无任何预填充/示例，自动绑定 DSH subagentModelSelection 开关）
          (() => {
            const guideNonEmpty = subagentModelGuideSaved.trim().length > 0;
            const guideDirty = subagentModelGuideDraft !== subagentModelGuideSaved;
            const selectionEnabled = Boolean(subagentModelSelection && subagentModelSelection.enabled);
            const badgeNode = !guideNonEmpty
              ? h("span", { className: "dsh-pe-pill" }, "未填写 · 当前不注入")
              : selectionEnabled
              ? h("span", { className: "dsh-pe-pill dsh-pe-pill-success" },
                  h("span", { className: "dsh-pe-dot is-on" }), "已开启 · 自动生效")
              : h("span", { className: "dsh-pe-pill dsh-pe-pill-warn" },
                  h("span", { className: "dsh-pe-dot is-warn" }), "未开启 · 自动失效");

            return h("div", { className: "dsh-pe-card" },
              h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px", flexWrap: "wrap" } },
                h("div", { style: { flex: 1, minWidth: "240px" } },
                  h("div", { style: { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" } },
                    h("span", { className: "dsh-pe-section-title" }, "子代理多模型用途说明"),
                    badgeNode,
                    guideDirty
                      ? h("span", { className: "dsh-pe-pill dsh-pe-pill-warn" }, "未保存")
                      : null,
                  ),
                  h("div", { className: "dsh-pe-section-sub", style: { marginTop: "4px" } },
                    "自动绑定 DSH 原生子代理多选模型开关：在 DSH 开启多选模型时向支持多选模型的会话原文注入下方内容，关闭或留空自动失效。"),
                ),
                h("div", { style: { display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap" } },
                  h("button", {
                    type: "button",
                    className: "dsh-pe-btn dsh-pe-btn-sm " + (guideDirty ? "dsh-pe-btn-primary" : ""),
                    disabled: guideBusy || !guideDirty,
                    onClick: () => handleSaveSubagentModelGuide(subagentModelGuideDraft),
                  }, h(Icon, { name: "check", size: 13 }), guideBusy ? "保存中…" : "保存"),
                  (subagentModelGuideDraft.length > 0 || subagentModelGuideSaved.length > 0)
                    ? h("button", {
                        type: "button",
                        className: "dsh-pe-btn dsh-pe-btn-sm dsh-pe-btn-ghost",
                        disabled: guideBusy,
                        onClick: () => handleSaveSubagentModelGuide(""),
                      }, "清空")
                    : null,
                ),
              ),
              h("textarea", {
                className: "dsh-pe-textarea",
                style: { minHeight: "100px" },
                value: subagentModelGuideDraft,
                onChange: (e) => setSubagentModelGuideDraft(e.target.value),
              }),
              subagentModelSelection && subagentModelSelection.detail
                ? h("div", { style: { fontSize: "11.5px", color: "var(--dsh-pe-dim)" } },
                    subagentModelSelection.detail)
                : null,
            );
          })(),

          catalogFailed
            ? h("div", { className: "dsh-pe-banner dsh-pe-banner-warn" },
                h(Icon, { name: "alert", size: 15 }),
                h("span", null, "模型目录读取失败：" + (modelCatalog.error || "请检查 DSH 模型配置或点击「刷新模型目录」重试。")))
            : null,
          catalogEmpty
            ? h("div", { className: "dsh-pe-banner dsh-pe-banner-info" },
                h(Icon, { name: "info", size: 15 }),
                h("span", null, "当前 DSH 未返回可用上游模型；请先在「模型」设置中配置 Provider 与凭据后点击「刷新模型目录」。"))
            : null,

          rows.length === 0
            ? h("div", { className: "dsh-pe-card dsh-pe-empty", style: { padding: "32px 20px" } },
                h("div", { style: { fontSize: "13px", color: "var(--dsh-pe-muted)" } }, "暂未读取到预设名册，请稍后刷新重试。"))
            : null,

          customMainRows.length > 0
            ? h("div", { style: { display: "flex", flexDirection: "column", gap: "10px" } },
                h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center" } },
                  h("span", { className: "dsh-pe-section-title" }, `自定义主预设 (${customMainRows.length})`),
                  h("span", { className: "dsh-pe-section-sub" }, "提示词与工具可在「预设库」修改"),
                ),
                customMainRows.map((row) => h(PresetModelRow, {
                  key: row.id,
                  preset: row,
                  providers,
                  catalogLoaded,
                  onSave: handleSavePresetModel,
                  disabled: modelBusy,
                })),
              )
            : null,

          subagentRows.length > 0
            ? h("div", { style: { display: "flex", flexDirection: "column", gap: "10px" } },
                h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center" } },
                  h("span", { className: "dsh-pe-section-title" }, `子 Agent 预设 (${subagentRows.length})`),
                  h("span", { className: "dsh-pe-section-sub" }, "提示词与工具可在「子 Agent 预设」页签修改"),
                ),
                subagentRows.map((row) => h(PresetModelRow, {
                  key: row.id,
                  preset: row,
                  providers,
                  catalogLoaded,
                  onSave: handleSavePresetModel,
                  disabled: modelBusy,
                })),
              )
            : null,

          officialRows.length > 0
            ? h("div", { style: { display: "flex", flexDirection: "column", gap: "10px" } },
                h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center" } },
                  h("span", { className: "dsh-pe-section-title" }, `官方内置预设 (${officialRows.length})`),
                  h("span", { className: "dsh-pe-section-sub" }, "官方定义只读，仅为其配置默认模型绑定"),
                ),
                officialRows.map((row) => h(PresetModelRow, {
                  key: row.id,
                  preset: row,
                  providers,
                  catalogLoaded,
                  onSave: handleSavePresetModel,
                  disabled: modelBusy,
                })),
              )
            : null,
        );
      };

      // ── Tab 3: 目录默认预设视图 ──
      const renderProjectsView = () => {
        if (!projectDraft) {
          return h("div", { className: "dsh-pe-card" },
            h("span", { style: { fontSize: "13px", color: "var(--dsh-pe-muted)" } }, "正在读取目录默认预设…"));
        }

        const info = projectInfo || {};
        const infoById = {};
        for (const row of Array.isArray(info.rules) ? info.rules : []) infoById[row.id] = row;

        const rosterRows = Array.isArray(presetRoster) && presetRoster.length > 0
          ? presetRoster
          : presetsList.map((p) => ({
              id: p.id,
              name: p.name || p.id,
              source: "custom",
              subagentOnly: p.subagentOnly === true,
              boundModel: p.model || null,
            }));
        const presetOptions = rosterRows
          .filter((row) => row.subagentOnly !== true)
          .map((row) => ({
            id: row.id,
            name: row.name || row.id,
            displayName: row.displayName || row.name || row.id,
            source: row.source || "custom",
            broken: row.broken || null,
            boundModel: row.boundModel || null,
          }));

        const projectsDirty =
          doc && doc.projectDefaults
            ? normalizeProjectSnapshot(projectDraft) !== normalizeProjectSnapshot(doc.projectDefaults)
            : false;

        const diagApplied = (projectRuntime && Array.isArray(projectRuntime.applied)) ? projectRuntime.applied : [];
        const diagSkipped = (projectRuntime && Array.isArray(projectRuntime.skipped)) ? projectRuntime.skipped : [];
        const hasDiagnostics = diagApplied.length > 0 || diagSkipped.length > 0;

        const renderRule = (rule, index) => {
          const runtimeInfo = infoById[rule.id] || rule;
          const missingPreset = runtimeInfo.presetExists === false;
          const notRegistered = runtimeInfo.presetExists === true && runtimeInfo.presetRegistered === false;
          const brokenPreset = Boolean(runtimeInfo.presetBroken);
          const missingPath = runtimeInfo.pathExists === false;
          const options = presetOptions.slice();
          if (!options.some((option) => option.id === rule.presetId)) {
            options.push({
              id: rule.presetId,
              name: rule.presetId + "（已不存在）",
              source: runtimeInfo.presetSource || "custom",
              broken: null,
            });
          }
          const selected = options.find((option) => option.id === rule.presetId);
          const bound = selected && selected.boundModel;

          return h("div", { key: rule.id || "rule-" + index, className: "dsh-pe-card", style: { padding: "14px 16px", gap: "10px" } },
            // 第一行：开关 + 路径输入 + 浏览文件夹 + 删除
            h("div", { style: { display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" } },
              h(CapsuleSwitch, {
                checked: rule.enabled !== false,
                title: "启用或停用这条目录规则",
                onChange: (val) => updateProjectRule(index, { enabled: val }),
              }),
              h("input", {
                className: "dsh-pe-input dsh-pe-mono",
                style: { flex: 1, minWidth: "240px", fontSize: "12.5px" },
                value: rule.path || "",
                placeholder: "项目文件夹绝对路径",
                onChange: (e) => updateProjectRule(index, { path: e.target.value }),
              }),
              h("button", {
                type: "button",
                className: "dsh-pe-btn dsh-pe-btn-sm",
                title: "浏览选择文件夹",
                onClick: () => handlePickProjectDirectory(index),
              }, h(Icon, { name: "folder", size: 13 }), "选择"),
              h("button", {
                type: "button",
                className: "dsh-pe-btn dsh-pe-btn-sm dsh-pe-btn-danger-text",
                title: "删除这条规则",
                onClick: () => handleRemoveProjectRule(index),
              }, h(Icon, { name: "trash", size: 13 })),
            ),

            // 第二行：预设下拉 + 包含子文件夹
            h("div", { style: { display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" } },
              h("div", { style: { flex: 1, minWidth: "220px", display: "flex", alignItems: "center", gap: "8px" } },
                h("span", { style: { fontSize: "12px", color: "var(--dsh-pe-muted)", whiteSpace: "nowrap" } }, "匹配预设"),
                h("select", {
                  className: "dsh-pe-select",
                  value: rule.presetId || "",
                  onChange: (e) => updateProjectRule(index, { presetId: e.target.value }),
                }, renderGroupedPresetOptions(options)),
              ),
              h(CapsuleSwitch, {
                checked: rule.subfolders !== false,
                label: "包含子文件夹",
                onChange: (val) => updateProjectRule(index, { subfolders: val }),
              }),
            ),

            // 第三行：联动默认模型摘要
            selected
              ? h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap", fontSize: "12px", color: "var(--dsh-pe-muted)" } },
                  bound
                    ? h("span", null, "联动默认模型：", h("code", { className: "dsh-pe-code-pill" }, formatModelLabel(bound)))
                    : h("span", { style: { color: "var(--dsh-pe-dim)" } }, "该预设未绑定默认模型（保持 DSH 当前默认或用户手选）"),
                  h("button", {
                    type: "button",
                    className: "dsh-pe-btn dsh-pe-btn-xs dsh-pe-btn-ghost",
                    style: { color: "var(--dsh-pe-info)" },
                    onClick: () => { setView("models"); loadModels(); },
                  }, "去配置默认模型 →"),
                )
              : null,

            (missingPreset || notRegistered || brokenPreset || missingPath)
              ? h("div", { className: "dsh-pe-banner dsh-pe-banner-warn", style: { padding: "7px 10px", fontSize: "12px" } },
                  h(Icon, { name: "alert", size: 14 }),
                  h("span", null,
                    missingPreset ? "所选预设已不存在，本规则不会生效。 " : "",
                    brokenPreset ? "所选预设挂载失败（broken），本规则不会生效。 " : "",
                    notRegistered ? "所选预设当前未注册成功，本规则不会生效。 " : "",
                    missingPath ? "该目录当前不存在；首次在此目录建会话时 DSH 会创建它。" : "",
                  ),
                )
              : null,
          );
        };

        return h("div", { style: { display: "flex", flexDirection: "column", gap: "16px" } },
          // 总开关卡片
          h("div", { className: "dsh-pe-card" },
            h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "14px", flexWrap: "wrap" } },
              h("div", { style: { flex: 1, minWidth: "250px" } },
                h("div", { className: "dsh-pe-section-title", style: { fontSize: "15px" } }, "按项目文件夹自动切换默认预设"),
                h("div", { className: "dsh-pe-section-sub", style: { marginTop: "4px" } },
                  "新建空白会话时根据工作目录匹配预设（仅在首轮开始前生效）；不修改 DSH 全局默认，用户在对话顶部手选的预设永远优先。"),
              ),
              h(CapsuleSwitch, {
                checked: projectDraft.enabled,
                label: projectDraft.enabled ? "已开启" : "已关闭",
                onChange: (val) => setProjectDraft((prev) => ({ ...(prev || { rules: [] }), enabled: val })),
              }),
            ),
            h("div", {
              style: {
                display: "flex",
                gap: "16px",
                flexWrap: "wrap",
                fontSize: "12px",
                color: "var(--dsh-pe-muted)",
                padding: "9px 12px",
                borderRadius: "var(--dsw-radius-md, 8px)",
                background: "var(--dsh-pe-platform)",
              },
            },
              h("span", null, "DSH 全局默认预设：",
                h("strong", { style: { color: "var(--dsh-pe-ink)" } },
                  (info.officialDefaultName ? `${info.officialDefaultName} (${info.officialDefaultPreset})` : info.officialDefaultPreset) || "未知")),
              h("span", null, "当前规则数：" + projectDraft.rules.length),
              h("span", null, "优先级：最深命中路径优先（Windows 不区分大小写）"),
            ),
          ),

          // 新增规则卡片
          h("div", { className: "dsh-pe-card" },
            h("div", { className: "dsh-pe-section-title" }, "新增目录规则"),
            h("div", { style: { display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" } },
              h("input", {
                className: "dsh-pe-input dsh-pe-mono",
                style: { flex: 1, minWidth: "260px", fontSize: "12.5px" },
                placeholder: "输入或选择项目文件夹绝对路径，例如 C:\\Projects\\my-app",
                value: newRule.path,
                onChange: (e) => setNewRule((prev) => ({ ...prev, path: e.target.value })),
              }),
              h("button", { type: "button", className: "dsh-pe-btn", onClick: () => handlePickProjectDirectory(null) },
                h(Icon, { name: "folder", size: 14 }), "选择文件夹"),
            ),
            h("div", { style: { display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center" } },
              h("select", {
                className: "dsh-pe-select",
                style: { flex: 1, minWidth: "220px" },
                value: newRule.presetId,
                onChange: (e) => setNewRule((prev) => ({ ...prev, presetId: e.target.value })),
              },
                h("option", { value: "" }, "选择目标预设…"),
                renderGroupedPresetOptions(presetOptions),
              ),
              h(CapsuleSwitch, {
                checked: newRule.subfolders !== false,
                label: "包含子文件夹",
                onChange: (val) => setNewRule((prev) => ({ ...prev, subfolders: val })),
              }),
              h("button", { type: "button", className: "dsh-pe-btn dsh-pe-btn-primary", onClick: handleAddProjectRule },
                h(Icon, { name: "plus", size: 14 }), "添加到草稿"),
            ),
          ),

          // 规则列表头 + 保存栏
          h("div", { style: { display: "flex", flexDirection: "column", gap: "10px" } },
            h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap" } },
              h("div", { style: { display: "flex", alignItems: "center", gap: "8px" } },
                h("span", { className: "dsh-pe-section-title" }, `规则列表 (${projectDraft.rules.length})`),
                projectsDirty
                  ? h("span", { className: "dsh-pe-pill dsh-pe-pill-warn" },
                      h("span", { className: "dsh-pe-dot is-warn" }), "有未保存更改")
                  : null,
              ),
              h("div", { style: { display: "flex", gap: "8px" } },
                h("button", { type: "button", className: "dsh-pe-btn dsh-pe-btn-sm", onClick: loadProjects },
                  h(Icon, { name: "refresh", size: 13 }), "重置/刷新"),
                h("button", {
                  type: "button",
                  className: "dsh-pe-btn dsh-pe-btn-sm dsh-pe-btn-primary",
                  disabled: projectBusy,
                  onClick: handleSaveProjects,
                }, h(Icon, { name: "check", size: 13 }), projectBusy ? "保存中…" : "保存设置"),
              ),
            ),

            projectDraft.rules.length === 0
              ? h("div", { className: "dsh-pe-card dsh-pe-empty", style: { padding: "28px 20px" } },
                  h("div", { style: { fontSize: "13px", color: "var(--dsh-pe-muted)" } },
                    "暂无目录规则。添加并保存后，对应目录下新建的会话将自动切换到指定预设。"))
              : projectDraft.rules.map(renderRule),
          ),

          // 诊断记录（可折叠）
          hasDiagnostics
            ? h("div", { className: "dsh-pe-card", style: { padding: "12px 16px" } },
                h("div", {
                  style: { display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" },
                  onClick: () => setShowDiagnostics((v) => !v),
                },
                  h("div", { style: { display: "flex", alignItems: "center", gap: "8px" } },
                    h("span", { className: "dsh-pe-section-title" }, "最近生效记录（诊断）"),
                    h("span", { className: "dsh-pe-pill" }, `命中 ${diagApplied.length} / 跳过 ${diagSkipped.length}`),
                  ),
                  h(Icon, { name: showDiagnostics ? "up" : "down", size: 15 }),
                ),
                showDiagnostics
                  ? h("div", { style: { display: "flex", flexDirection: "column", gap: "6px", fontSize: "12px" } },
                      diagApplied.slice(0, 8).map((row, i) =>
                        h("div", { key: "applied-" + i, className: "dsh-pe-mono", style: { color: "var(--dsh-pe-success)", wordBreak: "break-all" } },
                          `+ ${row.cwd} -> ${row.presetId} (${new Date(row.time).toLocaleString()})`)),
                      diagSkipped.slice(0, 8).map((row, i) =>
                        h("div", { key: "skipped-" + i, className: "dsh-pe-mono", style: { color: "var(--dsh-pe-muted)", wordBreak: "break-all" } },
                          `- ${row.cwd || "(no cwd)"}: ${row.reason}`)),
                    )
                  : null,
              )
            : null,
        );
      };

      // ── 弹窗 1：「预设说明」（DSH 0.4.0-alpha.1 已核对） ──
      const renderVariablesModal = () => {
        if (!showVariablesModal) return null;

        const infoBlock = (title, accentColor, children) =>
          h("div", {
            className: "dsh-pe-card",
            style: { padding: "13px 15px", gap: "8px", borderLeftWidth: "3px", borderLeftColor: accentColor },
          },
            h("div", { style: { fontSize: "13.5px", fontWeight: 650, color: "var(--dsh-pe-ink)" } }, title),
            children,
          );

        const runtimeContextTags = [
          "当前工作目录（working-directory-context）",
          "当前执行宿主（exec-host）",
          "当前时间与时区（time-context）",
          "沙箱与审批策略（sandbox / approval）",
          "子代理身份与调用深度",
          "插件 CLI / Harness 开发环境",
          "时间线状态（timeline）",
          "按需加载的 AGENTS.md 与技能列表",
        ];

        return h("div", {
          className: "dsh-pe-modal-overlay",
          onClick: () => setShowVariablesModal(false),
        },
          h("div", {
            className: "dsh-pe-modal",
            role: "dialog",
            "aria-modal": "true",
            "aria-label": "预设说明",
            onClick: (e) => e.stopPropagation(),
          },
            h("div", { className: "dsh-pe-modal-head" },
              h("div", null,
                h("h3", { style: { margin: 0, fontSize: "16px", fontWeight: 650 } }, "预设说明（模板变量、注入机制与压缩）"),
                h("p", { style: { margin: "3px 0 0", fontSize: "12px", color: "var(--dsh-pe-muted)" } },
                  "已按 DeepSeek Harness 0.4.0-alpha.1 源码核对。"),
              ),
              h("button", {
                type: "button",
                className: "dsh-pe-btn dsh-pe-btn-xs dsh-pe-btn-ghost",
                onClick: () => setShowVariablesModal(false),
              }, h(Icon, { name: "close", size: 15 })),
            ),

            h("div", { className: "dsh-pe-modal-body" },
              h("div", { className: "dsh-pe-banner dsh-pe-banner-warn" },
                h(Icon, { name: "alert", size: 16 }),
                h("div", null,
                  h("strong", null, "严格变量解析（保存前会自动校验）："),
                  "system 中的 {{...}} 会在每次请求组装系统提示词时严格求值。仅允许全小写命名；未注册变量（如 {{cwd}}）、空括号 {{}}、空格或嵌套花括号（如 {{foo {bar}}}）都会导致整套预设报错不可用。单独的 {{（全文后续无 }}）则按普通文本保留。",
                ),
              ),

              // 两个支持的变量
              infoBlock("system 可用的 {{}} 模板变量（DSH 核心仅注册以下 2 个）", "var(--dsh-pe-info)",
                h("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "8px" } },
                  h("div", { style: { padding: "10px 12px", borderRadius: "var(--dsw-radius-md, 8px)", background: "var(--dsh-pe-platform)", border: "1px solid var(--dsh-pe-border-soft)" } },
                    h("div", { style: { display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" } },
                      h("code", { className: "dsh-pe-mono", style: { fontWeight: 700, color: "var(--dsh-pe-info)", fontSize: "13px" } }, "{{model}}"),
                      h("span", { className: "dsh-pe-pill dsh-pe-pill-info" }, "当前模型 ID"),
                    ),
                    h("div", { style: { fontSize: "12px", color: "var(--dsh-pe-muted)", lineHeight: 1.5 } },
                      "替换为当前会话实际选中的模型 ID，例如 deepseek-flash。"),
                  ),
                  h("div", { style: { padding: "10px 12px", borderRadius: "var(--dsw-radius-md, 8px)", background: "var(--dsh-pe-platform)", border: "1px solid var(--dsh-pe-border-soft)" } },
                    h("div", { style: { display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" } },
                      h("code", { className: "dsh-pe-mono", style: { fontWeight: 700, color: "var(--dsh-pe-info)", fontSize: "13px" } }, "{{provider}}"),
                      h("span", { className: "dsh-pe-pill dsh-pe-pill-info" }, "上游 Provider"),
                    ),
                    h("div", { style: { fontSize: "12px", color: "var(--dsh-pe-muted)", lineHeight: 1.5 } },
                      "替换为当前模型的上游标识，例如 deepseek-account、cpa。"),
                  ),
                ),
              ),

              // 运行时自动注入上下文
              infoBlock("无需写 {{}}：DSH 自动注入的运行时上下文", "var(--dsh-pe-success)",
                h("div", { style: { display: "flex", flexWrap: "wrap", gap: "6px" } },
                  runtimeContextTags.map((tag) =>
                    h("span", { key: tag, className: "dsh-pe-pill", style: { fontWeight: 500 } }, tag)),
                ),
              ),

              // 消息角色与压缩关系
              infoBlock("三种条目的作用域、顺序与上下文压缩（Compaction）", "var(--dsh-pe-assistant)",
                h("div", { style: { display: "flex", flexDirection: "column", gap: "6px", fontSize: "12.5px", color: "var(--dsh-pe-muted)", lineHeight: 1.6 } },
                  h("div", null, h("strong", { style: { color: "var(--dsh-pe-ink)" } }, "1. system（系统提示词）："),
                    "进入 DSH Persona 系统域。DSH 压缩器在计算可压缩范围时永久跳过第 0 条系统消息，因此 ",
                    h("strong", { style: { color: "var(--dsh-pe-ink)" } }, "system 永远不会被压缩"),
                    "，且计入 tokenMeter；若留空则沿用 DSH 默认人格。"),
                  h("div", null, h("strong", { style: { color: "var(--dsh-pe-ink)" } }, "2. user / assistant（请求级上下文预填充）："),
                    "仅在主模型调用时实时插入在所有前导 system 消息之后、会话历史/摘要之前。",
                    h("strong", { style: { color: "var(--dsh-pe-ink)" } }, "不写入会话日志，也不会被上下文压缩掉"),
                    "；后台压缩摘要请求（purpose=compaction）会自动跳过注入，压缩完成后下一轮主对话依旧会自动在场。"),
                  h("div", null, h("strong", { style: { color: "var(--dsh-pe-ink)" } }, "3. 长度建议："),
                    "因为 user / assistant 预填充不经过会话日志，DSH 的 tokenMeter 不会把它们计入自动压缩阈值；建议将较长的规范放进 system，将 user / assistant 预填充保持精简。"),
                ),
              ),

              h("div", {
                style: {
                  padding: "11px 13px",
                  borderRadius: "var(--dsw-radius-md, 8px)",
                  background: "var(--dsh-pe-platform)",
                  border: "1px dashed var(--dsh-pe-border)",
                  fontSize: "12px",
                  color: "var(--dsh-pe-muted)",
                  lineHeight: 1.6,
                },
              },
                "示例（写在 system 条目中）：",
                h("div", { className: "dsh-pe-mono", style: { color: "var(--dsh-pe-ink)", marginTop: "5px", whiteSpace: "pre-wrap" } },
                  "当前模型为 {{model}}（Provider: {{provider}}）。请直接给出结论与可执行方案，避免空泛总结。"),
              ),
            ),

            h("div", { className: "dsh-pe-modal-foot", style: { justifyContent: "flex-end" } },
              h("button", { type: "button", className: "dsh-pe-btn dsh-pe-btn-primary", onClick: () => setShowVariablesModal(false) },
                "我知道了"),
            ),
          ),
        );
      };

      // ── 弹窗 2：「AI 工具配备」 ──
      const renderToolsModal = () => {
        if (!showToolsModal || !draft) return null;
        const currentEnabled = new Set(draft.enabledTools || []);
        const q = toolQuery.trim().toLowerCase();
        const filteredTools = q
          ? allTools.filter((t) =>
              (t.name || "").toLowerCase().includes(q) ||
              (t.id || "").toLowerCase().includes(q) ||
              (t.description || "").toLowerCase().includes(q) ||
              (t.category || "").toLowerCase().includes(q))
          : allTools;

        const categories = {};
        for (const t of filteredTools) {
          const cat = t.category || "常用工具";
          if (!categories[cat]) categories[cat] = [];
          categories[cat].push(t);
        }

        const selectRecommended = () => {
          updateDraftField("enabledTools", allTools.filter((t) => t.defaultEnabled).map((t) => t.id));
        };
        const clearOptional = () => {
          updateDraftField("enabledTools", []);
        };

        return h("div", {
          className: "dsh-pe-modal-overlay",
          onClick: () => setShowToolsModal(false),
        },
          h("div", {
            className: "dsh-pe-modal",
            role: "dialog",
            "aria-modal": "true",
            "aria-label": "AI 工具配备",
            onClick: (e) => e.stopPropagation(),
          },
            h("div", { className: "dsh-pe-modal-head" },
              h("div", null,
                h("h3", { style: { margin: 0, fontSize: "16px", fontWeight: 650 } }, "AI 工具配备"),
                h("p", { style: { margin: "3px 0 0", fontSize: "12px", color: "var(--dsh-pe-muted)" } },
                  "勾选该预设挂载的官方工具插件；其它第三方插件提供的工具已自动过滤官方内置项并在底部展示。"),
              ),
              h("button", {
                type: "button",
                className: "dsh-pe-btn dsh-pe-btn-xs dsh-pe-btn-ghost",
                onClick: () => setShowToolsModal(false),
              }, h(Icon, { name: "close", size: 15 })),
            ),

            // 搜索与快捷操作条
            h("div", {
              style: {
                padding: "10px 20px",
                borderBottom: "1px solid var(--dsh-pe-border-soft)",
                display: "flex",
                gap: "8px",
                alignItems: "center",
                flexWrap: "wrap",
                background: "var(--dsh-pe-platform)",
              },
            },
              h("div", { style: { position: "relative", flex: 1, minWidth: "180px" } },
                h("span", {
                  style: {
                    position: "absolute",
                    left: "10px",
                    top: "50%",
                    transform: "translateY(-50%)",
                    color: "var(--dsh-pe-dim)",
                    pointerEvents: "none",
                    display: "inline-flex",
                  },
                }, h(Icon, { name: "search", size: 13 })),
                h("input", {
                  className: "dsh-pe-input",
                  style: { paddingLeft: "30px", paddingTop: "6px", paddingBottom: "6px", fontSize: "12.5px" },
                  placeholder: "搜索工具名称、ID 或分类…",
                  value: toolQuery,
                  onChange: (e) => setToolQuery(e.target.value),
                }),
              ),
              h("button", { type: "button", className: "dsh-pe-btn dsh-pe-btn-xs", onClick: selectRecommended }, "恢复推荐"),
              h("button", { type: "button", className: "dsh-pe-btn dsh-pe-btn-xs dsh-pe-btn-ghost", onClick: clearOptional }, "全部取消"),
            ),

            h("div", { className: "dsh-pe-modal-body" },
              Object.keys(categories).length === 0
                ? h("div", { style: { fontSize: "13px", color: "var(--dsh-pe-muted)", textAlign: "center", padding: "24px 0" } },
                    `没有匹配「${toolQuery}」的工具`)
                : Object.entries(categories).map(([catName, tools]) =>
                    h("div", { key: catName, style: { display: "flex", flexDirection: "column", gap: "8px" } },
                      h("div", { style: { fontSize: "12px", fontWeight: 650, color: "var(--dsh-pe-info)", letterSpacing: "0.02em" } }, catName),
                      h("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(270px, 1fr))", gap: "8px" } },
                        tools.map((tool) => {
                          const isChecked = currentEnabled.has(tool.id);
                          return h("label", {
                            key: tool.id,
                            className: "dsh-pe-tool-item" + (isChecked ? " is-checked" : ""),
                          },
                            h("input", {
                              type: "checkbox",
                              checked: isChecked,
                              onChange: () => toggleTool(tool.id),
                              style: { marginTop: "3px", accentColor: "var(--dsh-pe-info)", cursor: "pointer" },
                            }),
                            h("div", { style: { flex: 1, minWidth: 0 } },
                              h("div", { style: { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" } },
                                h("span", { style: { fontSize: "13px", fontWeight: 600, color: "var(--dsh-pe-ink)" } }, tool.name),
                                tool.isOfficial ? h("span", { className: "dsh-pe-pill" }, "官方") : null,
                              ),
                              h("div", { style: { fontSize: "11.5px", color: "var(--dsh-pe-muted)", marginTop: "3px", lineHeight: 1.45 } },
                                tool.description),
                            ),
                          );
                        }),
                      ),
                    ),
                  ),

              // 其它第三方插件运行时工具（只读）
              h("div", {
                style: {
                  padding: "11px 13px",
                  borderRadius: "var(--dsw-radius-md, 8px)",
                  border: "1px dashed var(--dsh-pe-border)",
                  background: "var(--dsh-pe-platform)",
                  fontSize: "12px",
                  color: "var(--dsh-pe-muted)",
                  lineHeight: 1.6,
                },
              },
                h("div", { style: { fontWeight: 650, color: "var(--dsh-pe-ink)", marginBottom: "4px" } },
                  `其它插件提供的工具（运行中，只读）${filteredDshCount > 0 ? ` · 已过滤 ${filteredDshCount} 个 DSH 自带工具` : ""}`),
                h("div", null, "由其它已启用插件动态注册，在对话中天然可用，无需在此重复勾选。"),
                runtimeTools.length === 0
                  ? h("div", { style: { marginTop: "6px", color: "var(--dsh-pe-dim)" } }, "暂未检测到第三方插件注册的运行中工具。")
                  : h("div", { style: { display: "flex", flexDirection: "column", gap: "6px", marginTop: "8px" } },
                      runtimeTools.map((tool) =>
                        h("div", {
                          key: tool.name,
                          style: {
                            padding: "6px 9px",
                            borderRadius: "var(--dsw-radius-sm, 6px)",
                            background: "var(--dsh-pe-card-bg)",
                            border: "1px solid var(--dsh-pe-border-soft)",
                          },
                        },
                          h("code", { className: "dsh-pe-mono", style: { fontSize: "11.5px", color: "var(--dsh-pe-info)", fontWeight: 650 } }, tool.name),
                          tool.description ? h("div", { style: { fontSize: "11px", marginTop: "2px", color: "var(--dsh-pe-muted)" } }, tool.description) : null,
                        ),
                      ),
                    ),
              ),
            ),

            h("div", { className: "dsh-pe-modal-foot" },
              h("span", { style: { fontSize: "12.5px", color: "var(--dsh-pe-muted)" } }, `已选 ${currentEnabled.size} 项工具`),
              h("button", { type: "button", className: "dsh-pe-btn dsh-pe-btn-primary", onClick: () => setShowToolsModal(false) },
                "完成配置"),
            ),
          ),
        );
      };

      // ── 弹窗 3：「最终上下文预览」（仅自定义预设与子 Agent 预设） ──
      const renderPreviewModal = () => {
        if (!previewOpen) return null;
        const CATEGORY_LABELS = {
          identity: "身份句",
          persona: "预设人格",
          behavior: "行为指导",
          team: "团队协作",
          tool: "工具指导",
          host: "宿主附加",
        };
        const data = previewData;
        const presetMeta = (data && data.preset) || {};
        const stats = (data && data.stats) || {};
        const resolved = (data && data.resolvedModel) || null;
        const sourceLabel =
          resolved && resolved.source === "preset"
            ? "预设绑定模型"
            : resolved && resolved.source === "global-default"
            ? "全局默认模型"
            : "占位符";

        const fullCopyText = data
          ? (data.assembledMessages || [])
              .map((m) => `[${String(m.role || "").toUpperCase()} — ${m.label}]\n${m.text}`)
              .join("\n\n---\n\n")
          : "";

        const refreshPreview = () => {
          if (previewTarget === "draft" && draft) {
            runContextPreview(draft, { fromDraft: true, keepTab: true });
          } else if (previewTarget && previewTarget !== "draft") {
            runContextPreview(previewTarget, { keepTab: true });
          }
        };

        return h("div", {
          className: "dsh-pe-modal-overlay",
          onClick: () => setPreviewOpen(false),
        },
          h("div", {
            className: "dsh-pe-modal dsh-pe-modal-wide",
            role: "dialog",
            "aria-modal": "true",
            "aria-label": "最终上下文预览",
            onClick: (e) => e.stopPropagation(),
          },
            h("div", { className: "dsh-pe-modal-head" },
              h("div", { style: { minWidth: 0, flex: 1 } },
                h("div", { style: { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" } },
                  h("h3", { style: { margin: 0, fontSize: "16px", fontWeight: 650 } }, "最终上下文预览"),
                  presetMeta.name
                    ? h("span", { style: { fontSize: "13px", color: "var(--dsh-pe-muted)" } }, presetMeta.name)
                    : null,
                  presetMeta.subagentOnly
                    ? h("span", { className: "dsh-pe-pill dsh-pe-pill-assistant" }, "子 Agent 预设")
                    : h("span", { className: "dsh-pe-pill dsh-pe-pill-info" }, "自定义预设"),
                  data
                    ? (data.harnessIdentityActive
                        ? h("span", { className: "dsh-pe-pill dsh-pe-pill-warn" }, "保留 Harness 身份句")
                        : h("span", { className: "dsh-pe-pill dsh-pe-pill-success" }, "已移除 Harness 身份句"))
                    : null,
                  data
                    ? h("span", { className: "dsh-pe-pill" },
                        data.mode === "live"
                          ? (data.usedCachedScope ? "实时 DSH 组装（已缓存）" : "实时 DSH 组装")
                          : "静态降级预览")
                    : null,
                ),
                resolved
                  ? h("p", { style: { margin: "4px 0 0", fontSize: "12px", color: "var(--dsh-pe-muted)" } },
                      `模板变量插值依据（${sourceLabel}）：`,
                      h("code", { className: "dsh-pe-code-pill" }, `{{provider}}=${resolved.provider}`),
                      " ",
                      h("code", { className: "dsh-pe-code-pill" }, `{{model}}=${resolved.model}`))
                  : null,
              ),
              h("div", { style: { display: "flex", gap: "6px", alignItems: "center", flexShrink: 0 } },
                h("button", {
                  type: "button",
                  className: "dsh-pe-btn dsh-pe-btn-xs",
                  disabled: previewLoading,
                  onClick: refreshPreview,
                }, h(Icon, { name: "refresh", size: 12 }), previewLoading ? "组装中…" : "刷新"),
                data && fullCopyText
                  ? h("button", {
                      type: "button",
                      className: "dsh-pe-btn dsh-pe-btn-xs",
                      onClick: () => copyTextWithFeedback("all", fullCopyText),
                    }, h(Icon, { name: copiedKey === "all" ? "check" : "copy", size: 12 }),
                      copiedKey === "all" ? "已复制" : "复制完整上下文")
                  : null,
                h("button", {
                  type: "button",
                  className: "dsh-pe-btn dsh-pe-btn-xs dsh-pe-btn-ghost",
                  onClick: () => setPreviewOpen(false),
                }, h(Icon, { name: "close", size: 15 })),
              ),
            ),

            h("div", { className: "dsh-pe-modal-body" },
              previewLoading
                ? h("div", { className: "dsh-pe-banner dsh-pe-banner-info" },
                    h(Icon, { name: "refresh", size: 15 }),
                    h("span", null, "正在按当前勾选的工具与提示词临时组装 DSH 系统提示词…"))
                : null,

              previewError
                ? h("div", { className: "dsh-pe-banner dsh-pe-banner-error" },
                    h(Icon, { name: "alert", size: 15 }),
                    h("span", null, previewError))
                : null,

              data && Array.isArray(data.warnings) && data.warnings.length > 0
                ? h("div", { className: "dsh-pe-banner dsh-pe-banner-warn" },
                    h(Icon, { name: "alert", size: 15 }),
                    h("div", { style: { display: "flex", flexDirection: "column", gap: "3px" } },
                      data.warnings.map((w, i) => h("span", { key: i }, w))))
                : null,

              data
                ? h("div", { className: "dsh-pe-preview-stats" },
                    h("div", { className: "dsh-pe-preview-stat" },
                      h("span", { className: "dsh-pe-preview-stat-label" }, "系统提示词"),
                      h("span", { className: "dsh-pe-preview-stat-value" },
                        `${stats.systemChars || 0} 字符 · ${stats.activeSectionCount || 0} 段`)),
                    h("div", { className: "dsh-pe-preview-stat" },
                      h("span", { className: "dsh-pe-preview-stat-label" }, "上下文预填充"),
                      h("span", { className: "dsh-pe-preview-stat-value" },
                        `${stats.prefillCount || 0} 条 · ${stats.prefillChars || 0} 字符`)),
                    h("div", { className: "dsh-pe-preview-stat" },
                      h("span", { className: "dsh-pe-preview-stat-label" }, "已挂载工具"),
                      h("span", { className: "dsh-pe-preview-stat-value" }, `${stats.toolCount || 0} 个`)),
                    h("div", { className: "dsh-pe-preview-stat" },
                      h("span", { className: "dsh-pe-preview-stat-label" }, "harness:identity"),
                      h("span", {
                        className: "dsh-pe-preview-stat-value",
                        style: { color: data.harnessIdentityActive ? "var(--dsh-pe-warn-label)" : "var(--dsh-pe-success)" },
                      }, data.harnessIdentityActive ? "生效中" : "已移除")),
                  )
                : null,

              data
                ? h("div", { className: "dsh-pe-tabs", role: "tablist", "aria-label": "预览视图切换" },
                    h("button", {
                      type: "button",
                      role: "tab",
                      "aria-selected": previewTab === "assembled",
                      className: "dsh-pe-tab" + (previewTab === "assembled" ? " is-active" : ""),
                      onClick: () => setPreviewTab("assembled"),
                    }, "最终拼接上下文"),
                    h("button", {
                      type: "button",
                      role: "tab",
                      "aria-selected": previewTab === "sections",
                      className: "dsh-pe-tab" + (previewTab === "sections" ? " is-active" : ""),
                      onClick: () => setPreviewTab("sections"),
                    },
                      "系统提示词分段明细",
                      h("span", { className: "dsh-pe-tab-count" }, `${stats.activeSectionCount || 0}/${stats.sectionCount || 0}`)),
                    h("button", {
                      type: "button",
                      role: "tab",
                      "aria-selected": previewTab === "tools",
                      className: "dsh-pe-tab" + (previewTab === "tools" ? " is-active" : ""),
                      onClick: () => setPreviewTab("tools"),
                    },
                      "已挂载工具清单",
                      h("span", { className: "dsh-pe-tab-count" }, String(stats.toolCount || 0))),
                  )
                : null,

              data && previewTab === "assembled"
                ? h("div", { style: { display: "flex", flexDirection: "column", gap: "12px" } },
                    (data.assembledMessages || []).length === 0
                      ? h("div", { className: "dsh-pe-banner" },
                          h("span", null, "当前预设没有任何非空的系统提示词或上下文预填充内容。"))
                      : (data.assembledMessages || []).map((msg, idx) => {
                          const roleCls = msg.role === "user" ? "is-user" : msg.role === "assistant" ? "is-assistant" : "is-system";
                          const pillCls = msg.role === "user" ? "dsh-pe-pill-success" : msg.role === "assistant" ? "dsh-pe-pill-assistant" : "dsh-pe-pill-info";
                          const copyId = `msg-${idx}`;
                          return h("div", { key: copyId, className: "dsh-pe-preview-msg " + roleCls },
                            h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" } },
                              h("div", { style: { display: "flex", alignItems: "center", gap: "7px", flexWrap: "wrap" } },
                                h("span", { className: "dsh-pe-pill " + pillCls }, String(msg.role || "").toUpperCase()),
                                h("span", { style: { fontSize: "12.5px", fontWeight: 600, color: "var(--dsh-pe-ink)" } }, msg.label),
                              ),
                              h("div", { style: { display: "flex", alignItems: "center", gap: "8px" } },
                                h("span", { className: "dsh-pe-mono", style: { fontSize: "11px", color: "var(--dsh-pe-dim)" } }, `${msg.charCount} 字符`),
                                h("button", {
                                  type: "button",
                                  className: "dsh-pe-btn dsh-pe-btn-xs",
                                  onClick: () => copyTextWithFeedback(copyId, msg.text),
                                }, h(Icon, { name: copiedKey === copyId ? "check" : "copy", size: 11 }),
                                  copiedKey === copyId ? "已复制" : "复制"),
                              ),
                            ),
                            h("pre", { className: "dsh-pe-preview-pre" }, msg.text),
                          );
                        }),

                    (data.prefillMessages || []).length === 0
                      ? h("div", { style: { fontSize: "12px", color: "var(--dsh-pe-dim)", padding: "2px 4px" } },
                          "当前预设未配置启用的 user / assistant 上下文预填充。")
                      : null,

                    (data.contexts || []).length > 0
                      ? h("div", { className: "dsh-pe-card", style: { padding: "12px 14px", gap: "8px" } },
                          h("div", { className: "dsh-pe-section-title", style: { fontSize: "13px" } }, "静态运行时上下文块"),
                          data.contexts.map((c) =>
                            h("div", { key: c.name, style: { display: "flex", flexDirection: "column", gap: "4px" } },
                              h("span", { className: "dsh-pe-code-pill", style: { alignSelf: "flex-start" } }, c.name),
                              h("pre", { className: "dsh-pe-preview-pre", style: { maxHeight: "160px" } }, c.text),
                            )),
                        )
                      : null,

                    (data.runtimeDynamicNotes || []).length > 0
                      ? h("div", { className: "dsh-pe-card", style: { padding: "12px 14px", gap: "8px" } },
                          h("div", { className: "dsh-pe-section-title", style: { fontSize: "13px" } },
                            "运行时动态补充（会话启动后按工作目录与状态追加）"),
                          h("div", { style: { display: "flex", flexDirection: "column", gap: "6px", fontSize: "12px", color: "var(--dsh-pe-muted)", lineHeight: 1.55 } },
                            data.runtimeDynamicNotes.map((note) =>
                              h("div", { key: note.name },
                                h("code", { className: "dsh-pe-code-pill", style: { marginRight: "6px" } }, note.name),
                                h("strong", { style: { color: "var(--dsh-pe-ink)", marginRight: "4px" } }, note.label + "："),
                                note.detail))),
                        )
                      : null,
                  )
                : null,

              data && previewTab === "sections"
                ? h("div", { style: { display: "flex", flexDirection: "column", gap: "10px" } },
                    (data.sections || []).map((sec) => {
                      const isFilterable = FILTERABLE_SECTION_NAMES.has(sec.name);
                      const catLabel = CATEGORY_LABELS[sec.category] || sec.category || "其他";
                      return h("div", {
                        key: sec.name,
                        className: "dsh-pe-card",
                        style: {
                          padding: "12px 14px",
                          gap: "8px",
                          opacity: sec.active ? 1 : 0.72,
                        },
                      },
                        h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" } },
                          h("div", { style: { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" } },
                            h("code", { className: "dsh-pe-code-pill", style: { color: "var(--dsh-pe-ink)", fontWeight: 600 } }, sec.name),
                            h("span", { className: "dsh-pe-pill" }, `order ${sec.order}`),
                            h("span", { className: "dsh-pe-pill dsh-pe-pill-info" }, catLabel),
                            sec.active
                              ? h("span", { className: "dsh-pe-pill dsh-pe-pill-success" }, "生效")
                              : h("span", { className: "dsh-pe-pill " + (isFilterable ? "dsh-pe-pill-success" : "") },
                                  isFilterable ? "已移除（空段）" : "空段"),
                          ),
                          h("span", { className: "dsh-pe-mono", style: { fontSize: "11px", color: "var(--dsh-pe-dim)" } }, `${sec.charCount} 字符`),
                        ),
                        sec.active
                          ? h("pre", { className: "dsh-pe-preview-pre", style: { maxHeight: "220px" } }, sec.text)
                          : h("div", { style: { fontSize: "12px", color: "var(--dsh-pe-dim)" } },
                              isFilterable
                                ? "已由 dsh-preset-editor/identity-plugin 在当前预设隔离域覆盖为空文本，不会发送给模型。"
                                : "此段当前求值为空，渲染时自动忽略。"),
                      );
                    }),
                  )
                : null,

              data && previewTab === "tools"
                ? h("div", { style: { display: "flex", flexDirection: "column", gap: "8px" } },
                    (data.tools || []).length === 0
                      ? h("div", { className: "dsh-pe-banner" },
                          h("span", null, "当前预览未检测到已挂载工具（或处于静态降级预览模式）。"))
                      : (data.tools || []).map((t) =>
                          h("div", {
                            key: t.name,
                            className: "dsh-pe-card",
                            style: { padding: "10px 12px", gap: "4px" },
                          },
                            h("code", { className: "dsh-pe-mono", style: { fontSize: "12.5px", fontWeight: 650, color: "var(--dsh-pe-info)" } }, t.name),
                            t.description
                              ? h("div", { style: { fontSize: "12px", color: "var(--dsh-pe-muted)", lineHeight: 1.5 } }, t.description)
                              : null,
                          )),
                  )
                : null,
            ),

            h("div", { className: "dsh-pe-modal-foot" },
              h("span", { style: { fontSize: "12px", color: "var(--dsh-pe-dim)" } },
                "仅对自定义预设与子 Agent 预设生效，官方内置预设不受影响。"),
              h("button", { type: "button", className: "dsh-pe-btn dsh-pe-btn-primary", onClick: () => setPreviewOpen(false) },
                "关闭"),
            ),
          ),
        );
      };

      // ── 聚焦编辑 / 新建视图 ──
      const renderEditOrCreateView = () => {
        if (!draft) return null;
        const isCreate = view === "create";
        const idNormalized = draft.id.trim().toLowerCase();
        const idInvalid = isCreate && draft.id.trim().length > 0 && !/^[a-z0-9][a-z0-9-]*$/.test(idNormalized);

        const providers = (modelCatalog && modelCatalog.providers) || [];
        const bound = draft.model && typeof draft.model === "object" ? draft.model : null;
        const boundProviderId = bound && bound.provider ? bound.provider : "";
        const providerEntry = providers.find((p) => p.id === boundProviderId);
        const modelOptions = providerEntry ? providerEntry.models || [] : [];
        const modelEntry = modelOptions.find((m) => m.id === (bound && bound.model));
        const effortOptions = (modelEntry && modelEntry.reasoning && modelEntry.reasoning.efforts) || [];
        const defaultSelection = (modelCatalog && modelCatalog.default) || null;
        const setDraftModel = (next) => updateDraftField("model", next);

        return h("div", { style: { display: "flex", flexDirection: "column", gap: "16px" } },
          // 顶部面包屑与动作栏
          h("div", {
            style: {
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "12px",
              flexWrap: "wrap",
              paddingBottom: "12px",
              borderBottom: "1px solid var(--dsh-pe-border-soft)",
            },
          },
            h("div", { style: { display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" } },
              h("button", { type: "button", className: "dsh-pe-btn dsh-pe-btn-sm", onClick: handleCancel },
                h(Icon, { name: "back", size: 13 }), returnTab === "subagents" ? "返回子 Agent 预设" : "返回预设库"),
              h("h2", { style: { margin: 0, fontSize: "18px", fontWeight: 700, color: "var(--dsh-pe-ink)" } },
                isCreate ? (draft.subagentOnly ? "新建子 Agent 预设" : "新建预设") : (draft.name || draft.id)),
              draft.subagentOnly === true
                ? h("span", { className: "dsh-pe-pill dsh-pe-pill-assistant" }, "子 Agent 预设")
                : null,
              !isCreate ? h("span", { className: "dsh-pe-code-pill" }, draft.id) : null,
            ),

            h("div", { style: { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" } },
              h("button", {
                type: "button",
                className: "dsh-pe-btn dsh-pe-btn-sm",
                onClick: () => runContextPreview(draft, { fromDraft: true }),
              }, h(Icon, { name: "eye", size: 13 }), "预览最终上下文"),
              h("button", {
                type: "button",
                className: "dsh-pe-btn dsh-pe-btn-sm",
                onClick: () => { setToolQuery(""); setShowToolsModal(true); },
              }, h(Icon, { name: "wrench", size: 13 }), `AI 工具 (${(draft.enabledTools || []).length})`),
              h("button", {
                type: "button",
                className: "dsh-pe-btn dsh-pe-btn-sm",
                onClick: () => setShowVariablesModal(true),
              }, h(Icon, { name: "info", size: 13 }), "说明"),
              !isCreate
                ? h("button", {
                    type: "button",
                    className: "dsh-pe-btn dsh-pe-btn-sm",
                    onClick: () => handleExportSingle(draft.id, draft.name),
                  }, h(Icon, { name: "download", size: 13 }), "导出")
                : null,
              !isCreate
                ? (deleteConfirmId === draft.id
                    ? h("div", { style: { display: "inline-flex", gap: "4px" } },
                        h("button", {
                          type: "button",
                          className: "dsh-pe-btn dsh-pe-btn-sm dsh-pe-btn-danger",
                          onClick: () => handleDelete(draft.id),
                        }, "确认删除"),
                        h("button", {
                          type: "button",
                          className: "dsh-pe-btn dsh-pe-btn-sm",
                          onClick: () => { setDeleteConfirmId(null); setDeleteImpact(null); },
                        }, "取消"),
                      )
                    : h("button", {
                        type: "button",
                        className: "dsh-pe-btn dsh-pe-btn-sm dsh-pe-btn-danger-text",
                        onClick: () => { setDeleteConfirmId(draft.id); loadDeleteImpact(draft.id); },
                      }, h(Icon, { name: "trash", size: 13 }), "删除"))
                : null,
              h("button", {
                type: "button",
                className: "dsh-pe-btn dsh-pe-btn-sm dsh-pe-btn-primary",
                disabled: busy,
                onClick: handleSave,
              }, h(Icon, { name: "check", size: 13 }), busy ? "保存中…" : "保存预设"),
            ),
          ),

          // 新建 ID 撞车冲突提示
          saveConflict && saveConflict.id === idNormalized
            ? h("div", { className: "dsh-pe-banner dsh-pe-banner-warn" },
                h(Icon, { name: "alert", size: 16 }),
                h("div", { style: { flex: 1, minWidth: 0 } },
                  h("strong", null, `预设 ID「${saveConflict.id}」已存在`),
                  saveConflict.name && saveConflict.name !== saveConflict.id ? `（${saveConflict.name}）` : "",
                  "。覆盖会永久替换原有提示词与工具配置，请明确选择：",
                  h("div", { style: { display: "flex", gap: "8px", marginTop: "8px", flexWrap: "wrap" } },
                    h("button", { type: "button", className: "dsh-pe-btn dsh-pe-btn-xs dsh-pe-btn-primary", disabled: busy, onClick: () => submitPreset("rename") },
                      "另存为新 ID"),
                    h("button", { type: "button", className: "dsh-pe-btn dsh-pe-btn-xs dsh-pe-btn-danger", disabled: busy, onClick: () => submitPreset("overwrite") },
                      "确认覆盖旧预设"),
                    h("button", { type: "button", className: "dsh-pe-btn dsh-pe-btn-xs", disabled: busy, onClick: () => setSaveConflict(null) },
                      "返回改 ID"),
                  ),
                ),
              )
            : null,

          // 删除级联影响提示
          !isCreate && deleteConfirmId === draft.id && deleteImpact && deleteImpact.id === draft.id
            ? h("div", { className: "dsh-pe-banner dsh-pe-banner-warn" },
                h(Icon, { name: "alert", size: 16 }),
                h("div", null,
                  deleteImpact.rules && deleteImpact.rules.length > 0
                    ? [
                        h("strong", { key: "r-t" }, `删除后会同时清理 ${deleteImpact.rules.length} 条目录规则：`),
                        deleteImpact.rules.map((rule) => rule.path).join("、"),
                      ]
                    : null,
                  deleteImpact.affectedTeamMembers && deleteImpact.affectedTeamMembers.length > 0
                    ? [
                        h("div", { key: "t-t", style: { marginTop: deleteImpact.rules?.length ? "4px" : 0 } },
                          h("strong", null, `会从以下预设的固定团队中移除引用：`),
                          deleteImpact.affectedTeamMembers.map((item) => `${item.presetName} (${item.members.join(", ")})`).join("；")),
                      ]
                    : null,
                  deleteImpact.modelBinding ? "（并清除默认模型绑定）" : ""),
              )
            : null,

          // 区块 1：基础信息与预设用途
          h("div", { className: "dsh-pe-card" },
            h("div", { className: "dsh-pe-section-title" }, "基础信息"),
            h("div", null,
              h("label", { className: "dsh-pe-label" }, "预设用途（聊天可见性与调度范围）"),
              h("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "10px" } },
                [
                  {
                    subagentOnly: false,
                    title: "主对话预设",
                    badge: "默认",
                    desc: "显示在 DSH 聊天预设选择器与「预设库」中，可用于新建会话或目录默认规则。",
                  },
                  {
                    subagentOnly: true,
                    title: "子 Agent 预设",
                    badge: "聊天隐藏 · 团队可用",
                    desc: "对聊天预设选择器与目录默认隐藏，仅在「子 Agent 预设」页与固定团队中选用，保留完整提示词/工具/模型。",
                  },
                ].map((opt) => {
                  const active = (draft.subagentOnly === true) === opt.subagentOnly;
                  return h("button", {
                    key: String(opt.subagentOnly),
                    type: "button",
                    style: {
                      textAlign: "left",
                      padding: "10px 12px",
                      borderRadius: "var(--dsw-radius-md, 8px)",
                      border: "1.5px solid " + (active
                        ? (opt.subagentOnly ? "var(--dsh-pe-assistant)" : "var(--dsh-pe-info)")
                        : "var(--dsh-pe-border-soft)"),
                      background: active
                        ? (opt.subagentOnly
                          ? "color-mix(in srgb, var(--dsh-pe-assistant) 10%, var(--dsh-pe-surface))"
                          : "color-mix(in srgb, var(--dsh-pe-info) 9%, var(--dsh-pe-surface))")
                        : "var(--dsh-pe-platform)",
                      cursor: "pointer",
                      display: "flex",
                      flexDirection: "column",
                      gap: "4px",
                      color: "var(--dsh-pe-ink)",
                    },
                    onClick: () => updateDraftField("subagentOnly", opt.subagentOnly),
                  },
                    h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "6px", flexWrap: "wrap" } },
                      h("span", { style: { fontSize: "13px", fontWeight: 650 } }, opt.title),
                      h("span", {
                        className: "dsh-pe-pill " + (opt.subagentOnly ? "dsh-pe-pill-assistant" : "dsh-pe-pill-info"),
                      }, opt.badge),
                    ),
                    h("span", { style: { fontSize: "11.5px", color: "var(--dsh-pe-muted)", lineHeight: 1.45 } }, opt.desc),
                  );
                }),
              ),
            ),
            (() => {
              if (draft.subagentOnly !== true || !idNormalized) return null;
              const boundRules = (doc && doc.projectDefaults && Array.isArray(doc.projectDefaults.rules)
                ? doc.projectDefaults.rules
                : []).filter((r) => r && r.presetId === idNormalized);
              if (boundRules.length === 0) return null;
              return h("div", { className: "dsh-pe-banner dsh-pe-banner-warn", style: { padding: "8px 10px", fontSize: "12px" } },
                h(Icon, { name: "alert", size: 15 }),
                h("span", null,
                  `当前预设已被「目录默认」规则引用（${boundRules.map((r) => r.path).join("、")}），保存为「子 Agent 预设」前请先移除相关目录规则。`));
            })(),
            h("div", { style: { display: "grid", gridTemplateColumns: "1fr 1.5fr", gap: "12px" } },
              h("div", null,
                h("label", { className: "dsh-pe-label" }, "预设 ID（唯一英文标识）"),
                h("input", {
                  className: "dsh-pe-input dsh-pe-mono",
                  value: draft.id,
                  disabled: !isCreate,
                  placeholder: "例如 code-master、translator",
                  onChange: (e) => updateDraftField("id", e.target.value),
                }),
                idInvalid
                  ? h("div", { style: { fontSize: "11.5px", color: "var(--dsh-pe-danger)", marginTop: "4px" } },
                      "只能使用小写字母、数字与连字符（-），且须以字母或数字开头。")
                  : null,
              ),
              h("div", null,
                h("label", { className: "dsh-pe-label" }, "显示名称"),
                h("input", {
                  className: "dsh-pe-input",
                  value: draft.name,
                  placeholder: "例如 代码重构专家",
                  onChange: (e) => updateDraftField("name", e.target.value),
                }),
              ),
            ),
            h("div", null,
              h("label", { className: "dsh-pe-label" }, "预设描述"),
              h("input", {
                className: "dsh-pe-input",
                value: draft.description,
                placeholder: "简短说明该预设的定位与使用场景（会在预设卡片中显示）",
                onChange: (e) => updateDraftField("description", e.target.value),
              }),
            ),
          ),

          // 区块 2：默认模型绑定（可选）
          h("div", { className: "dsh-pe-card" },
            h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px", flexWrap: "wrap" } },
              h("div", { style: { flex: 1, minWidth: "240px" } },
                h("div", { className: "dsh-pe-section-title" }, "默认模型与思考强度（可选）"),
                h("div", { className: "dsh-pe-section-sub", style: { marginTop: "3px" } },
                  "选用该预设且会话尚未手动切模型时自动套用。",
                  defaultSelection ? `当前全局默认：${formatModelLabel(defaultSelection)}` : ""),
              ),
              h("div", { style: { display: "flex", gap: "6px", alignItems: "center" } },
                h("button", { type: "button", className: "dsh-pe-btn dsh-pe-btn-xs", disabled: modelBusy, onClick: loadModels },
                  h(Icon, { name: "refresh", size: 12 }), modelBusy ? "读取中…" : "刷新目录"),
                bound
                  ? h("button", { type: "button", className: "dsh-pe-btn dsh-pe-btn-xs dsh-pe-btn-ghost", onClick: () => setDraftModel(null) },
                      "清空绑定")
                  : null,
              ),
            ),

            h("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "10px" } },
              h("div", null,
                h("label", { className: "dsh-pe-label" }, "上游 Provider"),
                h("select", {
                  className: "dsh-pe-select",
                  value: boundProviderId,
                  onChange: (e) => {
                    const providerId = e.target.value;
                    if (!providerId) { setDraftModel(null); return; }
                    const firstModel = (providers.find((p) => p.id === providerId) || {}).models?.[0];
                    const defaultEffort = firstModel && firstModel.reasoning && firstModel.reasoning.defaultEffort
                      ? firstModel.reasoning.defaultEffort
                      : "";
                    setDraftModel(firstModel
                      ? { provider: providerId, model: firstModel.id, ...(defaultEffort ? { reasoningEffort: defaultEffort } : {}) }
                      : { provider: providerId, model: "" });
                  },
                },
                  h("option", { value: "" }, "不绑定（跟随 DSH 默认）"),
                  providers.map((p) => h("option", { key: p.id, value: p.id }, (p.name || p.id) + " (" + p.id + ")")),
                ),
              ),
              h("div", null,
                h("label", { className: "dsh-pe-label" }, "模型"),
                h("select", {
                  className: "dsh-pe-select",
                  value: (bound && bound.model) || "",
                  disabled: !providerEntry,
                  onChange: (e) => {
                    const modelId = e.target.value;
                    if (!modelId) { setDraftModel(bound ? { ...bound, model: "" } : null); return; }
                    const entry = modelOptions.find((m) => m.id === modelId);
                    const defaultEffort = entry && entry.reasoning && entry.reasoning.defaultEffort ? entry.reasoning.defaultEffort : "";
                    setDraftModel({
                      provider: boundProviderId,
                      model: modelId,
                      ...(defaultEffort ? { reasoningEffort: defaultEffort } : {}),
                    });
                  },
                },
                  h("option", { value: "" }, providerEntry ? "选择模型…" : "先选择上游"),
                  modelOptions.map((m) => h("option", { key: m.id, value: m.id }, (m.name || m.id) + " (" + m.id + ")")),
                ),
              ),
              h("div", null,
                h("label", { className: "dsh-pe-label" }, "思考强度"),
                h("select", {
                  className: "dsh-pe-select",
                  value: (bound && bound.reasoningEffort) || "",
                  disabled: effortOptions.length === 0,
                  onChange: (e) => {
                    const effort = e.target.value;
                    setDraftModel({
                      provider: boundProviderId,
                      model: (bound && bound.model) || "",
                      ...(effort ? { reasoningEffort: effort } : {}),
                    });
                  },
                },
                  h("option", { value: "" }, effortOptions.length ? "跟随模型默认" : "该模型无思考强度选项"),
                  effortOptions.map((effort) => h("option", { key: effort.id, value: effort.id }, (effort.name || effort.id) + " (" + effort.id + ")")),
                ),
              ),
            ),

            modelCatalog && modelCatalog.ok === false
              ? h("div", { className: "dsh-pe-banner dsh-pe-banner-warn", style: { padding: "8px 10px", fontSize: "12px" } },
                  h(Icon, { name: "alert", size: 14 }),
                  h("span", null, "模型目录读取失败：" + (modelCatalog.error || "请检查模型配置后重试。")))
              : modelCatalog && modelCatalog.ok && providers.length === 0 && !modelBusy
              ? h("div", { style: { fontSize: "12px", color: "var(--dsh-pe-muted)" } },
                  "当前 DSH 未返回任何可用的上游模型；请先配置 Provider 或凭据后点击「刷新目录」。")
              : null,
            modelCatalog && modelCatalog.ok && providers.length > 0 && bound && (!providerEntry || !modelEntry)
              ? h("div", { className: "dsh-pe-banner dsh-pe-banner-warn", style: { padding: "8px 10px", fontSize: "12px" } },
                  h(Icon, { name: "alert", size: 14 }),
                  h("span", null, "当前绑定的上游或模型已不在 DSH 目录中，运行时将回退为会话默认模型，建议重新选择。"))
              : null,
          ),

          // 区块 2.5：固定子 Agent 团队与共享任务板（仅在 AI 工具勾选 preset-team 后展示）
          Array.isArray(draft.enabledTools) && draft.enabledTools.includes("preset-team")
            ? (() => {
                const teamCfg = draft.team && typeof draft.team === "object" ? draft.team : emptyTeamConfig();
                const members = Array.isArray(teamCfg.members) ? teamCfg.members : [];
                const memberNameCounts = new Map();
                for (const m of members) {
                  const key = String(m?.name || "").trim().toLowerCase();
                  if (key) memberNameCounts.set(key, (memberNameCounts.get(key) || 0) + 1);
                }
                const selectablePresets = presetRoster.length > 0
                  ? presetRoster
                  : [
                      ...Object.values((doc && doc.presets) || {}).map((p) => ({
                        id: p.id,
                        displayName: p.name || p.id,
                        source: "custom",
                        subagentOnly: p.subagentOnly === true,
                      })),
                      { id: "standard", displayName: "标准模式", source: "official", subagentOnly: false },
                      { id: "minimal", displayName: "极简模式", source: "official", subagentOnly: false },
                    ];

                return h("div", { className: "dsh-pe-card" },
                  h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px", flexWrap: "wrap" } },
                    h("div", { style: { flex: 1, minWidth: "240px" } },
                      h("div", { style: { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" } },
                        h("span", { className: "dsh-pe-section-title" }, "固定子 Agent 团队与共享任务板"),
                        h("span", { className: "dsh-pe-pill dsh-pe-pill-info" }, "按需拉起 · 仅当前预设隔离"),
                      ),
                      h("div", { className: "dsh-pe-section-sub", style: { marginTop: "3px" } },
                        "通过 dsh-preset-editor/team-plugin 在当前预设隔离域注入团队花名册、team_delegate / team_roster 工具，并联动 DSH 原生共享任务板。"),
                    ),
                    h("button", { type: "button", className: "dsh-pe-btn dsh-pe-btn-xs dsh-pe-btn-primary", onClick: addTeamMember },
                      h(Icon, { name: "plus", size: 12 }), "添加团队成员"),
                  ),

                  h("div", {
                    style: {
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "12px",
                      flexWrap: "wrap",
                      padding: "10px 12px",
                      borderRadius: "var(--dsw-radius-md, 8px)",
                      background: "var(--dsh-pe-platform)",
                      border: "1px solid var(--dsh-pe-border-soft)",
                    },
                  },
                    h("div", { style: { flex: 1, minWidth: "220px" } },
                      h("div", { style: { fontSize: "13px", fontWeight: 600, color: "var(--dsh-pe-ink)" } },
                        "会话启动时自动开启共享任务面板"),
                      h("div", { style: { fontSize: "11.5px", color: "var(--dsh-pe-muted)", marginTop: "2px" } },
                        "自动调用 ctx.agentTeams.setEnabled(root, true)，主 Agent 与所有固定子 Agent 共享同一任务 DAG。"),
                    ),
                    h(CapsuleSwitch, {
                      checked: teamCfg.autoEnableBoard !== false,
                      label: teamCfg.autoEnableBoard !== false ? "已启用" : "已关闭",
                      onChange: (val) => updateTeamField("autoEnableBoard", val),
                    }),
                  ),

                  members.length === 0
                    ? h("div", { className: "dsh-pe-empty", style: { padding: "18px 12px", border: "1px dashed var(--dsh-pe-border)", borderRadius: "var(--dsw-radius-md, 8px)" } },
                        h("div", { style: { fontSize: "12.5px", color: "var(--dsh-pe-muted)" } },
                          "暂未配置固定团队成员。点击右上角「添加团队成员」定义角色、子预设与专属模型。"))
                    : h("div", { style: { display: "flex", flexDirection: "column", gap: "10px" } },
                        members.map((member, mIdx) => {
                          const mNameClean = String(member.name || "").trim().toLowerCase();
                          const mNameInvalid =
                            !mNameClean || mNameClean === "lead" || !/^[a-z][a-z0-9-]{0,31}$/.test(mNameClean);
                          const mNameDup = Boolean(mNameClean && (memberNameCounts.get(mNameClean) || 0) > 1);
                          const mModel = member.model && typeof member.model === "object" ? member.model : null;
                          const mProviderId = (mModel && mModel.provider) || "";
                          const mProviderEntry = providers.find((p) => p.id === mProviderId);
                          const mModelOptions = mProviderEntry ? mProviderEntry.models || [] : [];
                          const mModelEntry = mModelOptions.find((m) => m.id === (mModel && mModel.model));
                          const mEffortOptions = (mModelEntry && mModelEntry.reasoning && mModelEntry.reasoning.efforts) || [];
                          const setMemberModel = (next) => updateTeamMember(mIdx, { model: next });

                          return h("div", { key: `tm-${mIdx}`, className: "dsh-pe-team-member" },
                            h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" } },
                              h("div", { style: { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" } },
                                h("span", { className: "dsh-pe-mono", style: { fontSize: "12px", fontWeight: 700, color: "var(--dsh-pe-info)" } },
                                  `成员 #${mIdx + 1}`),
                                mNameInvalid
                                  ? h("span", { className: "dsh-pe-pill dsh-pe-pill-danger" }, "名称需为小写字母/数字/连字符且非 lead")
                                  : mNameDup
                                    ? h("span", { className: "dsh-pe-pill dsh-pe-pill-danger" }, "成员名称重复")
                                    : null,
                              ),
                              h("button", {
                                type: "button",
                                className: "dsh-pe-btn dsh-pe-btn-xs dsh-pe-btn-danger-text",
                                onClick: () => removeTeamMember(mIdx),
                              }, h(Icon, { name: "trash", size: 12 }), "移除"),
                            ),

                            h("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "10px" } },
                              h("div", null,
                                h("label", { className: "dsh-pe-label" }, "成员名称（唯一标识）"),
                                h("input", {
                                  className: "dsh-pe-input dsh-pe-mono",
                                  value: member.name || "",
                                  placeholder: "例如 reviewer、coder",
                                  onChange: (e) => updateTeamMember(mIdx, { name: e.target.value }),
                                }),
                              ),
                              h("div", null,
                                h("div", { style: { display: "flex", alignItems: "center", gap: "6px", marginBottom: "5px", flexWrap: "wrap" } },
                                  h("label", { className: "dsh-pe-label", style: { marginBottom: 0 } }, "基础预设（工具底座）"),
                                  (() => {
                                    const picked = selectablePresets.find((p) => p.id === member.presetId);
                                    return picked && picked.subagentOnly
                                      ? h("span", { className: "dsh-pe-pill dsh-pe-pill-assistant" }, "子 Agent 预设")
                                      : null;
                                  })(),
                                ),
                                h("select", {
                                  className: "dsh-pe-select",
                                  value: member.presetId || "",
                                  onChange: (e) => updateTeamMember(mIdx, { presetId: e.target.value }),
                                },
                                  h("option", { value: "" }, "选择基础预设…"),
                                  renderGroupedPresetOptions(selectablePresets, { recommendSubagent: true }),
                                ),
                              ),
                              h("div", null,
                                h("label", { className: "dsh-pe-label" }, "角色职责说明"),
                                h("input", {
                                  className: "dsh-pe-input",
                                  value: member.role || "",
                                  placeholder: "例如 代码审查与安全检查",
                                  onChange: (e) => updateTeamMember(mIdx, { role: e.target.value }),
                                }),
                              ),
                            ),

                            h("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "10px" } },
                              h("div", null,
                                h("label", { className: "dsh-pe-label" }, "专属模型 Provider（可选）"),
                                h("select", {
                                  className: "dsh-pe-select",
                                  value: mProviderId,
                                  onChange: (e) => {
                                    const pid = e.target.value;
                                    if (!pid) { setMemberModel(null); return; }
                                    const firstM = (providers.find((p) => p.id === pid) || {}).models?.[0];
                                    const defEff = firstM && firstM.reasoning && firstM.reasoning.defaultEffort
                                      ? firstM.reasoning.defaultEffort
                                      : "";
                                    setMemberModel(firstM
                                      ? { provider: pid, model: firstM.id, ...(defEff ? { reasoningEffort: defEff } : {}) }
                                      : { provider: pid, model: "" });
                                  },
                                },
                                  h("option", { value: "" }, "跟随子预设 / 主会话默认"),
                                  providers.map((p) => h("option", { key: p.id, value: p.id }, (p.name || p.id) + " (" + p.id + ")")),
                                ),
                              ),
                              h("div", null,
                                h("label", { className: "dsh-pe-label" }, "专属模型"),
                                h("select", {
                                  className: "dsh-pe-select",
                                  value: (mModel && mModel.model) || "",
                                  disabled: !mProviderEntry,
                                  onChange: (e) => {
                                    const mid = e.target.value;
                                    if (!mid) { setMemberModel(mModel ? { ...mModel, model: "" } : null); return; }
                                    const entry = mModelOptions.find((m) => m.id === mid);
                                    const defEff = entry && entry.reasoning && entry.reasoning.defaultEffort ? entry.reasoning.defaultEffort : "";
                                    setMemberModel({
                                      provider: mProviderId,
                                      model: mid,
                                      ...(defEff ? { reasoningEffort: defEff } : {}),
                                    });
                                  },
                                },
                                  h("option", { value: "" }, mProviderEntry ? "选择模型…" : "跟随子预设默认"),
                                  mModelOptions.map((m) => h("option", { key: m.id, value: m.id }, (m.name || m.id) + " (" + m.id + ")")),
                                ),
                              ),
                              h("div", null,
                                h("label", { className: "dsh-pe-label" }, "思考强度（可选）"),
                                h("select", {
                                  className: "dsh-pe-select",
                                  value: (mModel && mModel.reasoningEffort) || "",
                                  disabled: mEffortOptions.length === 0,
                                  onChange: (e) => {
                                    const eff = e.target.value;
                                    setMemberModel({
                                      provider: mProviderId,
                                      model: (mModel && mModel.model) || "",
                                      ...(eff ? { reasoningEffort: eff } : {}),
                                    });
                                  },
                                },
                                  h("option", { value: "" }, mEffortOptions.length ? "跟随模型默认" : "无思考强度选项"),
                                  mEffortOptions.map((eff) => h("option", { key: eff.id, value: eff.id }, (eff.name || eff.id) + " (" + eff.id + ")")),
                                ),
                              ),
                            ),

                            h("div", { style: { display: "grid", gridTemplateColumns: "2fr 1fr", gap: "10px" } },
                              h("div", null,
                                h("label", { className: "dsh-pe-label" }, "写权限说明（可选）"),
                                h("input", {
                                  className: "dsh-pe-input",
                                  value: member.writeScope || "",
                                  placeholder: "例如 仅限 test/ 目录，或 只读审查",
                                  onChange: (e) => updateTeamMember(mIdx, { writeScope: e.target.value }),
                                }),
                              ),
                              h("div", null,
                                h("label", { className: "dsh-pe-label" }, "最大深度 maxDepth（可选）"),
                                h("input", {
                                  type: "number",
                                  min: 0,
                                  step: 1,
                                  className: "dsh-pe-input dsh-pe-mono",
                                  value: member.maxDepth === undefined || member.maxDepth === null ? "" : String(member.maxDepth),
                                  placeholder: "跟随全局 (默认 1)",
                                  onChange: (e) => {
                                    const val = e.target.value;
                                    updateTeamMember(mIdx, { maxDepth: val === "" ? "" : Number(val) });
                                  },
                                }),
                              ),
                            ),

                            (() => {
                              const promptRaw = typeof member.systemPrompt === "string" ? member.systemPrompt : "";
                              const promptTrimLen = promptRaw.trim().length;
                              const isPromptExpanded = Boolean(expandedMemberPrompts[mIdx]);
                              return h("div", {
                                style: {
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: "8px",
                                  paddingTop: "8px",
                                  borderTop: "1px dashed var(--dsh-pe-border-soft)",
                                },
                              },
                                h("div", {
                                  style: {
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                    gap: "8px",
                                    flexWrap: "wrap",
                                  },
                                },
                                  h("div", { style: { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" } },
                                    h("label", { className: "dsh-pe-label", style: { margin: 0 } },
                                      "专属系统提示词（内联，不生成顶层预设）"),
                                    promptTrimLen > 0
                                      ? h("span", { className: "dsh-pe-pill dsh-pe-pill-info" },
                                          `已配置 · ${promptTrimLen} 字符`)
                                      : h("span", { className: "dsh-pe-pill dsh-pe-pill-muted" },
                                          "未配置（沿用基础预设）"),
                                  ),
                                  h("button", {
                                    type: "button",
                                    className: "dsh-pe-btn dsh-pe-btn-ghost dsh-pe-btn-xs",
                                    onClick: () => toggleMemberPrompt(mIdx),
                                  }, isPromptExpanded ? "收起" : (promptTrimLen > 0 ? "展开编辑" : "添加内联提示词")),
                                ),
                                isPromptExpanded
                                  ? h("div", { style: { display: "flex", flexDirection: "column", gap: "6px" } },
                                      h("textarea", {
                                        className: "dsh-pe-textarea",
                                        style: { minHeight: "110px" },
                                        value: promptRaw,
                                        placeholder: "输入该团队成员的专属系统提示词（例如：你专责安全审计与边界测试，只输出可复现的漏洞证据，禁止修改非 test/ 文件）。留空则完全沿用所选基础预设；内容内联随团队保存，不会注册到顶层预设列表。",
                                        onChange: (e) => updateTeamMember(mIdx, { systemPrompt: e.target.value }),
                                      }),
                                      h("div", { className: "dsh-pe-section-sub", style: { fontSize: "11.5px" } },
                                        "仅在当前团队通过子代理调度启动或恢复该成员时，向该子代理实例隔离注入，不影响主控 Agent、其他同底座会话或其他团队成员。"),
                                    )
                                  : null,
                              );
                            })(),
                          );
                        }),
                      ),
                );
              })()
            : null,

          // 区块 3：提示词与上下文预填充编排
          h("div", { style: { display: "flex", flexDirection: "column", gap: "12px" } },
            h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap" } },
              h("div", null,
                h("div", { className: "dsh-pe-section-title" }, "提示词与上下文预填充编排"),
                h("div", { className: "dsh-pe-section-sub", style: { marginTop: "2px" } },
                  "第 #1 条固定为启用的 system（支持 {{model}} / {{provider}}）；user 与 assistant 每次主对话紧跟 system 之后实时注入，不进日志且不会被压缩。"),
              ),
              h("div", { style: { display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" } },
                h("button", {
                  type: "button",
                  className: "dsh-pe-btn dsh-pe-btn-xs",
                  onClick: () => runContextPreview(draft, { fromDraft: true }),
                }, h(Icon, { name: "eye", size: 12 }), "查看最终拼接"),
                h("button", { type: "button", className: "dsh-pe-btn dsh-pe-btn-xs", onClick: () => addEntry("system") }, "+ system"),
                h("button", { type: "button", className: "dsh-pe-btn dsh-pe-btn-xs", onClick: () => addEntry("user") }, "+ user"),
                h("button", { type: "button", className: "dsh-pe-btn dsh-pe-btn-xs", onClick: () => addEntry("assistant") }, "+ assistant"),
              ),
            ),

            (() => {
              const filteredCount = BUILTIN_PROMPT_FILTERS.filter((f) => draft[f.key] === true).length;
              const setAllFilters = (enabled) => {
                setDraft((prev) => ({
                  ...prev,
                  ...Object.fromEntries(BUILTIN_PROMPT_FILTERS.map((f) => [f.key, enabled])),
                }));
              };
              return h("div", { className: "dsh-pe-card", style: { padding: "12px 15px", gap: "10px" } },
                h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" } },
                  h("div", { style: { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" } },
                    h("span", { style: { fontSize: "13px", fontWeight: 650, color: "var(--dsh-pe-ink)" } }, "内置系统提示词过滤"),
                    h("span", { className: "dsh-pe-pill " + (filteredCount > 0 ? "dsh-pe-pill-success" : "") },
                      `已过滤 ${filteredCount}/${BUILTIN_PROMPT_FILTERS.length}`),
                    h("span", { className: "dsh-pe-pill dsh-pe-pill-info" }, "仅当前自定义预设 / 子 Agent 预设生效，不影响官方内置预设"),
                  ),
                  h("div", { style: { display: "flex", gap: "6px", flexWrap: "wrap" } },
                    h("button", {
                      type: "button",
                      className: "dsh-pe-btn dsh-pe-btn-xs",
                      disabled: filteredCount === BUILTIN_PROMPT_FILTERS.length,
                      onClick: () => setAllFilters(true),
                    }, "全部移除"),
                    h("button", {
                      type: "button",
                      className: "dsh-pe-btn dsh-pe-btn-xs dsh-pe-btn-ghost",
                      disabled: filteredCount === 0,
                      onClick: () => setAllFilters(false),
                    }, "恢复默认"),
                  ),
                ),
                BUILTIN_PROMPT_FILTERS.map((item, rowIdx) =>
                  h("div", {
                    key: item.key,
                    style: {
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "12px",
                      flexWrap: "wrap",
                      ...(rowIdx > 0
                        ? { paddingTop: "10px", borderTop: "1px solid var(--dsh-pe-border-soft)" }
                        : {}),
                    },
                  },
                    h("div", { style: { flex: 1, minWidth: "240px" } },
                      h("div", { style: { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" } },
                        h("span", { style: { fontSize: "12.5px", fontWeight: 600, color: "var(--dsh-pe-ink)" } }, item.title),
                        h("code", { className: "dsh-pe-code-pill" }, item.section),
                      ),
                      h("div", { className: "dsh-pe-section-sub", style: { marginTop: "2px" } }, item.desc),
                    ),
                    h(CapsuleSwitch, {
                      checked: draft[item.key] === true,
                      label: draft[item.key] === true ? "已移除" : "保留默认",
                      onChange: (val) => updateDraftField(item.key, val),
                    }),
                  ),
                ),
              );
            })(),

            draft.entries.map((entry, idx) => {
              const isFirst = idx === 0;
              const isLast = idx === draft.entries.length - 1;
              const roleMeta = ROLE_OPTIONS.find((r) => r.key === entry.role) || ROLE_OPTIONS[0];
              const isSys = entry.role === "system";
              const badSysVars = isSys && entry.enabled !== false
                ? findUnsupportedTemplateVariables(entry.text)
                : [];
              const charLen = String(entry.text || "").length;

              return h("div", {
                key: entry.id || idx,
                className: "dsh-pe-entry is-" + roleMeta.key + (entry.enabled ? "" : " is-disabled"),
              },
                // 条目控制头
                h("div", { style: { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" } },
                  h("span", { className: "dsh-pe-mono", style: { fontSize: "12px", fontWeight: 700, color: "var(--dsh-pe-dim)" } }, `#${idx + 1}`),
                  isFirst
                    ? h("span", { className: "dsh-pe-pill " + roleMeta.pillClass }, "system")
                    : h("select", {
                        className: "dsh-pe-select",
                        style: { width: "auto", padding: "3px 10px", fontSize: "12px", fontWeight: 600 },
                        value: entry.role,
                        onChange: (e) => updateEntry(idx, { role: e.target.value }),
                      }, ROLE_OPTIONS.map((r) => h("option", { key: r.key, value: r.key }, r.label))),

                  isFirst
                    ? h("span", { className: "dsh-pe-pill dsh-pe-pill-info" }, "主系统提示词 · 必启 · 永不压缩")
                    : h(CapsuleSwitch, {
                        checked: entry.enabled !== false,
                        label: entry.enabled !== false ? "已启用" : "已停用",
                        onChange: (val) => updateEntry(idx, { enabled: val }),
                      }),

                  !isFirst
                    ? h("span", { className: "dsh-pe-pill " + roleMeta.pillClass },
                        isSys ? "补充 system · 永不压缩" : "请求级预填充 · 不被压缩")
                    : null,

                  h("div", { style: { marginLeft: "auto", display: "flex", alignItems: "center", gap: "5px", flexWrap: "wrap" } },
                    isSys
                      ? [
                          h("button", {
                            key: "v-model",
                            type: "button",
                            className: "dsh-pe-chip-btn",
                            title: "追加 {{model}} 到当前 system 条目",
                            onClick: () => appendTemplateVar(idx, "{{model}}"),
                          }, "+ {{model}}"),
                          h("button", {
                            key: "v-provider",
                            type: "button",
                            className: "dsh-pe-chip-btn",
                            title: "追加 {{provider}} 到当前 system 条目",
                            onClick: () => appendTemplateVar(idx, "{{provider}}"),
                          }, "+ {{provider}}"),
                        ]
                      : null,
                    !isFirst
                      ? [
                          h("button", {
                            key: "up",
                            type: "button",
                            className: "dsh-pe-btn dsh-pe-btn-xs",
                            disabled: idx <= 1,
                            title: idx <= 1 ? "不可越过主 system 条目" : "上移",
                            onClick: () => moveEntry(idx, -1),
                          }, h(Icon, { name: "up", size: 12 })),
                          h("button", {
                            key: "down",
                            type: "button",
                            className: "dsh-pe-btn dsh-pe-btn-xs",
                            disabled: isLast,
                            title: "下移",
                            onClick: () => moveEntry(idx, 1),
                          }, h(Icon, { name: "down", size: 12 })),
                          h("button", {
                            key: "del",
                            type: "button",
                            className: "dsh-pe-btn dsh-pe-btn-xs dsh-pe-btn-danger-text",
                            title: "删除本条",
                            onClick: () => removeEntry(idx),
                          }, h(Icon, { name: "trash", size: 12 })),
                        ]
                      : null,
                  ),
                ),

                // 输入框
                h("textarea", {
                  className: "dsh-pe-textarea",
                  value: entry.text,
                  placeholder: isSys
                    ? "输入 system 系统提示词（支持 {{model}}、{{provider}}；工作目录、时间等由系统自动注入，留空则沿用 DSH 默认人格）…"
                    : entry.role === "user"
                    ? "输入每次请求紧跟 system 后预填充的 user 消息…"
                    : "输入每次请求紧跟 system 后预填充的 assistant 回复示例/起手式…",
                  onChange: (e) => updateEntry(idx, { text: e.target.value }),
                }),

                // 实时模板变量校验警告 + 字数统计
                badSysVars.length > 0
                  ? h("div", { className: "dsh-pe-banner dsh-pe-banner-error", style: { padding: "7px 10px", fontSize: "12px" } },
                      h(Icon, { name: "alert", size: 14 }),
                      h("span", null,
                        `发现非法或未注册的变量 ${badSysVars.join("、")}：DSH 核心仅支持 {{model}} 与 {{provider}}，嵌套或未知占位符会造成预设无法使用。`))
                  : null,

                h("div", { style: { display: "flex", justifyContent: "space-between", fontSize: "11.5px", color: "var(--dsh-pe-dim)" } },
                  h("span", null, isSys ? "走 DSH Persona 系统域" : "随主对话请求实时注入，不落盘、不被压缩"),
                  h("span", { className: "dsh-pe-mono" }, `${charLen} 字符`),
                ),
              );
            }),

            // 底部快速添加栏
            h("div", { style: { display: "flex", gap: "8px", flexWrap: "wrap" } },
              h("button", { type: "button", className: "dsh-pe-btn dsh-pe-btn-dashed", style: { flex: 1, minWidth: "160px" }, onClick: () => addEntry("user") },
                h(Icon, { name: "plus", size: 13 }), "添加 user 预填充"),
              h("button", { type: "button", className: "dsh-pe-btn dsh-pe-btn-dashed", style: { flex: 1, minWidth: "160px" }, onClick: () => addEntry("assistant") },
                h(Icon, { name: "plus", size: 13 }), "添加 assistant 预填充"),
              h("button", { type: "button", className: "dsh-pe-btn dsh-pe-btn-dashed", style: { flex: 1, minWidth: "160px" }, onClick: () => addEntry("system") },
                h(Icon, { name: "plus", size: 13 }), "添加补充 system 段"),
            ),
          ),
        );
      };

      return h("div", { className: "dsh-pe" },
        renderTopChrome(),
        view === "presets"
          ? renderPresetCollectionView({
              items: mainPresetsList,
              query: presetQuery,
              setQuery: setPresetQuery,
              isSubagentTab: false,
            })
          : view === "subagents"
          ? renderPresetCollectionView({
              items: subagentPresetsList,
              query: subagentQuery,
              setQuery: setSubagentQuery,
              isSubagentTab: true,
            })
          : view === "models"
          ? renderModelsView()
          : view === "projects"
          ? renderProjectsView()
          : renderEditOrCreateView(),
        renderToolsModal(),
        renderVariablesModal(),
        renderPreviewModal(),
      );
    }

    function apply(ctx) {
      clientCtx = ctx;
      try {
        ctx.inject(["uiWorkspace"], (child) => {
          directoryPicker = {
            pick: () => child.uiWorkspace.pickDirectory(),
          };
        });
      } catch (error) {
        console.warn("[dsh-preset-editor] uiWorkspace unavailable; directory picker disabled:", error);
      }
      ctx.slots.inject("settings.section", () =>
        ctx.slots.register({
          name: "settings.section",
          id: "dsh-preset-editor",
          order: 40,
          label: () => "预设编辑",
        }, () => h(PresetEditorMain, null)),
      );
    }

    exports.name = name;
    exports.inject = inject;
    exports.apply = apply;
    return module.exports;
  },
});
