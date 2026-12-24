export const STUDIO_DRAWER_CSS = `
/* ── LumiWeather Studio — Bespoke Atmospheric Surface ── */

.lws-root {
  box-sizing: border-box;
  container: lws / inline-size;
  width: 100%;
  padding: 0 2px 24px;
  color: var(--lumiverse-text);
  font-family: var(--lumiverse-font-family, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif);
  font-size: calc(13px * var(--lumiverse-font-scale, 1));
  line-height: 1.48;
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
  gap: 14px;
  max-width: 720px;
  margin: 0 auto;
}

.lws-fallback-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 4px 0 2px;
}

.lws-fallback-title {
  margin: 0;
  font-size: calc(16px * var(--lumiverse-font-scale, 1));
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
  border-radius: var(--lumiverse-radius, 8px);
  border-left: 3px solid var(--lumiverse-primary);
  background: color-mix(in srgb, var(--lumiverse-primary) 10%, var(--lumiverse-surface-raised, var(--lumiverse-bg-elevated)));
  color: var(--lumiverse-text);
  font-size: calc(12px * var(--lumiverse-font-scale, 1));
  line-height: 1.42;
  overflow-wrap: anywhere;
}

.lws-notice[data-tone="error"] {
  border-left-color: var(--lumiverse-danger);
  background: color-mix(in srgb, var(--lumiverse-danger) 12%, var(--lumiverse-surface-raised, var(--lumiverse-bg-elevated)));
}

.lws-notice[data-tone="warning"] {
  border-left-color: var(--lumiverse-warning);
  background: color-mix(in srgb, var(--lumiverse-warning) 11%, var(--lumiverse-surface-raised, var(--lumiverse-bg-elevated)));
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
  border: 0;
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

/* ── Flush Underline Navigation Rail ── */

.lws-tabs {
  position: sticky;
  top: 0;
  z-index: 6;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 2px;
  margin: 0 -2px;
  padding: 2px 2px 0;
  border-bottom: 1px solid color-mix(in srgb, var(--lumiverse-border) 75%, transparent);
  background: color-mix(in srgb, var(--lumiverse-surface, var(--lumiverse-bg)) 88%, transparent);
}

html[data-glass] .lws-tabs {
  background: color-mix(in srgb, var(--lcs-glass-bg, var(--lumiverse-surface)) 82%, transparent);
  backdrop-filter: blur(var(--lcs-glass-blur, 8px)) saturate(var(--lcs-liquid-saturation, 1)) var(--lcs-liquid-filter, );
  -webkit-backdrop-filter: blur(var(--lcs-glass-blur, 8px)) saturate(var(--lcs-liquid-saturation, 1)) var(--lcs-liquid-filter, );
}

.lws-tab {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
  height: 36px;
  padding: 0 4px 2px;
  border: 0;
  background: transparent;
  color: var(--lumiverse-text-muted);
  font: inherit;
  font-size: calc(12px * var(--lumiverse-font-scale, 1));
  font-weight: 550;
  cursor: pointer;
  transition: color var(--lumiverse-transition-fast, 150ms ease);
}

.lws-tab::after {
  content: "";
  position: absolute;
  left: 14%;
  right: 14%;
  bottom: -1px;
  height: 2px;
  border-radius: 2px 2px 0 0;
  background: var(--lumiverse-primary);
  transform: scaleX(0);
  opacity: 0;
  transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease;
}

.lws-tab:hover {
  color: var(--lumiverse-text);
}

.lws-tab[aria-selected="true"] {
  color: var(--lumiverse-text);
  font-weight: 650;
}

.lws-tab[aria-selected="true"]::after {
  transform: scaleX(1);
  opacity: 1;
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
  width: 5px;
  height: 5px;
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
  gap: 16px;
  align-content: start;
}

/* ── Atmospheric Stage (Live Sky Hero) ── */

.lws-stage {
  --stage-glow-a: color-mix(in srgb, var(--lumiverse-primary) 24%, transparent);
  --stage-glow-b: color-mix(in srgb, var(--lumiverse-primary) 10%, transparent);
  --stage-accent: var(--lumiverse-primary-text, var(--lumiverse-primary));
  position: relative;
  overflow: hidden;
  display: grid;
  gap: 12px;
  padding: 14px 15px 0;
  border-radius: var(--lumiverse-radius-xl, 16px);
  border: 1px solid color-mix(in srgb, var(--stage-accent) 20%, var(--lumiverse-border));
  background:
    radial-gradient(120% 90% at 88% -10%, var(--stage-glow-a), transparent 62%),
    radial-gradient(95% 80% at 6% 18%, var(--stage-glow-b), transparent 60%),
    linear-gradient(180deg, color-mix(in srgb, var(--lumiverse-surface-raised, var(--lumiverse-bg-elevated)) 92%, transparent), var(--lumiverse-surface-raised, var(--lumiverse-bg-elevated)));
  box-shadow: inset 0 1px 0 color-mix(in srgb, #fff 8%, transparent);
}

/* Palette & Phenomenon Atmospheric Washes (subtle, theme-safe for dark & light) */
.lws-stage[data-palette="day"] {
  --stage-glow-a: rgba(251, 191, 36, 0.22);
  --stage-glow-b: rgba(56, 189, 248, 0.16);
  --stage-accent: #f59e0b;
}
.lws-stage[data-palette="dawn"] {
  --stage-glow-a: rgba(251, 146, 60, 0.26);
  --stage-glow-b: rgba(244, 114, 182, 0.16);
  --stage-accent: #fb923c;
}
.lws-stage[data-palette="dusk"] {
  --stage-glow-a: rgba(249, 115, 22, 0.26);
  --stage-glow-b: rgba(139, 92, 246, 0.18);
  --stage-accent: #f97316;
}
.lws-stage[data-palette="night"] {
  --stage-glow-a: rgba(99, 102, 241, 0.24);
  --stage-glow-b: rgba(56, 189, 248, 0.12);
  --stage-accent: #818cf8;
}
.lws-stage[data-palette="storm"] {
  --stage-glow-a: rgba(100, 116, 139, 0.28);
  --stage-glow-b: rgba(99, 102, 241, 0.18);
  --stage-accent: #94a3b8;
}
.lws-stage[data-palette="mist"] {
  --stage-glow-a: rgba(148, 163, 184, 0.22);
  --stage-glow-b: rgba(103, 232, 249, 0.12);
  --stage-accent: #94a3b8;
}
.lws-stage[data-palette="snow"] {
  --stage-glow-a: rgba(186, 230, 253, 0.24);
  --stage-glow-b: rgba(147, 197, 253, 0.14);
  --stage-accent: #7dd3fc;
}
.lws-stage[data-palette="festival"] {
  --stage-glow-a: rgba(251, 191, 36, 0.28);
  --stage-glow-b: rgba(244, 63, 94, 0.2);
  --stage-accent: #fbbf24;
}
.lws-stage[data-palette="festival"][data-time-phase="day"] {
  --stage-glow-a: rgba(253, 224, 71, 0.26);
  --stage-glow-b: rgba(251, 146, 60, 0.18);
  --stage-accent: #f59e0b;
}
.lws-stage[data-palette="neon"] {
  --stage-glow-a: rgba(236, 72, 153, 0.28);
  --stage-glow-b: rgba(34, 211, 238, 0.22);
  --stage-accent: #f472b6;
}
.lws-stage[data-palette="golden-hour"] {
  --stage-glow-a: rgba(251, 191, 36, 0.3);
  --stage-glow-b: rgba(249, 115, 22, 0.2);
  --stage-accent: #fbbf24;
}
.lws-stage[data-palette="twilight"] {
  --stage-glow-a: rgba(167, 139, 250, 0.26);
  --stage-glow-b: rgba(232, 121, 249, 0.18);
  --stage-accent: #c084fc;
}
.lws-stage[data-palette="ethereal"] {
  --stage-glow-a: rgba(45, 212, 191, 0.26);
  --stage-glow-b: rgba(167, 139, 250, 0.2);
  --stage-accent: #2dd4bf;
}
.lws-stage[data-palette="noir"] {
  --stage-glow-a: rgba(148, 163, 184, 0.22);
  --stage-glow-b: rgba(71, 85, 105, 0.18);
  --stage-accent: #cbd5e1;
}

/* Spatial Exposure Studio Stage Themes */
.lws-stage[data-exposure="underwater"] {
  --stage-glow-a: rgba(34, 211, 238, 0.28);
  --stage-glow-b: rgba(14, 165, 233, 0.22);
  --stage-accent: #22d3ee;
}
.lws-stage[data-exposure="underwater"][data-time-phase="night"] {
  --stage-glow-a: rgba(45, 212, 191, 0.28);
  --stage-glow-b: rgba(59, 130, 246, 0.22);
  --stage-accent: #2dd4bf;
}
.lws-stage[data-exposure="space"] {
  --stage-glow-a: rgba(129, 140, 248, 0.28);
  --stage-glow-b: rgba(192, 132, 252, 0.22);
  --stage-accent: #818cf8;
}
.lws-stage[data-exposure="canopy"] {
  --stage-glow-a: rgba(74, 222, 128, 0.26);
  --stage-glow-b: rgba(250, 204, 21, 0.16);
  --stage-accent: #4ade80;
}
.lws-stage[data-exposure="canopy"][data-time-phase="night"] {
  --stage-glow-a: rgba(147, 197, 253, 0.24);
  --stage-glow-b: rgba(52, 211, 153, 0.16);
  --stage-accent: #93c5fd;
}
.lws-stage[data-exposure="underground"] {
  --stage-glow-a: rgba(103, 232, 249, 0.18);
  --stage-glow-b: rgba(100, 116, 139, 0.22);
  --stage-accent: #94a3b8;
}

/* Phenomenon Studio Stage Themes (all 30 phenomena) */
.lws-stage[data-phenomenon="aurora"] {
  --stage-glow-a: rgba(52, 211, 153, 0.26);
  --stage-glow-b: rgba(129, 140, 248, 0.2);
  --stage-accent: #34d399;
}
.lws-stage[data-phenomenon="blood-moon"] {
  --stage-glow-a: rgba(239, 68, 68, 0.26);
  --stage-glow-b: rgba(127, 29, 29, 0.2);
  --stage-accent: #f87171;
}
.lws-stage[data-phenomenon="blossoms"] {
  --stage-glow-a: rgba(244, 114, 182, 0.24);
  --stage-glow-b: rgba(251, 191, 36, 0.12);
  --stage-accent: #f472b6;
}
.lws-stage[data-phenomenon="embers"],
.lws-stage[data-phenomenon="autumn-leaves"],
.lws-stage[data-phenomenon="wildfire-haze"] {
  --stage-glow-a: rgba(249, 115, 22, 0.28);
  --stage-glow-b: rgba(234, 88, 12, 0.18);
  --stage-accent: #fb923c;
}
.lws-stage[data-phenomenon="ashfall"] {
  --stage-glow-a: rgba(148, 163, 184, 0.24);
  --stage-glow-b: rgba(100, 116, 139, 0.18);
  --stage-accent: #cbd5e1;
}
.lws-stage[data-phenomenon="fireflies"] {
  --stage-glow-a: rgba(190, 242, 100, 0.28);
  --stage-glow-b: rgba(74, 222, 128, 0.18);
  --stage-accent: #bef264;
}
.lws-stage[data-phenomenon="sandstorm"],
.lws-stage[data-phenomenon="whirlwind"] {
  --stage-glow-a: rgba(245, 158, 11, 0.26);
  --stage-glow-b: rgba(180, 83, 9, 0.2);
  --stage-accent: #f59e0b;
}
.lws-stage[data-phenomenon="meteor-shower"] {
  --stage-glow-a: rgba(96, 165, 250, 0.28);
  --stage-glow-b: rgba(129, 140, 248, 0.2);
  --stage-accent: #93c5fd;
}
.lws-stage[data-phenomenon="rainbow"] {
  --stage-glow-a: rgba(52, 211, 153, 0.24);
  --stage-glow-b: rgba(244, 114, 182, 0.18);
  --stage-accent: #34d399;
}
.lws-stage[data-phenomenon="eclipse"] {
  --stage-glow-a: rgba(251, 191, 36, 0.28);
  --stage-glow-b: rgba(30, 27, 75, 0.28);
  --stage-accent: #fbbf24;
}
.lws-stage[data-phenomenon="heat-haze"] {
  --stage-glow-a: rgba(251, 146, 60, 0.28);
  --stage-glow-b: rgba(250, 204, 21, 0.2);
  --stage-accent: #fb923c;
}
.lws-stage[data-phenomenon="hail"],
.lws-stage[data-phenomenon="diamond-dust"] {
  --stage-glow-a: rgba(186, 230, 253, 0.28);
  --stage-glow-b: rgba(56, 189, 248, 0.18);
  --stage-accent: #7dd3fc;
}
.lws-stage[data-phenomenon="fireworks"] {
  --stage-glow-a: rgba(251, 191, 36, 0.3);
  --stage-glow-b: rgba(244, 63, 94, 0.24);
  --stage-accent: #fbbf24;
}
.lws-stage[data-phenomenon="sky-lanterns"],
.lws-stage[data-phenomenon="festival-lights"] {
  --stage-glow-a: rgba(251, 146, 60, 0.3);
  --stage-glow-b: rgba(244, 63, 94, 0.2);
  --stage-accent: #fb923c;
}
.lws-stage[data-phenomenon="neon-haze"] {
  --stage-glow-a: rgba(236, 72, 153, 0.3);
  --stage-glow-b: rgba(34, 211, 238, 0.24);
  --stage-accent: #ec4899;
}
.lws-stage[data-phenomenon="confetti"] {
  --stage-glow-a: rgba(232, 121, 249, 0.28);
  --stage-glow-b: rgba(56, 189, 248, 0.22);
  --stage-accent: #e879f9;
}
.lws-stage[data-phenomenon="god-rays"] {
  --stage-glow-a: rgba(253, 224, 71, 0.28);
  --stage-glow-b: rgba(251, 191, 36, 0.18);
  --stage-accent: #fde047;
}
.lws-stage[data-phenomenon="god-rays"][data-time-phase="night"] {
  --stage-glow-a: rgba(147, 197, 253, 0.26);
  --stage-glow-b: rgba(129, 140, 248, 0.18);
  --stage-accent: #93c5fd;
}
.lws-stage[data-phenomenon="pollen"] {
  --stage-glow-a: rgba(250, 204, 21, 0.26);
  --stage-glow-b: rgba(163, 230, 53, 0.18);
  --stage-accent: #facc15;
}
.lws-stage[data-phenomenon="leaf-canopy"] {
  --stage-glow-a: rgba(74, 222, 128, 0.26);
  --stage-glow-b: rgba(250, 204, 21, 0.16);
  --stage-accent: #4ade80;
}
.lws-stage[data-phenomenon="monsoon"] {
  --stage-glow-a: rgba(56, 189, 248, 0.26);
  --stage-glow-b: rgba(51, 65, 85, 0.26);
  --stage-accent: #38bdf8;
}
.lws-stage[data-phenomenon="will-o-wisps"] {
  --stage-glow-a: rgba(45, 212, 191, 0.28);
  --stage-glow-b: rgba(168, 85, 247, 0.22);
  --stage-accent: #2dd4bf;
}
.lws-stage[data-phenomenon="arcane-aether"] {
  --stage-glow-a: rgba(168, 85, 247, 0.3);
  --stage-glow-b: rgba(56, 189, 248, 0.22);
  --stage-accent: #c084fc;
}
.lws-stage[data-phenomenon="spores"] {
  --stage-glow-a: rgba(52, 211, 153, 0.28);
  --stage-glow-b: rgba(45, 212, 191, 0.2);
  --stage-accent: #34d399;
}
.lws-stage[data-phenomenon="cosmic-nebula"] {
  --stage-glow-a: rgba(192, 132, 252, 0.3);
  --stage-glow-b: rgba(34, 211, 238, 0.22);
  --stage-accent: #c084fc;
}
.lws-stage[data-phenomenon="acid-rain"] {
  --stage-glow-a: rgba(16, 185, 129, 0.28);
  --stage-glow-b: rgba(34, 211, 238, 0.2);
  --stage-accent: #34d399;
}

.lws-stage-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.lws-stage-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: calc(11px * var(--lumiverse-font-scale, 1));
  font-weight: 550;
  color: var(--lumiverse-text-muted);
  min-width: 0;
}

.lws-stage-dot {
  width: 6px;
  height: 6px;
  flex: none;
  border-radius: 50%;
  background: var(--lumiverse-text-muted);
}

.lws-stage-status[data-tone="success"] .lws-stage-dot {
  background: var(--lumiverse-success);
  box-shadow: 0 0 8px color-mix(in srgb, var(--lumiverse-success) 65%, transparent);
}

.lws-stage-status[data-tone="warning"] .lws-stage-dot {
  background: var(--lumiverse-warning);
}

.lws-stage-tools {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex: none;
}

.lws-ghost-tool {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 8px;
  border: 0;
  border-radius: 999px;
  background: color-mix(in srgb, var(--lumiverse-fill-subtle) 80%, transparent);
  color: var(--lumiverse-text-muted);
  font: inherit;
  font-size: calc(11px * var(--lumiverse-font-scale, 1));
  font-weight: 600;
  cursor: pointer;
  transition: background var(--lumiverse-transition-fast, 150ms ease), color var(--lumiverse-transition-fast, 150ms ease);
}

.lws-ghost-tool:hover:not(:disabled) {
  background: var(--lumiverse-fill-hover);
  color: var(--lumiverse-text);
}

.lws-ghost-tool[data-active="true"] {
  background: color-mix(in srgb, var(--lumiverse-warning) 18%, transparent);
  color: var(--lumiverse-warning);
}

.lws-ghost-tool:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

.lws-ghost-tool svg {
  width: 12px;
  height: 12px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.lws-stage-hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.lws-stage-main {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 0;
  flex: 1 1 auto;
}

.lws-stage-icon {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  flex: none;
  border-radius: 13px;
  background: color-mix(in srgb, var(--stage-accent) 16%, transparent);
  color: var(--stage-accent);
}

.lws-stage-icon svg {
  width: 25px;
  height: 25px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.lws-stage-copy {
  min-width: 0;
  display: grid;
  gap: 2px;
}

.lws-stage-location {
  font-size: calc(15.5px * var(--lumiverse-font-scale, 1));
  font-weight: 680;
  letter-spacing: -0.02em;
  color: var(--lumiverse-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lws-stage-sub {
  font-size: calc(12px * var(--lumiverse-font-scale, 1));
  color: var(--lumiverse-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lws-stage-temp {
  flex: none;
  font-size: calc(30px * var(--lumiverse-font-scale, 1));
  font-weight: 650;
  line-height: 1;
  letter-spacing: -0.04em;
  color: var(--lumiverse-text);
  font-variant-numeric: tabular-nums;
}

.lws-stage-summary {
  margin: 0;
  font-size: calc(12.5px * var(--lumiverse-font-scale, 1));
  line-height: 1.48;
  color: color-mix(in srgb, var(--lumiverse-text) 88%, var(--lumiverse-text-muted));
}

/* Live Solar Horizon Arc */
.lws-solar-wrap {
  display: grid;
  gap: 6px;
  padding-top: 2px;
}

.lws-solar-arc {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: end;
  gap: 8px;
}

.lws-solar-end {
  display: grid;
  gap: 1px;
  font-size: calc(10.5px * var(--lumiverse-font-scale, 1));
  color: var(--lumiverse-text-muted);
  font-variant-numeric: tabular-nums;
}

.lws-solar-end strong {
  font-weight: 600;
  color: var(--lumiverse-text);
}

.lws-solar-end--right {
  text-align: right;
}

.lws-solar-svg {
  width: 100%;
  height: 36px;
  display: block;
  overflow: visible;
}

/* Borderless Telemetry Strip (no pill borders!) */
.lws-telemetry {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
  font-size: calc(11.5px * var(--lumiverse-font-scale, 1));
  color: var(--lumiverse-text-muted);
  padding-bottom: 12px;
}

.lws-telemetry-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.lws-telemetry-item + .lws-telemetry-item::before {
  content: "·";
  margin-right: 6px;
  opacity: 0.45;
}

/* Integrated Flush 3-Day Forecast Rail */
.lws-forecast-rail {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin: 0 -15px;
  border-top: 1px solid color-mix(in srgb, var(--lumiverse-border) 65%, transparent);
  background: color-mix(in srgb, var(--lumiverse-fill-subtle) 55%, transparent);
}

.lws-forecast-col {
  appearance: none;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 9px 6px;
  border: 0;
  background: transparent;
  color: var(--lumiverse-text);
  font: inherit;
  font-size: calc(11.5px * var(--lumiverse-font-scale, 1));
  cursor: pointer;
  transition: background var(--lumiverse-transition-fast, 150ms ease);
}

.lws-forecast-col + .lws-forecast-col {
  border-left: 1px solid color-mix(in srgb, var(--lumiverse-border) 55%, transparent);
}

.lws-forecast-col:hover:not(:disabled) {
  background: var(--lumiverse-fill-hover);
}

.lws-forecast-col:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.lws-forecast-icon {
  display: inline-flex;
  width: 15px;
  height: 15px;
  color: var(--stage-accent);
}

.lws-forecast-icon svg {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.9;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.lws-forecast-date {
  color: var(--lumiverse-text-muted);
  font-variant-numeric: tabular-nums;
}

.lws-forecast-temp {
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

/* ── Prominent Manual Lock / Resume Story Sync Banner ── */

.lws-manual-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px 8px 12px;
  border-radius: var(--lumiverse-radius-md, 10px);
  border: 1px solid color-mix(in srgb, var(--lumiverse-warning) 32%, var(--lumiverse-border));
  background: color-mix(in srgb, var(--lumiverse-warning) 10%, var(--lumiverse-surface-raised, var(--lumiverse-bg-elevated)));
}

.lws-manual-banner-copy {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: calc(12px * var(--lumiverse-font-scale, 1));
  font-weight: 600;
  color: var(--lumiverse-text);
  min-width: 0;
}

.lws-manual-banner-dot {
  width: 6px;
  height: 6px;
  flex: none;
  border-radius: 50%;
  background: var(--lumiverse-warning);
  box-shadow: 0 0 8px color-mix(in srgb, var(--lumiverse-warning) 60%, transparent);
}

.lws-manual-resume-btn {
  flex: none;
  background: color-mix(in srgb, var(--lumiverse-warning) 20%, transparent);
  color: var(--lumiverse-warning);
}

.lws-manual-resume-btn:hover:not(:disabled) {
  background: color-mix(in srgb, var(--lumiverse-warning) 30%, transparent);
}

/* ── Unified Flush Time-Scrub Track ── */

.lws-timebar {
  display: grid;
  grid-template-columns: 30px repeat(5, minmax(0, 1fr));
  align-items: stretch;
  border-radius: var(--lumiverse-radius-md, 10px);
  background: var(--lumiverse-fill-subtle);
  border: 1px solid color-mix(in srgb, var(--lumiverse-border) 75%, transparent);
  overflow: hidden;
}

.lws-timebar-icon {
  display: grid;
  place-items: center;
  color: var(--lumiverse-text-muted);
}

.lws-timebar-icon svg {
  width: 13px;
  height: 13px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.9;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.lws-timebar-btn {
  appearance: none;
  height: 31px;
  padding: 0 4px;
  border: 0;
  border-left: 1px solid color-mix(in srgb, var(--lumiverse-border) 55%, transparent);
  background: transparent;
  color: var(--lumiverse-text);
  font: inherit;
  font-size: calc(11.5px * var(--lumiverse-font-scale, 1));
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: background var(--lumiverse-transition-fast, 150ms ease), color var(--lumiverse-transition-fast, 150ms ease);
}

.lws-timebar-btn:hover:not(:disabled) {
  background: var(--lumiverse-fill-hover);
  color: var(--lumiverse-primary-text);
}

.lws-timebar-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* ── Compact Atmospheric Preset Palette ── */

.lws-section-block {
  display: grid;
  gap: 10px;
}

.lws-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.lws-section-title {
  margin: 0;
  font-size: calc(11.5px * var(--lumiverse-font-scale, 1));
  font-weight: 650;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--lumiverse-text-muted);
}

.lws-filter-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.lws-filter-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  white-space: nowrap;
  height: 24px;
  padding: 0 9px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--lumiverse-text-muted);
  font: inherit;
  font-size: calc(11px * var(--lumiverse-font-scale, 1));
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  transition: background var(--lumiverse-transition-fast, 150ms ease), color var(--lumiverse-transition-fast, 150ms ease);
}

.lws-filter-btn:hover {
  color: var(--lumiverse-text);
}

.lws-filter-btn[aria-pressed="true"] {
  background: var(--lumiverse-primary-soft);
  color: var(--lumiverse-primary-text);
}

.lws-preset-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}

.lws-preset {
  --preset-tint: var(--lumiverse-primary);
  appearance: none;
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 9px 10px;
  text-align: left;
  border: 1px solid transparent;
  border-radius: var(--lumiverse-radius-md, 10px);
  background:
    radial-gradient(85% 110% at 0% 0%, color-mix(in srgb, var(--preset-tint) 16%, transparent), transparent 72%),
    var(--lumiverse-surface-raised, var(--lumiverse-bg-elevated));
  color: var(--lumiverse-text);
  font: inherit;
  cursor: pointer;
  transition: transform 140ms ease, border-color 140ms ease, background 160ms ease, box-shadow 160ms ease;
}

.lws-preset:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--preset-tint) 42%, var(--lumiverse-border));
  background:
    radial-gradient(95% 120% at 0% 0%, color-mix(in srgb, var(--preset-tint) 24%, transparent), transparent 75%),
    var(--lumiverse-surface-hover, var(--lumiverse-bg-hover));
}

.lws-preset[data-active="true"] {
  border-color: var(--lumiverse-primary);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--lumiverse-primary) 35%, transparent);
}

.lws-preset:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.lws-preset-icon {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  flex: none;
  border-radius: 8px;
  background: color-mix(in srgb, var(--preset-tint) 16%, transparent);
  color: var(--preset-tint);
}

.lws-preset-icon svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.9;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.lws-preset-text {
  min-width: 0;
  display: grid;
  gap: 1px;
}

.lws-preset-label {
  font-size: calc(12.5px * var(--lumiverse-font-scale, 1));
  font-weight: 600;
  color: var(--lumiverse-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lws-preset-meta {
  font-size: calc(11px * var(--lumiverse-font-scale, 1));
  color: var(--lumiverse-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ── Open Sections & Clean Disclosures (Zero Box-in-Box Clutter) ── */

.lws-divider-section {
  display: grid;
  gap: 12px;
  padding-top: 14px;
  border-top: 1px solid color-mix(in srgb, var(--lumiverse-border) 65%, transparent);
}

.lws-divider-section:first-child {
  padding-top: 0;
  border-top: 0;
}

.lws-disclosure {
  border-top: 1px solid color-mix(in srgb, var(--lumiverse-border) 65%, transparent);
}

.lws-disclosure > summary {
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

.lws-disclosure > summary::-webkit-details-marker {
  display: none;
}

.lws-disclosure > summary::after {
  content: "";
  width: 6px;
  height: 6px;
  margin-left: 4px;
  flex: none;
  border-right: 1.5px solid var(--lumiverse-text-muted);
  border-bottom: 1.5px solid var(--lumiverse-text-muted);
  transform: rotate(45deg) translateY(-2px);
  transition: transform var(--lumiverse-transition-fast, 150ms ease);
}

.lws-disclosure[open] > summary::after {
  transform: rotate(225deg) translate(-2px, -1px);
}

.lws-summary-meta {
  margin-left: auto;
  font-size: calc(11px * var(--lumiverse-font-scale, 1));
  font-weight: 550;
  color: var(--lumiverse-text-muted);
}

.lws-summary-meta[data-tone="warning"] {
  color: var(--lumiverse-warning);
}

.lws-summary-meta[data-tone="primary"] {
  color: var(--lumiverse-primary-text);
}

.lws-disclosure-body {
  display: grid;
  gap: 12px;
  padding-bottom: 12px;
}

/* ── Soundscape Deck & Animated Equalizer ── */

.lws-deck {
  display: grid;
  gap: 13px;
  padding: 14px;
  border-radius: var(--lumiverse-radius-lg, 12px);
  background: var(--lumiverse-surface-raised, var(--lumiverse-bg-elevated));
  border: 1px solid color-mix(in srgb, var(--lumiverse-border) 75%, transparent);
}

.lws-deck-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.lws-deck-title-group {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}

.lws-eq {
  display: inline-flex;
  align-items: flex-end;
  gap: 2px;
  width: 14px;
  height: 14px;
  flex: none;
}

.lws-eq span {
  width: 3px;
  border-radius: 2px;
  background: var(--lumiverse-text-dim, var(--lumiverse-text-muted));
  height: 4px;
  transition: background 180ms ease;
}

.lws-eq[data-active="true"] span {
  background: var(--lumiverse-success);
  animation: lws-eq-bounce 1.1s ease-in-out infinite;
}

.lws-eq[data-active="true"] span:nth-child(2) {
  animation-delay: 0.22s;
}

.lws-eq[data-active="true"] span:nth-child(3) {
  animation-delay: 0.44s;
}

@keyframes lws-eq-bounce {
  0%, 100% { height: 4px; }
  50% { height: 13px; }
}

.lws-deck-title {
  margin: 0;
  font-size: calc(13.5px * var(--lumiverse-font-scale, 1));
  font-weight: 650;
  color: var(--lumiverse-text);
}

.lws-deck-sub {
  font-size: calc(11.5px * var(--lumiverse-font-scale, 1));
  color: var(--lumiverse-text-muted);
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
  border-radius: 6px;
  background: var(--lumiverse-fill-subtle);
  color: var(--lumiverse-text-muted);
  font-size: calc(11px * var(--lumiverse-font-scale, 1));
  font-weight: 550;
}

.lws-layer-chip[data-kind="weather"] {
  background: var(--lumiverse-primary-soft);
  color: var(--lumiverse-primary-text);
}

.lws-layer-chip[data-kind="biome"] {
  background: color-mix(in srgb, var(--lumiverse-success) 14%, transparent);
  color: var(--lumiverse-success);
}

.lws-layer-chip[data-kind="phenomenon"] {
  background: color-mix(in srgb, var(--lumiverse-warning) 14%, transparent);
  color: var(--lumiverse-warning);
}

.lws-layer-chip[data-kind="custom"] {
  background: color-mix(in srgb, var(--lumiverse-primary) 18%, transparent);
  color: var(--lumiverse-primary-text);
}

.lws-dropzone {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-radius: var(--lumiverse-radius, 8px);
  border: 1px dashed color-mix(in srgb, var(--lumiverse-border-hover, var(--lumiverse-border)) 90%, transparent);
  background: color-mix(in srgb, var(--lumiverse-fill-subtle) 65%, transparent);
}

.lws-dropzone-copy {
  min-width: 0;
  display: grid;
  gap: 1px;
}

.lws-dropzone-title {
  font-size: calc(12px * var(--lumiverse-font-scale, 1));
  font-weight: 600;
  color: var(--lumiverse-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ── Tracking Visual Mode Selector ── */

.lws-mode-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.lws-mode-card {
  appearance: none;
  display: grid;
  align-content: start;
  gap: 4px;
  padding: 11px 12px;
  text-align: left;
  border: 1px solid color-mix(in srgb, var(--lumiverse-border) 75%, transparent);
  border-radius: var(--lumiverse-radius-md, 10px);
  background: var(--lumiverse-surface-raised, var(--lumiverse-bg-elevated));
  color: var(--lumiverse-text);
  font: inherit;
  cursor: pointer;
  transition: border-color 150ms ease, background 150ms ease;
}

.lws-mode-card:hover {
  background: var(--lumiverse-surface-hover, var(--lumiverse-bg-hover));
}

.lws-mode-card[aria-pressed="true"] {
  border-color: var(--lumiverse-primary);
  background: color-mix(in srgb, var(--lumiverse-primary) 10%, var(--lumiverse-surface-raised, var(--lumiverse-bg-elevated)));
}

.lws-mode-card-title {
  font-size: calc(12.5px * var(--lumiverse-font-scale, 1));
  font-weight: 650;
  color: var(--lumiverse-text);
}

.lws-mode-card-sub {
  font-size: calc(11px * var(--lumiverse-font-scale, 1));
  line-height: 1.38;
  color: var(--lumiverse-text-muted);
}

/* ── Celestial Preview Strip (World Tab) ── */

.lws-celestial-strip {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  padding: 11px 12px;
  border-radius: var(--lumiverse-radius-md, 10px);
  background: var(--lumiverse-surface-raised, var(--lumiverse-bg-elevated));
}

.lws-celestial-cell {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.lws-celestial-k {
  font-size: calc(10px * var(--lumiverse-font-scale, 1));
  font-weight: 650;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--lumiverse-text-dim, var(--lumiverse-text-muted));
}

.lws-celestial-v {
  font-size: calc(12px * var(--lumiverse-font-scale, 1));
  font-weight: 600;
  color: var(--lumiverse-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ── Rows, Fields, Inputs & Controls ── */

.lws-stack {
  display: grid;
  gap: 11px;
}

.lws-switch-list {
  display: grid;
}

.lws-switch-list > .lws-row + .lws-row {
  border-top: 1px solid color-mix(in srgb, var(--lumiverse-border) 48%, transparent);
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
  min-height: 36px;
  padding: 4px 0;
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
  line-height: 1.44;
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
  border: 1px solid color-mix(in srgb, var(--lumiverse-border) 85%, transparent);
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
  opacity: 0.48;
  cursor: not-allowed;
}

.lws-textarea {
  min-height: 66px;
  resize: vertical;
  line-height: 1.45;
}

/* Fallback switch / slider */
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
  background: var(--lumiverse-fill-medium, var(--lumiverse-fill));
  transition: background var(--lumiverse-transition-fast, 150ms ease);
}

.lws-fallback-switch-track::after {
  content: "";
  position: absolute;
  top: 3px;
  left: 3px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--lumiverse-text);
  transition: transform var(--lumiverse-transition-fast, 150ms ease);
}

.lws-fallback-switch input:checked + .lws-fallback-switch-track {
  background: var(--lumiverse-primary);
}

.lws-fallback-switch input:checked + .lws-fallback-switch-track::after {
  transform: translateX(14px);
  background: var(--lumiverse-primary-contrast, #fff);
}

.lws-fallback-slider {
  display: grid;
  gap: 4px;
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

/* ── Buttons (Solid Primary CTA + Clean Borderless Secondary) ── */

.lws-btn-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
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
  padding: 6px 13px;
  border: 0;
  border-radius: var(--lumiverse-radius, 8px);
  background: var(--lumiverse-fill-subtle);
  color: var(--lumiverse-text);
  font: inherit;
  font-size: calc(12px * var(--lumiverse-font-scale, 1));
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: background var(--lumiverse-transition-fast, 150ms ease), color var(--lumiverse-transition-fast, 150ms ease), opacity var(--lumiverse-transition-fast, 150ms ease);
}

.lws-btn:hover:not(:disabled) {
  background: var(--lumiverse-fill-hover);
}

.lws-btn-primary {
  background: var(--lumiverse-primary);
  color: var(--lumiverse-primary-contrast, #fff);
}

.lws-btn-primary:hover:not(:disabled) {
  background: var(--lumiverse-primary-hover, var(--lumiverse-primary));
}

.lws-btn-danger {
  background: color-mix(in srgb, var(--lumiverse-danger) 14%, transparent);
  color: var(--lumiverse-danger);
}

.lws-btn-danger:hover:not(:disabled) {
  background: color-mix(in srgb, var(--lumiverse-danger) 22%, transparent);
}

.lws-btn-ghost {
  background: transparent;
  color: var(--lumiverse-text-muted);
}

.lws-btn-ghost:hover:not(:disabled) {
  background: var(--lumiverse-fill-subtle);
  color: var(--lumiverse-text);
}

.lws-btn-sm {
  min-height: 28px;
  padding: 4px 10px;
  font-size: calc(11.5px * var(--lumiverse-font-scale, 1));
  border-radius: var(--lumiverse-radius-sm, 6px);
}

.lws-btn:disabled {
  opacity: 0.44;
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
  opacity: 0.44;
  cursor: not-allowed;
}

/* ── Code Snippets & Copy Chips ── */

.lws-code-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 9px;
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
  padding: 4px 8px;
  border: 0;
  border-radius: 6px;
  background: var(--lumiverse-fill-subtle);
  color: var(--lumiverse-text-muted);
  font-family: var(--lumiverse-font-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: calc(10.5px * var(--lumiverse-font-scale, 1));
  cursor: pointer;
  transition: background var(--lumiverse-transition-fast, 150ms ease), color var(--lumiverse-transition-fast, 150ms ease);
}

.lws-macro-chip:hover {
  background: var(--lumiverse-fill-hover);
  color: var(--lumiverse-text);
}

.lws-macro-chip[data-copied="true"] {
  background: color-mix(in srgb, var(--lumiverse-success) 16%, transparent);
  color: var(--lumiverse-success);
}

/* ── Location Memory & Vertical Almanac Timeline ── */

.lws-chip-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.lws-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 9px;
  border-radius: 8px;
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

.lws-timeline {
  position: relative;
  display: grid;
  gap: 2px;
  max-height: 280px;
  overflow-y: auto;
  padding-right: 2px;
}

.lws-timeline::before {
  content: "";
  position: absolute;
  left: 11px;
  top: 16px;
  bottom: 16px;
  width: 1px;
  background: color-mix(in srgb, var(--lumiverse-border) 80%, transparent);
}

.lws-almanac-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 6px 7px 0;
  border-radius: var(--lumiverse-radius, 8px);
  transition: background var(--lumiverse-transition-fast, 150ms ease);
}

.lws-almanac-row:hover {
  background: color-mix(in srgb, var(--lumiverse-fill-subtle) 75%, transparent);
}

.lws-almanac-node {
  position: relative;
  z-index: 1;
  display: inline-grid;
  place-items: center;
  width: 23px;
  height: 23px;
  flex: none;
  border-radius: 50%;
  background: var(--lumiverse-surface-raised, var(--lumiverse-bg-elevated));
  border: 1px solid color-mix(in srgb, var(--lumiverse-border) 85%, transparent);
  color: var(--lumiverse-primary-text);
}

.lws-almanac-node svg {
  width: 12px;
  height: 12px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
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

.lws-badge-inline {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--lumiverse-fill-subtle);
  color: var(--lumiverse-text-muted);
  font-size: calc(10.5px * var(--lumiverse-font-scale, 1));
  font-weight: 600;
  white-space: nowrap;
}

.lws-badge-inline[data-tone="warning"] {
  background: color-mix(in srgb, var(--lumiverse-warning) 16%, transparent);
  color: var(--lumiverse-warning);
}

.lws-badge-inline[data-tone="success"] {
  background: color-mix(in srgb, var(--lumiverse-success) 14%, transparent);
  color: var(--lumiverse-success);
}

.lws-badge-inline[data-tone="primary"] {
  background: var(--lumiverse-primary-soft);
  color: var(--lumiverse-primary-text);
}

.lws-badge-inline[data-tone="error"] {
  background: color-mix(in srgb, var(--lumiverse-danger) 15%, transparent);
  color: var(--lumiverse-danger);
}

/* ── Focus, Container Queries, Touch & Motion Hygiene ── */

.lws-root :is(button, input, select, textarea, summary):focus-visible {
  outline: 2px solid var(--lumiverse-primary);
  outline-offset: 2px;
}

@container lws (max-width: 310px) {
  .lws-grid-2,
  .lws-preset-grid,
  .lws-mode-grid,
  .lws-celestial-strip {
    grid-template-columns: 1fr;
  }

  .lws-timebar {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .lws-timebar-icon {
    display: none;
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
  .lws-root *,
  .lws-eq[data-active="true"] span {
    animation: none !important;
    transition: none !important;
  }
}

html[data-rendering-mode="efficiency"] .lws-tabs {
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}

html[data-rendering-mode="efficiency"] .lws-eq[data-active="true"] span {
  animation: none !important;
}
`;
