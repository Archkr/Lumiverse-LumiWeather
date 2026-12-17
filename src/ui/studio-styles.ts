export const STUDIO_DRAWER_CSS = `
/* ── LumiWeather Studio — Native Lumiverse Drawer Surface ── */

.lws-root {
  box-sizing: border-box;
  container: lws / inline-size;
  width: 100%;
  padding: 4px 2px 20px;
  color: var(--lumiverse-text);
  font-family: var(--lumiverse-font-family, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif);
  font-size: calc(13px * var(--lumiverse-font-scale, 1));
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}

.lws-root *,
.lws-root *::before,
.lws-root *::after {
  box-sizing: border-box;
}

.lws-root [hidden] {
  display: none !important;
}

.lws-shell {
  display: grid;
  gap: 12px;
  max-width: 720px;
  margin: 0 auto;
}

.lws-fallback-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 2px 0 4px;
}

.lws-fallback-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.lws-fallback-title {
  margin: 0;
  font-size: calc(17px * var(--lumiverse-font-scale, 1));
  font-weight: 650;
  letter-spacing: -0.02em;
}

/* ── Top Notice Banner ── */

.lws-notice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 11px;
  border: 1px solid var(--lumiverse-border);
  border-left: 3px solid var(--lumiverse-primary);
  border-radius: var(--lumiverse-radius, 8px);
  background: var(--lumiverse-surface-raised, var(--lumiverse-bg-elevated));
  color: var(--lumiverse-text);
  font-size: calc(12px * var(--lumiverse-font-scale, 1));
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.lws-notice[data-tone="error"] {
  border-left-color: var(--lumiverse-danger);
}

.lws-notice[data-tone="warning"] {
  border-left-color: var(--lumiverse-warning);
}

.lws-notice-copy {
  flex: 1 1 auto;
  min-width: 0;
}

.lws-icon-btn {
  appearance: none;
  display: inline-grid;
  place-items: center;
  width: 24px;
  height: 24px;
  flex: none;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--lumiverse-radius-sm, 6px);
  background: transparent;
  color: var(--lumiverse-text-muted);
  font: inherit;
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
  transition: background var(--lumiverse-transition-fast, 150ms ease), color var(--lumiverse-transition-fast, 150ms ease);
}

.lws-icon-btn:hover {
  color: var(--lumiverse-text);
  background: var(--lumiverse-fill-hover);
}

/* ── Sticky 4-Tab Segmented Navigation ── */

.lws-tabs {
  position: sticky;
  top: 0;
  z-index: 4;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 2px;
  padding: 3px;
  border: 1px solid var(--lumiverse-border);
  border-radius: var(--lumiverse-radius-md, 10px);
  background: var(--lumiverse-surface-raised, var(--lumiverse-bg-elevated));
}

html[data-glass] .lws-tabs {
  background: var(--lcs-glass-bg, var(--lumiverse-surface-raised));
  border-color: var(--lcs-glass-border, var(--lumiverse-border));
  backdrop-filter: blur(var(--lcs-glass-blur, 8px)) saturate(var(--lcs-liquid-saturation, 1)) var(--lcs-liquid-filter, );
  -webkit-backdrop-filter: blur(var(--lcs-glass-blur, 8px)) saturate(var(--lcs-liquid-saturation, 1)) var(--lcs-liquid-filter, );
}

.lws-tab {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
  min-height: 32px;
  padding: 5px 6px;
  border: 0;
  border-radius: calc(var(--lumiverse-radius, 8px) - 1px);
  background: transparent;
  color: var(--lumiverse-text-muted);
  font: inherit;
  font-size: calc(12px * var(--lumiverse-font-scale, 1));
  font-weight: 600;
  cursor: pointer;
  transition: background var(--lumiverse-transition-fast, 150ms ease), color var(--lumiverse-transition-fast, 150ms ease);
}

.lws-tab:hover {
  color: var(--lumiverse-text);
  background: var(--lumiverse-fill-hover);
}

.lws-tab[aria-selected="true"] {
  color: var(--lumiverse-primary-text);
  background: var(--lumiverse-primary-soft);
  box-shadow: inset 0 0 0 1px var(--lumiverse-primary-muted);
}

.lws-tab-content {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  max-width: 100%;
}

.lws-tab-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lws-tab-dot {
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--lumiverse-primary);
}

.lws-tab-dot[data-tone="success"] {
  background: var(--lumiverse-success);
}

.lws-tab-dot[data-tone="warning"] {
  background: var(--lumiverse-warning);
}

.lws-tab-dot[data-tone="error"] {
  background: var(--lumiverse-danger);
}

.lws-panel-view {
  display: grid;
  gap: 12px;
  align-content: start;
}

/* ── Cards & Collapsible Disclosure Cards ── */

.lws-card {
  display: grid;
  gap: 12px;
  padding: 13px;
  border: 1px solid var(--lumiverse-border);
  border-radius: var(--lumiverse-radius-lg, 12px);
  background: var(--lumiverse-surface-raised, var(--lumiverse-bg-elevated));
}

.lws-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.lws-card-title-wrap {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
  min-width: 0;
}

.lws-card-title {
  margin: 0;
  font-size: calc(13.5px * var(--lumiverse-font-scale, 1));
  font-weight: 650;
  letter-spacing: -0.01em;
  color: var(--lumiverse-text);
}

.lws-section-label {
  font-size: calc(11px * var(--lumiverse-font-scale, 1));
  font-weight: 650;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--lumiverse-text-muted);
}

.lws-card-details {
  border: 1px solid var(--lumiverse-border);
  border-radius: var(--lumiverse-radius-lg, 12px);
  background: var(--lumiverse-surface-raised, var(--lumiverse-bg-elevated));
  padding: 0 13px;
}

.lws-card-details > summary {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 0;
  list-style: none;
  cursor: pointer;
  font-size: calc(13px * var(--lumiverse-font-scale, 1));
  font-weight: 600;
  color: var(--lumiverse-text);
}

.lws-card-details > summary::-webkit-details-marker {
  display: none;
}

.lws-card-details > summary::after {
  content: "";
  width: 7px;
  height: 7px;
  margin-left: 4px;
  flex: none;
  border-right: 1.5px solid var(--lumiverse-text-muted);
  border-bottom: 1.5px solid var(--lumiverse-text-muted);
  transform: rotate(45deg) translateY(-2px);
  transition: transform var(--lumiverse-transition-fast, 150ms ease);
}

.lws-card-details[open] > summary::after {
  transform: rotate(225deg) translate(-2px, -1px);
}

.lws-details-title {
  min-width: 0;
}

.lws-summary-badge {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
}

.lws-details-body {
  display: grid;
  gap: 11px;
  padding: 0 0 13px;
}

.lws-sub-details {
  border-top: 1px solid var(--lumiverse-border);
  padding-top: 2px;
}

.lws-sub-details > summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 0 4px;
  list-style: none;
  cursor: pointer;
  font-size: calc(12px * var(--lumiverse-font-scale, 1));
  font-weight: 600;
  color: var(--lumiverse-text-muted);
}

.lws-sub-details > summary::-webkit-details-marker {
  display: none;
}

.lws-sub-details > summary::after {
  content: "";
  width: 6px;
  height: 6px;
  margin-right: 3px;
  border-right: 1.5px solid var(--lumiverse-text-muted);
  border-bottom: 1.5px solid var(--lumiverse-text-muted);
  transform: rotate(45deg) translateY(-2px);
}

.lws-sub-details[open] > summary::after {
  transform: rotate(225deg) translate(-1px, -1px);
}

.lws-sub-details > .lws-details-body {
  padding: 8px 0 2px;
}

/* ── Live Scene Hero Card ── */

.lws-scene-card {
  gap: 10px;
}

.lws-scene-top {
  display: flex;
  align-items: center;
  gap: 11px;
}

.lws-scene-icon {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  flex: none;
  border-radius: var(--lumiverse-radius-md, 10px);
  background: var(--lumiverse-primary-soft);
  color: var(--lumiverse-primary-text);
  border: 1px solid var(--lumiverse-primary-muted);
}

.lws-scene-icon svg {
  width: 22px;
  height: 22px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.lws-scene-title-col {
  flex: 1 1 auto;
  min-width: 0;
  display: grid;
  gap: 1px;
}

.lws-scene-location {
  font-size: calc(14.5px * var(--lumiverse-font-scale, 1));
  font-weight: 650;
  letter-spacing: -0.015em;
  color: var(--lumiverse-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lws-scene-condition {
  font-size: calc(12px * var(--lumiverse-font-scale, 1));
  color: var(--lumiverse-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lws-scene-temp {
  flex: none;
  font-size: calc(20px * var(--lumiverse-font-scale, 1));
  font-weight: 700;
  letter-spacing: -0.03em;
  color: var(--lumiverse-text);
  font-variant-numeric: tabular-nums;
}

.lws-scene-summary {
  margin: 0;
  font-size: calc(12.5px * var(--lumiverse-font-scale, 1));
  line-height: 1.48;
  color: var(--lumiverse-text);
}

.lws-meta-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.lws-meta-chip {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border: 1px solid var(--lumiverse-border);
  border-radius: 999px;
  background: var(--lumiverse-fill-subtle);
  color: var(--lumiverse-text-muted);
  font-size: calc(11px * var(--lumiverse-font-scale, 1));
  line-height: 1.4;
}

.lws-meta-chip--accent {
  border-color: var(--lumiverse-primary-muted);
  background: var(--lumiverse-primary-soft);
  color: var(--lumiverse-primary-text);
}

.lws-forecast-strip {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

.lws-forecast-chip {
  appearance: none;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 30px;
  padding: 4px 7px;
  border: 1px solid var(--lumiverse-border);
  border-radius: var(--lumiverse-radius, 8px);
  background: var(--lumiverse-fill-subtle);
  color: var(--lumiverse-text);
  font: inherit;
  font-size: calc(11px * var(--lumiverse-font-scale, 1));
  cursor: pointer;
  transition: background var(--lumiverse-transition-fast, 150ms ease), border-color var(--lumiverse-transition-fast, 150ms ease);
}

.lws-forecast-chip:hover:not(:disabled) {
  background: var(--lumiverse-fill-hover);
  border-color: var(--lumiverse-primary-muted);
}

.lws-forecast-chip:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.lws-forecast-chip-icon {
  display: inline-flex;
  width: 14px;
  height: 14px;
  color: var(--lumiverse-primary-text);
}

.lws-forecast-chip-icon svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.9;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.lws-forecast-chip-date {
  color: var(--lumiverse-text-muted);
  font-variant-numeric: tabular-nums;
}

.lws-forecast-chip-temp {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.lws-scene-meta-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.lws-stepper-row {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 5px;
}

.lws-step-btn {
  padding: 4px 5px;
  font-size: calc(11px * var(--lumiverse-font-scale, 1));
}

/* ── Badges & Pills ── */

.lws-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 20px;
  padding: 1px 8px;
  border: 1px solid var(--lumiverse-border);
  border-radius: 999px;
  background: var(--lumiverse-fill-subtle);
  color: var(--lumiverse-text-muted);
  font-size: calc(10.5px * var(--lumiverse-font-scale, 1));
  font-weight: 600;
  white-space: nowrap;
}

.lws-badge[data-tone="primary"] {
  border-color: var(--lumiverse-primary-muted);
  background: var(--lumiverse-primary-soft);
  color: var(--lumiverse-primary-text);
}

.lws-badge[data-tone="success"] {
  border-color: var(--lumiverse-success-050, var(--lumiverse-success));
  background: var(--lumiverse-success-015, transparent);
  color: var(--lumiverse-success);
}

.lws-badge[data-tone="warning"] {
  border-color: var(--lumiverse-warning-050, var(--lumiverse-warning));
  background: var(--lumiverse-warning-015, transparent);
  color: var(--lumiverse-warning);
}

.lws-badge[data-tone="error"] {
  border-color: var(--lumiverse-danger-050, var(--lumiverse-danger));
  background: var(--lumiverse-danger-015, transparent);
  color: var(--lumiverse-danger);
}

.lws-dot {
  width: 6px;
  height: 6px;
  flex: none;
  border-radius: 50%;
  background: var(--lumiverse-text-muted);
}

.lws-badge[data-tone="primary"] .lws-dot {
  background: var(--lumiverse-primary);
}

.lws-badge[data-tone="success"] .lws-dot {
  background: var(--lumiverse-success);
}

.lws-badge[data-tone="warning"] .lws-dot {
  background: var(--lumiverse-warning);
}

.lws-badge[data-tone="error"] .lws-dot {
  background: var(--lumiverse-danger);
}

/* ── Rows, Fields, Inputs & Controls ── */

.lws-stack {
  display: grid;
  gap: 10px;
}

.lws-switch-stack {
  display: grid;
  gap: 4px;
}

.lws-slider-stack {
  display: grid;
  gap: 10px;
}

.lws-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 32px;
}

.lws-row-copy {
  min-width: 0;
  flex: 1 1 auto;
}

.lws-row-title {
  font-size: calc(12.5px * var(--lumiverse-font-scale, 1));
  font-weight: 500;
  color: var(--lumiverse-text);
}

.lws-hint {
  margin: 0;
  font-size: calc(11.5px * var(--lumiverse-font-scale, 1));
  line-height: 1.45;
  color: var(--lumiverse-text-muted);
}

.lws-grid-2 {
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.lws-field {
  display: grid;
  gap: 5px;
  min-width: 0;
  align-content: start;
}

.lws-field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.lws-field-label {
  font-size: calc(11.5px * var(--lumiverse-font-scale, 1));
  font-weight: 550;
  color: var(--lumiverse-text-muted);
}

.lws-control-slot {
  min-width: 0;
}

.lws-switch-slot {
  flex: none;
}

.lws-input,
.lws-textarea,
.lws-select {
  width: 100%;
  min-height: 35px;
  padding: 7px 10px;
  border: 1px solid var(--lumiverse-border);
  border-radius: var(--lumiverse-radius, 8px);
  background: var(--lumiverse-input-bg, var(--lumiverse-fill));
  color: var(--lumiverse-text);
  font: inherit;
  font-size: calc(12.5px * var(--lumiverse-font-scale, 1));
  transition: border-color var(--lumiverse-transition-fast, 150ms ease);
}

.lws-input::placeholder,
.lws-textarea::placeholder {
  color: var(--lumiverse-text-dim, var(--lumiverse-text-muted));
  opacity: 1;
}

.lws-input:focus,
.lws-textarea:focus,
.lws-select:focus {
  outline: none;
  border-color: var(--lumiverse-primary);
}

.lws-input:disabled,
.lws-textarea:disabled,
.lws-select:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.lws-textarea {
  min-height: 68px;
  resize: vertical;
  line-height: 1.45;
}

/* Fallback switch / slider for non-host environments */
.lws-fallback-switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  cursor: pointer;
}

.lws-fallback-switch input {
  position: absolute;
  opacity: 0;
  width: 1px;
  height: 1px;
}

.lws-fallback-switch-track {
  position: relative;
  width: 34px;
  height: 20px;
  border-radius: 999px;
  border: 1px solid var(--lumiverse-border);
  background: var(--lumiverse-fill-medium, var(--lumiverse-fill));
  transition: background var(--lumiverse-transition-fast, 150ms ease), border-color var(--lumiverse-transition-fast, 150ms ease);
}

.lws-fallback-switch-track::after {
  content: "";
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--lumiverse-text);
  transition: transform var(--lumiverse-transition-fast, 150ms ease);
}

.lws-fallback-switch input:checked + .lws-fallback-switch-track {
  background: var(--lumiverse-primary);
  border-color: var(--lumiverse-primary);
}

.lws-fallback-switch input:checked + .lws-fallback-switch-track::after {
  transform: translateX(14px);
  background: var(--lumiverse-primary-contrast, #fff);
}

.lws-fallback-slider {
  display: grid;
  gap: 5px;
}

.lws-fallback-slider-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.lws-slider-value {
  font-size: calc(11.5px * var(--lumiverse-font-scale, 1));
  font-weight: 600;
  color: var(--lumiverse-text);
  font-variant-numeric: tabular-nums;
}

.lws-range {
  width: 100%;
  accent-color: var(--lumiverse-primary);
}

/* ── Buttons ── */

.lws-btn-row {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.lws-btn-row > .lws-btn {
  flex: 1 1 120px;
}

.lws-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 34px;
  padding: 6px 12px;
  border: 1px solid var(--lumiverse-border);
  border-radius: var(--lumiverse-radius, 8px);
  background: var(--lumiverse-fill-subtle);
  color: var(--lumiverse-text);
  font: inherit;
  font-size: calc(12px * var(--lumiverse-font-scale, 1));
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: background var(--lumiverse-transition-fast, 150ms ease), border-color var(--lumiverse-transition-fast, 150ms ease), color var(--lumiverse-transition-fast, 150ms ease);
}

.lws-btn:hover:not(:disabled) {
  background: var(--lumiverse-fill-hover);
  border-color: var(--lumiverse-border-hover);
}

.lws-btn-primary {
  border-color: var(--lumiverse-primary-muted);
  background: var(--lumiverse-primary-soft);
  color: var(--lumiverse-primary-text);
}

.lws-btn-primary:hover:not(:disabled) {
  border-color: var(--lumiverse-primary);
  background: var(--lumiverse-primary-020, var(--lumiverse-primary-soft));
}

.lws-btn-danger {
  border-color: var(--lumiverse-danger-050, var(--lumiverse-danger));
  background: var(--lumiverse-danger-015, transparent);
  color: var(--lumiverse-danger);
}

.lws-btn-danger:hover:not(:disabled) {
  border-color: var(--lumiverse-danger);
  background: var(--lumiverse-danger-020, transparent);
}

.lws-btn-sm {
  min-height: 28px;
  padding: 4px 9px;
  font-size: calc(11.5px * var(--lumiverse-font-scale, 1));
  border-radius: var(--lumiverse-radius-sm, 6px);
}

.lws-btn:disabled {
  opacity: 0.48;
  cursor: not-allowed;
}

.lws-link-btn {
  appearance: none;
  border: 0;
  padding: 0;
  background: transparent;
  color: var(--lumiverse-primary-text);
  font: inherit;
  font-size: calc(11.5px * var(--lumiverse-font-scale, 1));
  font-weight: 600;
  cursor: pointer;
}

.lws-link-btn:hover:not(:disabled) {
  text-decoration: underline;
}

.lws-link-btn:disabled {
  opacity: 0.48;
  cursor: not-allowed;
}

/* ── Preset Grid ── */

.lws-preset-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}

.lws-preset {
  appearance: none;
  display: grid;
  align-content: start;
  gap: 3px;
  padding: 9px 10px;
  text-align: left;
  border: 1px solid var(--lumiverse-border);
  border-radius: var(--lumiverse-radius, 8px);
  background: var(--lumiverse-fill-subtle);
  color: var(--lumiverse-text);
  font: inherit;
  cursor: pointer;
  transition: background var(--lumiverse-transition-fast, 150ms ease), border-color var(--lumiverse-transition-fast, 150ms ease);
}

.lws-preset:hover:not(:disabled) {
  background: var(--lumiverse-fill-hover);
  border-color: var(--lumiverse-border-hover);
}

.lws-preset[data-active="true"] {
  border-color: var(--lumiverse-primary-muted);
  background: var(--lumiverse-primary-soft);
}

.lws-preset:disabled {
  opacity: 0.48;
  cursor: not-allowed;
}

.lws-preset-head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.lws-preset-swatch {
  width: 7px;
  height: 7px;
  flex: none;
  border-radius: 50%;
}

.lws-preset-label {
  font-size: calc(12px * var(--lumiverse-font-scale, 1));
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lws-preset-copy {
  font-size: calc(11px * var(--lumiverse-font-scale, 1));
  line-height: 1.35;
  color: var(--lumiverse-text-muted);
}

/* ── Active Soundscape Layers & Inset Boxes ── */

.lws-layer-panel,
.lws-inset-box {
  display: grid;
  gap: 7px;
  padding: 9px 10px;
  border: 1px solid var(--lumiverse-border);
  border-radius: var(--lumiverse-radius, 8px);
  background: var(--lumiverse-fill-subtle);
}

.lws-layer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.lws-layer-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.lws-layer-chip {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--lumiverse-border);
  background: var(--lumiverse-surface-raised, var(--lumiverse-bg-elevated));
  color: var(--lumiverse-text);
  font-size: calc(11px * var(--lumiverse-font-scale, 1));
  font-weight: 550;
}

.lws-layer-chip[data-kind="weather"] {
  border-color: var(--lumiverse-primary-muted);
  background: var(--lumiverse-primary-soft);
  color: var(--lumiverse-primary-text);
}

.lws-layer-chip[data-kind="biome"] {
  border-color: var(--lumiverse-success-050, var(--lumiverse-success));
  background: var(--lumiverse-success-015, transparent);
  color: var(--lumiverse-success);
}

.lws-layer-chip[data-kind="phenomenon"] {
  border-color: var(--lumiverse-warning-050, var(--lumiverse-warning));
  background: var(--lumiverse-warning-015, transparent);
  color: var(--lumiverse-warning);
}

.lws-layer-chip[data-kind="wildlife"] {
  border-color: var(--lumiverse-border-hover, var(--lumiverse-border));
}

.lws-layer-chip[data-kind="custom"] {
  border-color: var(--lumiverse-primary);
  color: var(--lumiverse-primary-text);
}

/* ── Code Snippets & Macro Chips ── */

.lws-code-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 9px;
  border: 1px solid var(--lumiverse-border);
  border-radius: var(--lumiverse-radius, 8px);
  background: var(--lumiverse-input-bg, var(--lumiverse-fill));
}

.lws-code-pill {
  font-family: var(--lumiverse-font-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: calc(11.5px * var(--lumiverse-font-scale, 1));
  color: var(--lumiverse-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lws-macro-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.lws-macro-chip {
  appearance: none;
  padding: 3px 8px;
  border: 1px solid var(--lumiverse-border);
  border-radius: var(--lumiverse-radius-sm, 6px);
  background: var(--lumiverse-fill-subtle);
  color: var(--lumiverse-text-muted);
  font-family: var(--lumiverse-font-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: calc(10.5px * var(--lumiverse-font-scale, 1));
  cursor: pointer;
  transition: background var(--lumiverse-transition-fast, 150ms ease), border-color var(--lumiverse-transition-fast, 150ms ease), color var(--lumiverse-transition-fast, 150ms ease);
}

.lws-macro-chip:hover {
  background: var(--lumiverse-fill-hover);
  border-color: var(--lumiverse-primary-muted);
  color: var(--lumiverse-text);
}

.lws-macro-chip[data-copied="true"] {
  border-color: var(--lumiverse-success-050, var(--lumiverse-success));
  background: var(--lumiverse-success-015, transparent);
  color: var(--lumiverse-success);
}

/* ── Location Memory Chips & Almanac Timeline ── */

.lws-chip-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.lws-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 9px;
  border: 1px solid var(--lumiverse-border);
  border-radius: 999px;
  background: var(--lumiverse-fill-subtle);
  color: var(--lumiverse-text);
  font-size: calc(11.5px * var(--lumiverse-font-scale, 1));
}

.lws-chip button {
  appearance: none;
  border: 0;
  padding: 0 2px;
  background: transparent;
  color: var(--lumiverse-text-muted);
  font: inherit;
  line-height: 1;
  cursor: pointer;
}

.lws-chip button:hover:not(:disabled) {
  color: var(--lumiverse-danger);
}

.lws-almanac-list {
  display: grid;
  gap: 6px;
  max-height: 260px;
  overflow-y: auto;
  padding-right: 2px;
}

.lws-almanac-row {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px 10px;
  border: 1px solid var(--lumiverse-border);
  border-radius: var(--lumiverse-radius, 8px);
  background: var(--lumiverse-fill-subtle);
}

.lws-almanac-icon {
  display: inline-grid;
  place-items: center;
  width: 24px;
  height: 24px;
  flex: none;
  border-radius: var(--lumiverse-radius-sm, 6px);
  background: var(--lumiverse-surface-raised, var(--lumiverse-bg-elevated));
  color: var(--lumiverse-primary-text);
}

.lws-almanac-icon svg {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.lws-almanac-main {
  flex: 1 1 auto;
  min-width: 0;
  display: grid;
  gap: 1px;
}

.lws-almanac-top {
  font-size: calc(12px * var(--lumiverse-font-scale, 1));
  font-weight: 600;
  color: var(--lumiverse-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lws-almanac-sub {
  font-size: calc(11px * var(--lumiverse-font-scale, 1));
  color: var(--lumiverse-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ── Focus, Container Queries, Touch & Motion Hygiene ── */

.lws-root :is(button, input, select, textarea, summary):focus-visible {
  outline: 2px solid var(--lumiverse-primary);
  outline-offset: 2px;
}

@container lws (max-width: 310px) {
  .lws-grid-2,
  .lws-preset-grid {
    grid-template-columns: 1fr;
  }

  .lws-stepper-row {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .lws-tabs {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 768px), (pointer: coarse) {
  .lws-input,
  .lws-textarea,
  .lws-select {
    font-size: 16px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .lws-root * {
    transition: none !important;
  }
}

html[data-rendering-mode="efficiency"] .lws-tabs {
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
`;
