import { STUDIO_DRAWER_CSS } from "./studio-styles";

export const WEATHER_HUD_CSS = `${STUDIO_DRAWER_CSS}
.weather-hud-select {
  width: 100%;
  box-sizing: border-box;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--lumiverse-border) 92%, transparent);
  background: color-mix(in srgb, var(--lumiverse-fill) 92%, transparent);
  color: var(--lumiverse-text);
  font-size: 12px;
}

.weather-hud-control:disabled,
.weather-hud-chip:disabled,
.weather-hud-preset:disabled {
  cursor: not-allowed;
  opacity: 0.48;
  transform: none;
}

.weather-hud-range {
  width: 100%;
}

.weather-hud-widget {
  --weather-hud-shell-top: #16273d;
  --weather-hud-shell-mid: #17314f;
  --weather-hud-shell-bottom: #101d31;
  --weather-hud-aura-primary: rgba(255, 218, 162, 0.22);
  --weather-hud-aura-secondary: rgba(116, 164, 255, 0.18);
  --weather-hud-aura-soft: rgba(255, 255, 255, 0.07);
  --weather-hud-line: rgba(255, 255, 255, 0.14);
  --weather-hud-surface: rgba(255, 255, 255, 0.08);
  --weather-hud-surface-strong: rgba(255, 255, 255, 0.12);
  --weather-hud-surface-active: rgba(103, 145, 220, 0.3);
  --weather-hud-shadow: rgba(3, 10, 23, 0.38);
  --weather-hud-text-soft: rgba(234, 241, 255, 0.76);
  --weather-hud-text-muted: rgba(222, 231, 247, 0.62);
  --weather-hud-accent: #9dc0ff;
  --weather-hud-icon-bg: rgba(255, 255, 255, 0.11);
  --weather-hud-icon-color: #fff1c7;
  --weather-hud-scene-intensity: 1;
  position: relative;
  width: 100%;
  height: 100%;
  display: grid;
  align-content: start;
  gap: 12px;
  padding: 13px 13px 15px;
  box-sizing: border-box;
  border-radius: 20px;
  color: #f5f8ff;
  overflow: hidden;
  background:
    var(--weather-hud-phenomenon-overlay, linear-gradient(transparent, transparent)),
    radial-gradient(circle at 84% 16%, var(--weather-hud-aura-primary), transparent 30%),
    radial-gradient(circle at 18% 112%, var(--weather-hud-aura-secondary), transparent 44%),
    linear-gradient(162deg, var(--weather-hud-shell-top) 0%, var(--weather-hud-shell-mid) 48%, var(--weather-hud-shell-bottom) 100%);
  border: 1px solid var(--weather-hud-line);
  box-shadow:
    0 22px 46px var(--weather-hud-shadow),
    inset 0 1px 0 rgba(255, 255, 255, 0.04);
}

.weather-hud-widget[data-presentation="mobile-launcher"] {
  width: 40px;
  height: 40px;
  display: block;
  padding: 0;
  border-radius: 12px;
  overflow: hidden;
  touch-action: none;
}

.weather-hud-widget[data-presentation="mobile-launcher"] > .weather-hud-header,
.weather-hud-widget[data-presentation="mobile-launcher"] > .weather-hud-body {
  display: none;
}

.weather-hud-launcher {
  appearance: none;
  position: relative;
  z-index: 1;
  width: 40px;
  height: 40px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  border-radius: 12px;
  background: transparent;
  color: var(--weather-hud-icon-color);
  cursor: grab;
  touch-action: none;
}

.weather-hud-launcher:active {
  cursor: grabbing;
}

.weather-hud-launcher:focus-visible {
  outline: 2px solid var(--lumiverse-primary, var(--weather-hud-accent));
  outline-offset: -3px;
}

.weather-hud-launcher-icon,
.weather-hud-launcher-icon svg {
  width: 24px;
  height: 24px;
  display: block;
}

.weather-hud-launcher-icon svg {
  overflow: visible;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
  stroke-linecap: round;
  stroke-linejoin: round;
  filter: drop-shadow(0 1px 3px rgba(1, 8, 18, 0.48));
}

.weather-hud-launcher-icon .weather-hud-icon-solid {
  fill: currentColor;
  stroke: none;
}

.weather-hud-widget[data-presentation="mobile-panel"] {
  width: 100%;
  height: 100%;
  min-height: 0;
  align-content: start;
  gap: 14px;
  padding-top: max(16px, env(safe-area-inset-top));
  padding-right: max(14px, env(safe-area-inset-right));
  padding-bottom: calc(16px + max(env(safe-area-inset-bottom), var(--weather-keyboard-inset-bottom, 0px)));
  padding-left: max(14px, env(safe-area-inset-left));
  border-radius: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;
  user-select: auto;
}

.weather-hud-widget[data-presentation="mobile-panel"] > .weather-hud-header,
.weather-hud-widget[data-presentation="mobile-panel"] > .weather-hud-body,
.weather-hud-widget[data-presentation="mobile-panel"] > .weather-hud-drawer {
  width: min(100%, 560px);
  margin-inline: auto;
}

.weather-hud-widget[data-presentation="mobile-panel"] .weather-hud-control,
.weather-hud-widget[data-presentation="mobile-panel"] .weather-hud-chip,
.weather-hud-widget[data-presentation="mobile-panel"] .weather-hud-preset,
.weather-hud-widget[data-presentation="mobile-panel"] .weather-hud-select {
  min-height: 44px;
}

.weather-hud-widget[data-presentation="mobile-panel"] .weather-hud-gear {
  width: 44px;
  height: 44px;
}

.weather-hud-widget[data-presentation="mobile-panel"] .weather-hud-range {
  min-height: 44px;
}

.weather-hud-widget::before {
  content: "";
  position: absolute;
  inset: 0;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.08), transparent 34%),
    radial-gradient(circle at 18% 20%, var(--weather-hud-aura-soft), transparent 26%),
    linear-gradient(120deg, transparent 28%, rgba(255, 255, 255, 0.05) 45%, transparent 60%);
  pointer-events: none;
}

.weather-hud-widget::after {
  content: "";
  position: absolute;
  inset: auto -18% -44% 18%;
  height: 78%;
  background: radial-gradient(
    ellipse at center,
    color-mix(in srgb, var(--weather-hud-aura-secondary) 78%, transparent) 0%,
    color-mix(in srgb, var(--weather-hud-aura-secondary) 32%, transparent) 38%,
    transparent 74%
  );
  /* Sun altitude (-90 midnight to +90 noon) softens the aura toward night. */
  opacity: calc((0.35 + 0.55 * (var(--weather-sun-altitude, 0) + 90) / 180) * var(--weather-hud-scene-intensity));
  pointer-events: none;
}

.weather-hud-widget[data-time-phase="dawn"] {
  --weather-hud-shell-top: #30324f;
  --weather-hud-shell-mid: #6b536d;
  --weather-hud-shell-bottom: #26394c;
  --weather-hud-aura-primary: rgba(255, 196, 139, 0.34);
  --weather-hud-aura-secondary: rgba(121, 187, 255, 0.24);
  --weather-hud-aura-soft: rgba(255, 221, 176, 0.1);
  --weather-hud-accent: #ffcf9d;
}

.weather-hud-widget[data-time-phase="day"] {
  --weather-hud-shell-top: #1d3550;
  --weather-hud-shell-mid: #295075;
  --weather-hud-shell-bottom: #17283f;
  --weather-hud-aura-primary: rgba(255, 228, 162, 0.28);
  --weather-hud-aura-secondary: rgba(120, 193, 255, 0.26);
  --weather-hud-aura-soft: rgba(207, 227, 255, 0.1);
  --weather-hud-accent: #9ed0ff;
}

.weather-hud-widget[data-time-phase="dusk"] {
  --weather-hud-shell-top: #382c4c;
  --weather-hud-shell-mid: #674967;
  --weather-hud-shell-bottom: #202641;
  --weather-hud-aura-primary: rgba(255, 176, 123, 0.28);
  --weather-hud-aura-secondary: rgba(139, 142, 255, 0.22);
  --weather-hud-aura-soft: rgba(255, 207, 161, 0.09);
  --weather-hud-accent: #ffb88d;
}

.weather-hud-widget[data-time-phase="night"] {
  --weather-hud-shell-top: #131d31;
  --weather-hud-shell-mid: #18253f;
  --weather-hud-shell-bottom: #0d1524;
  --weather-hud-aura-primary: rgba(138, 167, 255, 0.16);
  --weather-hud-aura-secondary: rgba(84, 123, 206, 0.18);
  --weather-hud-aura-soft: rgba(192, 214, 255, 0.06);
  --weather-hud-accent: #97b8ff;
}

.weather-hud-widget[data-condition="clear"] {
  --weather-hud-icon-bg: rgba(255, 248, 222, 0.12);
  --weather-hud-icon-color: #fff1b2;
}

.weather-hud-widget[data-condition="cloudy"] {
  --weather-hud-aura-primary: rgba(206, 221, 255, 0.16);
  --weather-hud-aura-secondary: rgba(102, 139, 190, 0.16);
  --weather-hud-icon-bg: rgba(228, 237, 255, 0.11);
  --weather-hud-icon-color: #eef4ff;
}

.weather-hud-widget[data-condition="rain"] {
  --weather-hud-shell-top: #17283d;
  --weather-hud-shell-mid: #20344d;
  --weather-hud-shell-bottom: #0e1624;
  --weather-hud-aura-primary: rgba(118, 155, 220, 0.16);
  --weather-hud-aura-secondary: rgba(88, 126, 174, 0.16);
  --weather-hud-aura-soft: rgba(188, 215, 255, 0.05);
  --weather-hud-accent: #8db9ff;
  --weather-hud-icon-bg: rgba(194, 220, 255, 0.12);
  --weather-hud-icon-color: #dfeeff;
}

.weather-hud-widget[data-condition="storm"] {
  --weather-hud-shell-top: #141b2d;
  --weather-hud-shell-mid: #1b2841;
  --weather-hud-shell-bottom: #0b111c;
  --weather-hud-aura-primary: rgba(123, 146, 255, 0.18);
  --weather-hud-aura-secondary: rgba(82, 108, 182, 0.2);
  --weather-hud-aura-soft: rgba(220, 230, 255, 0.05);
  --weather-hud-accent: #a7b9ff;
  --weather-hud-icon-bg: rgba(205, 215, 255, 0.1);
  --weather-hud-icon-color: #eef2ff;
}

.weather-hud-widget[data-condition="snow"] {
  --weather-hud-shell-top: #233244;
  --weather-hud-shell-mid: #324860;
  --weather-hud-shell-bottom: #182230;
  --weather-hud-aura-primary: rgba(225, 236, 255, 0.22);
  --weather-hud-aura-secondary: rgba(162, 203, 255, 0.18);
  --weather-hud-aura-soft: rgba(240, 246, 255, 0.09);
  --weather-hud-accent: #d9e9ff;
  --weather-hud-icon-bg: rgba(235, 243, 255, 0.14);
  --weather-hud-icon-color: #ffffff;
}

.weather-hud-widget[data-condition="fog"] {
  --weather-hud-shell-top: #23303e;
  --weather-hud-shell-mid: #314153;
  --weather-hud-shell-bottom: #1a2430;
  --weather-hud-aura-primary: rgba(214, 222, 232, 0.18);
  --weather-hud-aura-secondary: rgba(168, 184, 208, 0.15);
  --weather-hud-aura-soft: rgba(244, 246, 250, 0.06);
  --weather-hud-accent: #d5deeb;
  --weather-hud-icon-bg: rgba(232, 238, 245, 0.12);
  --weather-hud-icon-color: #f6f8fb;
}

.weather-hud-widget[data-source="manual"] {
  background:
    var(--weather-hud-phenomenon-overlay, linear-gradient(transparent, transparent)),
    radial-gradient(circle at 84% 16%, color-mix(in srgb, var(--weather-hud-aura-primary) 90%, rgba(198, 226, 255, 0.26)) 0%, transparent 30%),
    radial-gradient(circle at 18% 112%, var(--weather-hud-aura-secondary), transparent 44%),
    linear-gradient(162deg, color-mix(in srgb, var(--weather-hud-shell-top) 90%, rgba(24, 49, 87, 0.7)) 0%, var(--weather-hud-shell-mid) 48%, var(--weather-hud-shell-bottom) 100%);
  border-color: color-mix(in srgb, var(--weather-hud-accent) 34%, rgba(255, 255, 255, 0.16));
}

/* Phenomenon-specific UI themes and ambient overlays on the HUD card. */
.weather-hud-widget[data-phenomenon="aurora"] {
  --weather-hud-shell-top: color-mix(in srgb, #122d38 62%, #142238);
  --weather-hud-shell-mid: color-mix(in srgb, #1b434b 58%, #28244d);
  --weather-hud-shell-bottom: #0d1a2c;
  --weather-hud-aura-primary: rgba(96, 247, 198, 0.34);
  --weather-hud-aura-secondary: rgba(176, 124, 255, 0.3);
  --weather-hud-aura-soft: rgba(142, 255, 222, 0.13);
  --weather-hud-accent: #7df5d0;
  --weather-hud-icon-bg: rgba(125, 245, 208, 0.16);
  --weather-hud-icon-color: #c8ffee;
  --weather-hud-line: rgba(132, 245, 212, 0.24);
  --weather-hud-phenomenon-overlay:
    linear-gradient(122deg, transparent 12%, rgba(92, 245, 196, 0.16) 36%, rgba(168, 122, 255, 0.15) 64%, transparent 88%),
    radial-gradient(ellipse at 26% 0%, rgba(102, 250, 205, 0.22), transparent 52%);
}

.weather-hud-widget[data-phenomenon="blossoms"] {
  --weather-hud-shell-top: #34243c;
  --weather-hud-shell-mid: #4b314c;
  --weather-hud-shell-bottom: #1f192c;
  --weather-hud-aura-primary: rgba(255, 178, 214, 0.36);
  --weather-hud-aura-secondary: rgba(255, 212, 232, 0.24);
  --weather-hud-aura-soft: rgba(255, 224, 238, 0.14);
  --weather-hud-accent: #ffb5d6;
  --weather-hud-icon-bg: rgba(255, 192, 220, 0.17);
  --weather-hud-icon-color: #ffe3f0;
  --weather-hud-line: rgba(255, 196, 224, 0.24);
  --weather-hud-phenomenon-overlay:
    radial-gradient(ellipse 6px 4px at 18% 24%, rgba(255, 210, 230, 0.42) 0 60%, transparent 100%),
    radial-gradient(ellipse 7px 4px at 74% 18%, rgba(255, 184, 216, 0.38) 0 60%, transparent 100%),
    radial-gradient(ellipse 5px 3px at 62% 76%, rgba(255, 218, 235, 0.34) 0 60%, transparent 100%),
    radial-gradient(ellipse 6px 3.5px at 88% 64%, rgba(255, 176, 212, 0.32) 0 60%, transparent 100%),
    radial-gradient(circle at 82% 14%, rgba(255, 182, 216, 0.24), transparent 44%);
}

.weather-hud-widget[data-phenomenon="embers"] {
  --weather-hud-shell-top: #341d1c;
  --weather-hud-shell-mid: #4b261f;
  --weather-hud-shell-bottom: #1e1112;
  --weather-hud-aura-primary: rgba(255, 134, 62, 0.38);
  --weather-hud-aura-secondary: rgba(255, 82, 36, 0.28);
  --weather-hud-aura-soft: rgba(255, 196, 132, 0.13);
  --weather-hud-accent: #ff9d66;
  --weather-hud-icon-bg: rgba(255, 146, 78, 0.17);
  --weather-hud-icon-color: #ffd9b8;
  --weather-hud-line: rgba(255, 152, 92, 0.24);
  --weather-hud-phenomenon-overlay:
    radial-gradient(circle 2.2px at 22% 78%, rgba(255, 214, 142, 0.62) 0 55%, transparent 100%),
    radial-gradient(circle 1.8px at 68% 84%, rgba(255, 148, 72, 0.56) 0 55%, transparent 100%),
    radial-gradient(circle 2px at 84% 58%, rgba(255, 196, 118, 0.48) 0 55%, transparent 100%),
    radial-gradient(ellipse at 50% 108%, rgba(255, 106, 38, 0.32), transparent 56%);
}

.weather-hud-widget[data-phenomenon="ashfall"] {
  --weather-hud-shell-top: #262930;
  --weather-hud-shell-mid: #343842;
  --weather-hud-shell-bottom: #181a20;
  --weather-hud-aura-primary: rgba(204, 210, 222, 0.22);
  --weather-hud-aura-secondary: rgba(144, 152, 168, 0.2);
  --weather-hud-aura-soft: rgba(228, 232, 240, 0.09);
  --weather-hud-accent: #cbd2e0;
  --weather-hud-icon-bg: rgba(210, 216, 226, 0.13);
  --weather-hud-icon-color: #eef1f6;
  --weather-hud-line: rgba(206, 212, 224, 0.2);
  --weather-hud-phenomenon-overlay:
    radial-gradient(circle 1.8px at 28% 30%, rgba(226, 230, 238, 0.36) 0 60%, transparent 100%),
    radial-gradient(circle 1.5px at 72% 42%, rgba(204, 210, 220, 0.32) 0 60%, transparent 100%),
    radial-gradient(circle 1.8px at 54% 78%, rgba(218, 222, 232, 0.28) 0 60%, transparent 100%),
    linear-gradient(180deg, rgba(210, 215, 224, 0.1), transparent 46%);
}

.weather-hud-widget[data-phenomenon="fireflies"] {
  --weather-hud-shell-top: #172a28;
  --weather-hud-shell-mid: #203b32;
  --weather-hud-shell-bottom: #0f1c1b;
  --weather-hud-aura-primary: rgba(208, 250, 110, 0.32);
  --weather-hud-aura-secondary: rgba(108, 222, 148, 0.24);
  --weather-hud-aura-soft: rgba(232, 255, 164, 0.12);
  --weather-hud-accent: #d4fb7c;
  --weather-hud-icon-bg: rgba(210, 250, 118, 0.16);
  --weather-hud-icon-color: #efffbf;
  --weather-hud-line: rgba(208, 248, 122, 0.23);
  --weather-hud-phenomenon-overlay:
    radial-gradient(circle 9px at 20% 32%, rgba(226, 255, 138, 0.34), transparent 70%),
    radial-gradient(circle 11px at 76% 68%, rgba(196, 252, 112, 0.32), transparent 72%),
    radial-gradient(circle 8px at 62% 22%, rgba(234, 255, 156, 0.28), transparent 70%);
}

.weather-hud-widget[data-phenomenon="sandstorm"] {
  --weather-hud-shell-top: #3b2c1d;
  --weather-hud-shell-mid: #563e27;
  --weather-hud-shell-bottom: #261b12;
  --weather-hud-aura-primary: rgba(242, 192, 120, 0.36);
  --weather-hud-aura-secondary: rgba(206, 144, 78, 0.28);
  --weather-hud-aura-soft: rgba(252, 218, 164, 0.13);
  --weather-hud-accent: #f3c482;
  --weather-hud-icon-bg: rgba(242, 196, 128, 0.17);
  --weather-hud-icon-color: #ffebc8;
  --weather-hud-line: rgba(240, 194, 128, 0.24);
  --weather-hud-phenomenon-overlay:
    repeating-linear-gradient(-14deg, transparent 0 14px, rgba(242, 196, 128, 0.055) 14px 18px, transparent 18px 34px),
    linear-gradient(108deg, rgba(238, 184, 110, 0.2), transparent 52%, rgba(214, 154, 84, 0.16) 100%);
}

.weather-hud-header,
.weather-hud-body,
.weather-hud-botw-forecast,
.weather-hud-drawer {
  position: relative;
  z-index: 1;
}

.weather-hud-widget[data-empty="true"] .weather-hud-summary {
  color: var(--weather-hud-text-muted);
}

.weather-hud-header {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 12px;
}

.weather-hud-titlewrap {
  display: grid;
  gap: 6px;
}

.weather-hud-badges {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.weather-hud-eyebrow {
  font-size: 9px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--weather-hud-text-muted);
}

.weather-hud-source,
.weather-hud-phenomenon-badge {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  padding: 5px 9px;
  border-radius: 9px;
  border: 1px solid color-mix(in srgb, var(--weather-hud-line) 82%, transparent);
  background: color-mix(in srgb, var(--weather-hud-surface) 90%, transparent);
  color: rgba(242, 247, 255, 0.92);
  font-size: 9px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
}

.weather-hud-phenomenon-badge[hidden] {
  display: none;
}

.weather-hud-phenomenon-badge {
  gap: 5px;
  border-color: color-mix(in srgb, var(--weather-hud-accent) 44%, var(--weather-hud-line));
  background: color-mix(in srgb, var(--weather-hud-accent) 18%, var(--weather-hud-surface));
  color: var(--weather-hud-icon-color);
}

.weather-hud-phenomenon-badge::before {
  content: "";
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--weather-hud-accent);
  box-shadow: 0 0 8px var(--weather-hud-accent);
}

.weather-hud-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.weather-hud-control,
.weather-hud-gear,
.weather-hud-chip,
.weather-hud-preset {
  border: 1px solid color-mix(in srgb, var(--weather-hud-line) 84%, transparent);
  background: color-mix(in srgb, var(--weather-hud-surface) 96%, transparent);
  color: inherit;
  cursor: pointer;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
  transition: background 160ms ease, border-color 160ms ease, transform 160ms ease, box-shadow 160ms ease;
}

.weather-hud-control:hover,
.weather-hud-gear:hover,
.weather-hud-chip:hover,
.weather-hud-preset:hover {
  background: color-mix(in srgb, var(--weather-hud-surface-strong) 96%, transparent);
  border-color: color-mix(in srgb, var(--weather-hud-accent) 18%, rgba(255, 255, 255, 0.2));
  transform: translateY(-1px);
}

.weather-hud-control,
.weather-hud-gear {
  border-radius: 11px;
}

.weather-hud-control {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 0;
  padding: 7px 11px;
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  line-height: 1.15;
  text-align: center;
}

.weather-hud-control-ghost {
  background: rgba(255, 255, 255, 0.04);
}

.weather-hud-control-active {
  background: color-mix(in srgb, var(--weather-hud-accent) 24%, rgba(255, 255, 255, 0.06));
  border-color: color-mix(in srgb, var(--weather-hud-accent) 34%, rgba(255, 255, 255, 0.18));
}

.weather-hud-control-icon,
.weather-hud-gear svg {
  width: 14px;
  height: 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.weather-hud-gear {
  width: 32px;
  height: 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
}

.weather-hud-control:focus-visible,
.weather-hud-gear:focus-visible,
.weather-hud-chip:focus-visible,
.weather-hud-preset:focus-visible,
.weather-hud-select:focus-visible,
.weather-hud-range:focus-visible {
  outline: 2px solid var(--lumiverse-primary, var(--weather-hud-accent, #9dc0ff));
  outline-offset: 2px;
}

.weather-hud-gear svg,
.weather-hud-control-icon svg {
  width: 14px;
  height: 14px;
  fill: currentColor;
}

.weather-hud-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 112px;
  gap: 10px;
  align-items: end;
}

.weather-hud-primary {
  display: grid;
  min-width: 0;
  gap: 4px;
  transform: translateY(-7px);
}

.weather-hud-location {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.2;
  color: rgba(245, 248, 255, 0.92);
  max-width: 168px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  text-wrap: balance;
}

.weather-hud-date {
  font-size: 10px;
  color: var(--weather-hud-text-soft);
}

.weather-hud-time {
  font-size: 32px;
  font-weight: 700;
  letter-spacing: -0.05em;
  line-height: 0.94;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 4px 18px rgba(0, 0, 0, 0.14);
}

.weather-hud-wind {
  font-size: 11px;
  color: var(--weather-hud-text-muted);
}

.weather-hud-weather {
  display: grid;
  width: 100%;
  min-width: 0;
  align-content: start;
  justify-items: end;
  gap: 6px;
  text-align: right;
  transform: translateY(-9px);
}

.weather-hud-icon {
  width: 48px;
  height: 48px;
  border-radius: 16px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  position: relative;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--weather-hud-icon-color) 24%, rgba(255, 255, 255, 0.1));
  background:
    radial-gradient(circle at 32% 22%, color-mix(in srgb, var(--weather-hud-icon-color) 14%, transparent), transparent 48%),
    linear-gradient(155deg, color-mix(in srgb, var(--weather-hud-icon-bg) 76%, white 16%), color-mix(in srgb, var(--weather-hud-icon-bg) 88%, rgba(6, 15, 30, 0.34)));
  color: var(--weather-hud-icon-color);
  box-shadow:
    0 10px 24px rgba(3, 10, 23, 0.22),
    inset 0 1px 0 rgba(255, 255, 255, 0.16),
    inset 0 -10px 18px rgba(4, 12, 24, 0.12);
}

.weather-hud-icon svg {
  width: 27px;
  height: 27px;
  display: block;
  overflow: visible;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
  stroke-linecap: round;
  stroke-linejoin: round;
  filter: drop-shadow(0 1px 3px rgba(1, 8, 18, 0.48));
}

.weather-hud-icon .weather-hud-icon-solid {
  fill: currentColor;
  stroke: none;
}

.weather-hud-temp {
  font-size: 28px;
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 0.94;
}

.weather-hud-summary-viewport {
  position: relative;
  width: 100%;
  max-width: 100%;
  min-height: 15px;
  overflow: hidden;
}

.weather-hud-summary-viewport[data-overflow="true"] {
  -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 14px, #000 calc(100% - 14px), transparent 100%);
  mask-image: linear-gradient(90deg, transparent 0, #000 14px, #000 calc(100% - 14px), transparent 100%);
}

.weather-hud-summary {
  --weather-hud-summary-gap: 28px;
  display: block;
  width: auto;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 11px;
  line-height: 1.35;
  color: var(--weather-hud-text-soft);
  white-space: nowrap;
}

.weather-hud-summary-text {
  display: inline;
}

.weather-hud-summary::after {
  content: none;
}

.weather-hud-widget:not([data-paused="true"]):not([data-effects="false"]):not([data-reduced-motion="true"])
  .weather-hud-summary-viewport[data-overflow="true"]
  .weather-hud-summary {
  display: flex;
  width: max-content;
  min-width: max-content;
  max-width: none;
  overflow: visible;
  text-overflow: clip;
  align-items: center;
  gap: var(--weather-hud-summary-gap);
  animation: weather-hud-summary-ticker var(--weather-hud-summary-duration, 12s) linear infinite;
}

.weather-hud-widget:not([data-paused="true"]):not([data-effects="false"]):not([data-reduced-motion="true"])
  .weather-hud-summary-viewport[data-overflow="true"]
  .weather-hud-summary-text {
  flex: 0 0 auto;
}

.weather-hud-widget:not([data-paused="true"]):not([data-effects="false"]):not([data-reduced-motion="true"])
  .weather-hud-summary-viewport[data-overflow="true"]
  .weather-hud-summary::after {
  content: attr(data-ticker-text);
  flex: 0 0 auto;
}

.weather-hud-summary-viewport:hover .weather-hud-summary {
  animation-play-state: paused;
}

.weather-hud-widget[data-presentation="desktop"] {
  padding: 12px 13px 11px;
  gap: 9px;
  grid-template-rows: minmax(0, 1fr) auto;
  align-content: stretch;
}

.weather-hud-widget[data-presentation="desktop"][data-has-forecast-bar="false"] {
  grid-template-rows: 1fr;
  align-content: center;
}

.weather-hud-widget[data-presentation="desktop"] .weather-hud-body {
  grid-template-columns: minmax(0, 1fr) 104px;
  align-items: center;
}

.weather-hud-widget[data-presentation="desktop"] .weather-hud-primary {
  gap: 3px;
  transform: none;
}

.weather-hud-widget[data-presentation="desktop"] .weather-hud-weather {
  gap: 4px;
  transform: none;
  align-content: center;
}

.weather-hud-widget[data-presentation="desktop"] .weather-hud-icon {
  width: 40px;
  height: 40px;
  border-radius: 13px;
}

.weather-hud-widget[data-presentation="desktop"] .weather-hud-icon svg {
  width: 22px;
  height: 22px;
}

.weather-hud-widget[data-presentation="desktop"] .weather-hud-time {
  font-size: 29px;
  line-height: 0.96;
}

.weather-hud-widget[data-presentation="desktop"] .weather-hud-temp {
  font-size: 25px;
  line-height: 0.96;
}

.weather-hud-widget[data-presentation="desktop"] .weather-hud-wind {
  font-size: 10.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.weather-hud-location-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.weather-hud-location-row .weather-hud-location {
  flex: 1 1 auto;
  min-width: 0;
  max-width: none;
}

.weather-hud-location-row .weather-hud-phenomenon-badge {
  flex: 0 0 auto;
  padding: 2px 6px;
  border-radius: 999px;
  font-size: 8px;
  letter-spacing: 0.1em;
}

/* Breath of the Wild-inspired horizontal weather forecast strip (desktop HUD). */
.weather-hud-botw-forecast {
  min-width: 0;
}

.weather-hud-botw-forecast[hidden] {
  display: none;
}

.weather-hud-botw-track {
  position: relative;
  display: flex;
  align-items: center;
  gap: 3px;
  height: 54px;
  padding: 5px 6px 4px;
  box-sizing: border-box;
  border-radius: 13px;
  border: 1px solid color-mix(in srgb, var(--weather-hud-line) 76%, transparent);
  background:
    linear-gradient(180deg, rgba(5, 12, 24, 0.34) 0%, rgba(4, 9, 19, 0.22) 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.07),
    inset 0 -1px 0 rgba(0, 0, 0, 0.18);
}

.weather-hud-botw-slot {
  position: relative;
  flex: 1 1 0;
  min-width: 0;
  height: 100%;
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 2px;
  padding: 2px 2px;
  border-radius: 9px;
  border: 1px solid transparent;
  transition: background 140ms ease, opacity 140ms ease, border-color 140ms ease;
}

.weather-hud-botw-slot[data-step="1"] {
  opacity: 0.94;
}

.weather-hud-botw-slot[data-step="2"] {
  opacity: 0.84;
}

.weather-hud-botw-slot[data-step="3"] {
  opacity: 0.74;
}

.weather-hud-botw-slot[data-step="4"] {
  opacity: 0.64;
}

.weather-hud-botw-slot:not(.weather-hud-botw-slot-now):hover {
  opacity: 1;
  background: rgba(255, 255, 255, 0.07);
  border-color: color-mix(in srgb, var(--weather-hud-line) 65%, transparent);
}

.weather-hud-botw-slot-now {
  flex: 0 0 54px;
  border-color: color-mix(in srgb, var(--weather-hud-accent) 52%, rgba(255, 255, 255, 0.2));
  background:
    radial-gradient(circle at 50% 34%, color-mix(in srgb, var(--weather-hud-accent) 26%, transparent), transparent 72%),
    rgba(255, 255, 255, 0.08);
  box-shadow:
    0 0 12px color-mix(in srgb, var(--weather-hud-accent) 20%, transparent),
    inset 0 1px 0 rgba(255, 255, 255, 0.18);
}

.weather-hud-botw-marker {
  position: absolute;
  top: -3px;
  left: 50%;
  width: 5px;
  height: 5px;
  border-radius: 1px;
  transform: translateX(-50%) rotate(45deg);
  background: var(--weather-hud-accent);
  box-shadow: 0 0 6px var(--weather-hud-accent);
  pointer-events: none;
}

.weather-hud-botw-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--weather-hud-icon-color);
}

.weather-hud-botw-icon svg {
  width: 17px;
  height: 17px;
  display: block;
  overflow: visible;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.9;
  stroke-linecap: round;
  stroke-linejoin: round;
  filter: drop-shadow(0 1px 2px rgba(2, 8, 18, 0.55));
}

.weather-hud-botw-slot-now .weather-hud-botw-icon svg {
  width: 19px;
  height: 19px;
}

.weather-hud-botw-icon .weather-hud-icon-solid {
  fill: currentColor;
  stroke: none;
}

.weather-hud-botw-slot[data-condition="clear"] .weather-hud-botw-icon {
  color: #ffe99c;
}

.weather-hud-botw-slot[data-condition="cloudy"] .weather-hud-botw-icon {
  color: #e4eeff;
}

.weather-hud-botw-slot[data-condition="rain"] .weather-hud-botw-icon {
  color: #a6ceff;
}

.weather-hud-botw-slot[data-condition="storm"] .weather-hud-botw-icon {
  color: #c8c4ff;
}

.weather-hud-botw-slot[data-condition="snow"] .weather-hud-botw-icon {
  color: #ffffff;
}

.weather-hud-botw-slot[data-condition="fog"] .weather-hud-botw-icon {
  color: #cfdbe8;
}

.weather-hud-botw-meta {
  display: inline-flex;
  align-items: baseline;
  justify-content: center;
  gap: 2.5px;
  max-width: 100%;
  line-height: 1;
}

.weather-hud-botw-label {
  font-size: 8.5px;
  font-weight: 650;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--weather-hud-text-soft);
  line-height: 1;
}

.weather-hud-botw-slot-now .weather-hud-botw-label {
  color: var(--weather-hud-accent);
  letter-spacing: 0.1em;
}

.weather-hud-botw-temp {
  font-size: 8.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: rgba(245, 248, 255, 0.88);
  line-height: 1;
}

.weather-hud-botw-chevron {
  flex: 0 0 auto;
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  color: color-mix(in srgb, var(--weather-hud-accent) 44%, rgba(255, 255, 255, 0.32));
  user-select: none;
  pointer-events: none;
}

.weather-hud-botw-empty {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 6px;
}

.weather-hud-botw-empty-rail {
  flex: 1 1 auto;
  height: 1px;
  background: repeating-linear-gradient(
    90deg,
    color-mix(in srgb, var(--weather-hud-accent) 32%, rgba(255, 255, 255, 0.18)) 0 4px,
    transparent 4px 8px
  );
  opacity: 0.7;
}

.weather-hud-botw-empty-text {
  flex: 0 0 auto;
  font-size: 9px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--weather-hud-text-muted);
}

.weather-hud-drawer {
  display: grid;
  gap: 10px;
  padding-top: 14px;
  border-top: 1px solid color-mix(in srgb, var(--weather-hud-line) 70%, transparent);
}

.weather-hud-drawer-section {
  display: grid;
  gap: 8px;
  padding: 11px;
  border-radius: 16px;
  border: 1px solid color-mix(in srgb, var(--weather-hud-line) 62%, transparent);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.04), rgba(255, 255, 255, 0.015));
}

.weather-hud-section-label {
  font-size: 9px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--weather-hud-text-muted);
}

.weather-hud-mode-row,
.weather-hud-action-row {
  display: grid;
  gap: 8px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.weather-hud-pill-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.weather-hud-pill-btn {
  appearance: none;
  flex: 1 1 auto;
  min-height: 26px;
  padding: 4px 8px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.06);
  color: rgba(242, 246, 255, 0.78);
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition: background 140ms ease, color 140ms ease, border-color 140ms ease;
}

.weather-hud-pill-btn:hover {
  background: rgba(255, 255, 255, 0.13);
  color: #ffffff;
}

.weather-hud-pill-btn[data-active="true"],
.weather-hud-pill-btn[aria-pressed="true"] {
  background: rgba(139, 124, 246, 0.28);
  border-color: rgba(167, 154, 255, 0.55);
  color: #ffffff;
}

.weather-hud-chip,
.weather-hud-preset {
  min-height: 35px;
  padding: 8px 10px;
  border-radius: 9px;
  font-size: 11px;
  line-height: 1.2;
  min-width: 0;
  overflow-wrap: anywhere;
}

.weather-hud-chip-active,
.weather-hud-preset-active {
  background: linear-gradient(180deg, color-mix(in srgb, var(--weather-hud-accent) 24%, transparent), color-mix(in srgb, var(--weather-hud-accent) 16%, rgba(255, 255, 255, 0.04)));
  border-color: color-mix(in srgb, var(--weather-hud-accent) 34%, rgba(255, 255, 255, 0.18));
}

.weather-hud-preset-grid {
  display: grid;
  gap: 6px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.weather-hud-drawer-section[hidden] {
  display: none;
}

.weather-hud-forecast {
  display: grid;
  gap: 4px;
}

/* A missing interceptor permission is surfaced on the HUD badge, not only in settings. */
.weather-hud-widget[data-permission="limited"] .weather-hud-source,
.weather-hud-widget[data-error="true"] .weather-hud-source {
  border-color: color-mix(in srgb, #ffb45e 55%, transparent);
  color: rgba(255, 214, 160, 0.96);
  background: color-mix(in srgb, #ffb45e 14%, var(--weather-hud-surface));
}

.weather-hud-forecast-row {
  display: grid;
  grid-template-columns: 34px 16px minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  padding: 5px 8px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--weather-hud-line) 26%, transparent);
  font-size: 11px;
  color: var(--weather-hud-text-soft);
}

.weather-hud-forecast-day {
  font-weight: 600;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  color: rgba(245, 248, 255, 0.78);
}

.weather-hud-forecast-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--weather-hud-accent);
}

.weather-hud-forecast-icon svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.weather-hud-forecast-icon .weather-hud-icon-solid {
  fill: currentColor;
  stroke: none;
}

.weather-hud-forecast-copy {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-transform: capitalize;
}

.weather-hud-control-grid {
  display: grid;
  gap: 10px;
}

.weather-hud-volume-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px 10px;
}

.weather-hud-field-wide {
  grid-column: 1 / -1;
}

.weather-hud-field {
  display: grid;
  gap: 6px;
  font-size: 11px;
  color: var(--weather-hud-text-soft);
}

.weather-hud-field-row {
  display: flex;
  justify-content: space-between;
  gap: 8px;
}

.weather-hud-inline-value {
  color: rgba(245, 248, 255, 0.88);
  font-weight: 600;
}

.weather-hud-select {
  font-size: 11px;
  padding: 8px 10px;
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, var(--weather-hud-line) 72%, transparent);
  background: rgba(7, 16, 28, 0.3);
  color: inherit;
}

.weather-hud-range {
  accent-color: var(--weather-hud-accent);
}

.weather-hud-widget[data-expanded="false"] {
  gap: 10px;
}

/* Keep every control reachable inside the compact desktop frame. */
.weather-hud-widget[data-presentation="desktop"][data-expanded="true"] {
  grid-template-rows: auto auto minmax(0, 1fr);
}

.weather-hud-widget[data-presentation="desktop"][data-expanded="true"] .weather-hud-drawer {
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--weather-hud-line) transparent;
  padding-right: 4px;
  scroll-padding-block: 10px;
}

.weather-hud-forecast-summary {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 10px;
  line-height: 1.5;
  color: var(--weather-hud-text-muted);
  text-transform: none;
}

.weather-hud-widget[data-paused="true"]::after {
  opacity: calc(0.55 * var(--weather-hud-scene-intensity));
}

.weather-hud-widget[data-paused="true"] .weather-hud-summary {
  animation: none;
}

@keyframes weather-hud-summary-ticker {
  from {
    transform: translate3d(0, 0, 0);
  }
  to {
    transform: translate3d(calc(-50% - 14px), 0, 0);
  }
}

.weather-fx-root {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  opacity: 0;
  isolation: isolate;
  contain: strict;
  transition: opacity 320ms ease;
}

.weather-fx-root.weather-visible {
  opacity: 1;
}

.weather-fx-root[data-kind="back"] {
  z-index: 2;
}

.weather-fx-root[data-kind="front"] {
  z-index: 24;
}

.weather-fx-root.weather-hidden {
  display: none;
}

.weather-fx-shader-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  pointer-events: none;
  z-index: 1;
}


@media (max-width: 768px) {
  .weather-hud-mode-row,
  .weather-hud-action-row {
    grid-template-columns: 1fr;
  }

  .weather-hud-preset-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .weather-hud-time {
    font-size: 24px;
  }
}

/* Interactive forecast slots & rows */
.weather-hud-botw-slot-btn {
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  font: inherit;
  color: inherit;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease, transform 140ms ease;
}

.weather-hud-botw-slot-btn:hover {
  background: rgba(255, 255, 255, 0.08);
  border-color: color-mix(in srgb, var(--weather-hud-accent) 42%, transparent);
  transform: translateY(-1px);
}

.weather-hud-forecast-row-btn {
  appearance: none;
  width: 100%;
  text-align: left;
  font: inherit;
  color: inherit;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease;
}

.weather-hud-forecast-row-btn:hover {
  background: rgba(255, 255, 255, 0.08);
  border-color: color-mix(in srgb, var(--weather-hud-accent) 44%, transparent);
}

/* Quick story time-stepper rows */
.weather-hud-stepper-row {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 5px;
}

.weather-hud-stepper-btn {
  appearance: none;
  min-height: 28px;
  padding: 4px 6px;
  border-radius: 8px;
  border: 1px solid color-mix(in srgb, var(--weather-hud-line) 75%, transparent);
  background: rgba(255, 255, 255, 0.05);
  color: var(--weather-hud-text);
  font-size: 10px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease;
}

.weather-hud-stepper-btn:hover:not(:disabled) {
  background: color-mix(in srgb, var(--weather-hud-accent) 22%, rgba(255, 255, 255, 0.08));
  border-color: color-mix(in srgb, var(--weather-hud-accent) 55%, transparent);
}

.weather-hud-stepper-btn:disabled {
  opacity: 0.45;
  cursor: default;
}


/* =========================================================================
   Mood Palettes, Exposures & Full Phenomenon HUD Themes (with Day/Night!)
   ========================================================================= */

/* Mood Palettes (2.0) */
.weather-hud-widget[data-palette="festival"] {
  --weather-hud-shell-top: #261436;
  --weather-hud-shell-mid: #4a2138;
  --weather-hud-shell-bottom: #1b0e24;
  --weather-hud-aura-primary: rgba(255, 186, 86, 0.36);
  --weather-hud-aura-secondary: rgba(242, 92, 74, 0.28);
  --weather-hud-aura-soft: rgba(255, 214, 146, 0.14);
  --weather-hud-accent: #ffbf69;
  --weather-hud-icon-bg: rgba(255, 186, 92, 0.18);
  --weather-hud-icon-color: #ffebc2;
  --weather-hud-line: rgba(255, 192, 112, 0.26);
}
.weather-hud-widget[data-palette="festival"][data-time-phase="day"],
.weather-hud-widget[data-palette="festival"][data-time-phase="dawn"] {
  --weather-hud-shell-top: #374878;
  --weather-hud-shell-mid: #6b4e6e;
  --weather-hud-shell-bottom: #2b2944;
  --weather-hud-aura-primary: rgba(255, 212, 128, 0.4);
  --weather-hud-aura-secondary: rgba(245, 128, 96, 0.28);
  --weather-hud-accent: #ffd082;
  --weather-hud-icon-bg: rgba(255, 210, 128, 0.2);
  --weather-hud-icon-color: #fff3d4;
}

.weather-hud-widget[data-palette="neon"] {
  --weather-hud-shell-top: #110b2e;
  --weather-hud-shell-mid: #24134a;
  --weather-hud-shell-bottom: #09081b;
  --weather-hud-aura-primary: rgba(255, 56, 196, 0.36);
  --weather-hud-aura-secondary: rgba(34, 224, 255, 0.3);
  --weather-hud-aura-soft: rgba(186, 116, 255, 0.14);
  --weather-hud-accent: #ff6bd6;
  --weather-hud-icon-bg: rgba(255, 78, 206, 0.18);
  --weather-hud-icon-color: #8cf3ff;
  --weather-hud-line: rgba(96, 228, 255, 0.26);
}
.weather-hud-widget[data-palette="neon"][data-time-phase="day"] {
  --weather-hud-shell-top: #223b66;
  --weather-hud-shell-mid: #3a4f7c;
  --weather-hud-shell-bottom: #182746;
  --weather-hud-aura-primary: rgba(114, 232, 255, 0.32);
  --weather-hud-aura-secondary: rgba(232, 134, 238, 0.22);
  --weather-hud-accent: #7ce8ff;
  --weather-hud-icon-color: #e4faff;
}

.weather-hud-widget[data-palette="golden-hour"] {
  --weather-hud-shell-top: #323b62;
  --weather-hud-shell-mid: #734c48;
  --weather-hud-shell-bottom: #261a24;
  --weather-hud-aura-primary: rgba(255, 204, 108, 0.42);
  --weather-hud-aura-secondary: rgba(246, 138, 72, 0.3);
  --weather-hud-accent: #ffca6e;
  --weather-hud-icon-bg: rgba(255, 204, 112, 0.2);
  --weather-hud-icon-color: #fff0c6;
  --weather-hud-line: rgba(255, 204, 128, 0.26);
}

.weather-hud-widget[data-palette="twilight"] {
  --weather-hud-shell-top: #141842;
  --weather-hud-shell-mid: #342663;
  --weather-hud-shell-bottom: #10102b;
  --weather-hud-aura-primary: rgba(188, 138, 255, 0.34);
  --weather-hud-aura-secondary: rgba(222, 112, 166, 0.26);
  --weather-hud-accent: #c8a2ff;
  --weather-hud-icon-bg: rgba(188, 144, 255, 0.17);
  --weather-hud-icon-color: #efe2ff;
  --weather-hud-line: rgba(196, 156, 255, 0.24);
}

.weather-hud-widget[data-palette="ethereal"] {
  --weather-hud-shell-top: #11243a;
  --weather-hud-shell-mid: #24385a;
  --weather-hud-shell-bottom: #0d1629;
  --weather-hud-aura-primary: rgba(98, 240, 224, 0.34);
  --weather-hud-aura-secondary: rgba(176, 142, 255, 0.28);
  --weather-hud-accent: #7bf2e3;
  --weather-hud-icon-bg: rgba(110, 242, 226, 0.17);
  --weather-hud-icon-color: #dcfffb;
  --weather-hud-line: rgba(122, 242, 228, 0.24);
}

.weather-hud-widget[data-palette="noir"] {
  --weather-hud-shell-top: #13171e;
  --weather-hud-shell-mid: #232a35;
  --weather-hud-shell-bottom: #0b0e13;
  --weather-hud-aura-primary: rgba(198, 210, 226, 0.22);
  --weather-hud-aura-secondary: rgba(124, 138, 158, 0.18);
  --weather-hud-accent: #cfd8e6;
  --weather-hud-icon-bg: rgba(212, 222, 236, 0.14);
  --weather-hud-icon-color: #f0f4fa;
  --weather-hud-line: rgba(204, 216, 232, 0.2);
}

/* Spatial Exposure Themes (with Diurnal Variations) */
.weather-hud-widget[data-exposure="underwater"] {
  --weather-hud-shell-top: #08334c;
  --weather-hud-shell-mid: #0d526e;
  --weather-hud-shell-bottom: #062135;
  --weather-hud-aura-primary: rgba(88, 234, 246, 0.36);
  --weather-hud-aura-secondary: rgba(34, 178, 212, 0.3);
  --weather-hud-accent: #67e8f9;
  --weather-hud-icon-bg: rgba(94, 234, 246, 0.18);
  --weather-hud-icon-color: #d8fbff;
  --weather-hud-line: rgba(103, 232, 249, 0.26);
  --weather-hud-phenomenon-overlay:
    radial-gradient(ellipse 38% 18% at 24% 12%, rgba(120, 244, 255, 0.22), transparent 72%),
    radial-gradient(circle 4px at 78% 72%, rgba(186, 250, 255, 0.42) 0 55%, transparent 100%),
    radial-gradient(circle 3px at 66% 36%, rgba(186, 250, 255, 0.34) 0 55%, transparent 100%);
}
.weather-hud-widget[data-exposure="underwater"][data-time-phase="night"] {
  --weather-hud-shell-top: #041226;
  --weather-hud-shell-mid: #072242;
  --weather-hud-shell-bottom: #020b18;
  --weather-hud-aura-primary: rgba(52, 236, 222, 0.34);
  --weather-hud-aura-secondary: rgba(68, 128, 242, 0.28);
  --weather-hud-accent: #45f0df;
  --weather-hud-phenomenon-overlay:
    radial-gradient(circle 5px at 22% 62%, rgba(68, 248, 232, 0.42), transparent 70%),
    radial-gradient(circle 4px at 74% 34%, rgba(92, 186, 255, 0.38), transparent 70%),
    radial-gradient(circle 3px at 48% 82%, rgba(68, 248, 232, 0.36), transparent 70%);
}

.weather-hud-widget[data-exposure="space"] {
  --weather-hud-shell-top: #060918;
  --weather-hud-shell-mid: #111636;
  --weather-hud-shell-bottom: #04050e;
  --weather-hud-aura-primary: rgba(154, 174, 255, 0.34);
  --weather-hud-aura-secondary: rgba(196, 98, 236, 0.26);
  --weather-hud-accent: #a5b4fc;
  --weather-hud-icon-bg: rgba(154, 174, 255, 0.16);
  --weather-hud-icon-color: #e0e7ff;
  --weather-hud-line: rgba(165, 180, 252, 0.24);
  --weather-hud-phenomenon-overlay:
    radial-gradient(circle 1.5px at 18% 24%, rgba(255, 255, 255, 0.72) 0 60%, transparent 100%),
    radial-gradient(circle 1.4px at 72% 18%, rgba(206, 224, 255, 0.65) 0 60%, transparent 100%),
    radial-gradient(circle 1.6px at 84% 74%, rgba(255, 232, 255, 0.62) 0 60%, transparent 100%),
    linear-gradient(128deg, transparent 20%, rgba(176, 86, 226, 0.16) 50%, rgba(56, 198, 236, 0.14) 76%, transparent 94%);
}

.weather-hud-widget[data-exposure="canopy"] {
  --weather-hud-shell-top: #172e21;
  --weather-hud-shell-mid: #23442e;
  --weather-hud-shell-bottom: #102017;
  --weather-hud-aura-primary: rgba(186, 242, 126, 0.32);
  --weather-hud-aura-secondary: rgba(96, 196, 128, 0.26);
  --weather-hud-accent: #86efac;
  --weather-hud-icon-bg: rgba(134, 239, 172, 0.16);
  --weather-hud-icon-color: #dcfce7;
  --weather-hud-line: rgba(134, 239, 172, 0.24);
  --weather-hud-phenomenon-overlay:
    radial-gradient(circle 14px at 26% 24%, rgba(255, 244, 168, 0.2), transparent 72%),
    radial-gradient(circle 18px at 74% 38%, rgba(196, 248, 148, 0.18), transparent 74%);
}
.weather-hud-widget[data-exposure="canopy"][data-time-phase="night"] {
  --weather-hud-shell-top: #0c1b18;
  --weather-hud-shell-mid: #142a26;
  --weather-hud-shell-bottom: #081211;
  --weather-hud-aura-primary: rgba(148, 198, 248, 0.28);
  --weather-hud-accent: #93c5fd;
  --weather-hud-phenomenon-overlay:
    radial-gradient(circle 16px at 30% 24%, rgba(186, 218, 255, 0.18), transparent 72%),
    radial-gradient(circle 14px at 76% 42%, rgba(148, 208, 242, 0.14), transparent 72%);
}

.weather-hud-widget[data-exposure="underground"] {
  --weather-hud-shell-top: #191d26;
  --weather-hud-shell-mid: #242a36;
  --weather-hud-shell-bottom: #10131a;
  --weather-hud-aura-primary: rgba(112, 204, 214, 0.22);
  --weather-hud-aura-secondary: rgba(92, 118, 148, 0.2);
  --weather-hud-accent: #93c5cd;
}

.weather-hud-widget[data-exposure="indoor"] {
  --weather-hud-phenomenon-overlay:
    radial-gradient(ellipse at 50% 106%, rgba(255, 166, 78, 0.22), transparent 56%),
    linear-gradient(125deg, rgba(255, 255, 255, 0.06) 0%, transparent 32%);
}

.weather-hud-widget[data-exposure="vehicle"][data-time-phase="night"] {
  --weather-hud-phenomenon-overlay:
    radial-gradient(ellipse 22px 8px at 24% 36%, rgba(255, 198, 108, 0.26), transparent 72%),
    radial-gradient(ellipse 26px 9px at 78% 62%, rgba(186, 224, 255, 0.22), transparent 72%),
    linear-gradient(112deg, rgba(255, 255, 255, 0.06) 0%, transparent 35%);
}

/* Full Phenomenon HUD Themes (v1.8 upgraded + all 17 new 2.0 phenomena!) */
.weather-hud-widget[data-phenomenon="autumn-leaves"] {
  --weather-hud-shell-top: #38211b;
  --weather-hud-shell-mid: #563022;
  --weather-hud-shell-bottom: #231411;
  --weather-hud-aura-primary: rgba(246, 154, 72, 0.38);
  --weather-hud-aura-secondary: rgba(218, 76, 48, 0.28);
  --weather-hud-accent: #f6a354;
  --weather-hud-icon-bg: rgba(246, 154, 72, 0.18);
  --weather-hud-icon-color: #ffe2bd;
  --weather-hud-line: rgba(246, 162, 86, 0.26);
  --weather-hud-phenomenon-overlay:
    radial-gradient(ellipse 7px 4px at 22% 28%, rgba(242, 114, 52, 0.42) 0 60%, transparent 100%),
    radial-gradient(ellipse 6px 4px at 76% 64%, rgba(252, 186, 76, 0.38) 0 60%, transparent 100%),
    radial-gradient(ellipse 6px 3.5px at 62% 22%, rgba(214, 68, 44, 0.36) 0 60%, transparent 100%);
}

.weather-hud-widget[data-phenomenon="meteor-shower"] {
  --weather-hud-shell-top: #0b1630;
  --weather-hud-shell-mid: #16284d;
  --weather-hud-shell-bottom: #070e20;
  --weather-hud-aura-primary: rgba(154, 214, 255, 0.34);
  --weather-hud-aura-secondary: rgba(120, 148, 255, 0.24);
  --weather-hud-accent: #9dd8ff;
  --weather-hud-icon-bg: rgba(157, 216, 255, 0.17);
  --weather-hud-icon-color: #e4f4ff;
  --weather-hud-line: rgba(157, 216, 255, 0.24);
  --weather-hud-phenomenon-overlay:
    linear-gradient(146deg, transparent 22%, rgba(214, 240, 255, 0.22) 25%, transparent 28%),
    linear-gradient(146deg, transparent 66%, rgba(164, 216, 255, 0.18) 68%, transparent 71%),
    radial-gradient(circle 2px at 26% 24%, rgba(255, 255, 255, 0.72), transparent 100%);
}

.weather-hud-widget[data-phenomenon="rainbow"] {
  --weather-hud-shell-top: #1c3554;
  --weather-hud-shell-mid: #2d4c6e;
  --weather-hud-shell-bottom: #14243b;
  --weather-hud-aura-primary: rgba(142, 229, 198, 0.32);
  --weather-hud-aura-secondary: rgba(246, 178, 126, 0.26);
  --weather-hud-accent: #8ee5c6;
  --weather-hud-icon-bg: rgba(142, 229, 198, 0.17);
  --weather-hud-icon-color: #e2fff4;
  --weather-hud-line: rgba(162, 232, 214, 0.25);
  --weather-hud-phenomenon-overlay:
    linear-gradient(125deg, transparent 18%, rgba(255, 112, 132, 0.12) 32%, rgba(255, 212, 102, 0.12) 44%, rgba(102, 232, 184, 0.14) 56%, rgba(122, 182, 255, 0.13) 68%, transparent 82%);
}
.weather-hud-widget[data-phenomenon="rainbow"][data-time-phase="night"] {
  --weather-hud-shell-top: #111c30;
  --weather-hud-shell-mid: #1d2d48;
  --weather-hud-shell-bottom: #0b1322;
  --weather-hud-accent: #d8e6ff;
  --weather-hud-phenomenon-overlay:
    linear-gradient(125deg, transparent 22%, rgba(206, 224, 255, 0.16) 48%, rgba(176, 206, 246, 0.12) 64%, transparent 82%);
}

.weather-hud-widget[data-phenomenon="eclipse"] {
  --weather-hud-shell-top: #0b0e1e;
  --weather-hud-shell-mid: #1c1f38;
  --weather-hud-shell-bottom: #120d1a;
  --weather-hud-aura-primary: rgba(255, 194, 108, 0.4);
  --weather-hud-aura-secondary: rgba(212, 108, 72, 0.28);
  --weather-hud-accent: #ffbf69;
  --weather-hud-icon-bg: rgba(255, 191, 105, 0.18);
  --weather-hud-icon-color: #ffe9c4;
  --weather-hud-line: rgba(255, 196, 116, 0.28);
  --weather-hud-phenomenon-overlay:
    radial-gradient(circle 22px at 82% 24%, rgba(8, 10, 20, 0.92) 0 58%, rgba(255, 206, 132, 0.56) 66%, transparent 94%);
}

.weather-hud-widget[data-phenomenon="blood-moon"] {
  --weather-hud-shell-top: #260d16;
  --weather-hud-shell-mid: #441620;
  --weather-hud-shell-bottom: #16080e;
  --weather-hud-aura-primary: rgba(239, 78, 78, 0.42);
  --weather-hud-aura-secondary: rgba(164, 34, 46, 0.32);
  --weather-hud-accent: #f87171;
  --weather-hud-icon-bg: rgba(239, 91, 91, 0.2);
  --weather-hud-icon-color: #ffd6d6;
  --weather-hud-line: rgba(248, 113, 113, 0.28);
  --weather-hud-phenomenon-overlay:
    radial-gradient(circle 28px at 84% 22%, rgba(242, 68, 68, 0.36) 0 50%, transparent 82%);
}

.weather-hud-widget[data-phenomenon="heat-haze"] {
  --weather-hud-shell-top: #422b18;
  --weather-hud-shell-mid: #633e1f;
  --weather-hud-shell-bottom: #2a1b10;
  --weather-hud-aura-primary: rgba(255, 190, 96, 0.42);
  --weather-hud-aura-secondary: rgba(242, 132, 54, 0.3);
  --weather-hud-accent: #ffb35c;
  --weather-hud-icon-bg: rgba(255, 179, 92, 0.2);
  --weather-hud-icon-color: #ffebd0;
  --weather-hud-line: rgba(255, 184, 104, 0.28);
  --weather-hud-phenomenon-overlay:
    linear-gradient(180deg, transparent 48%, rgba(255, 188, 96, 0.22) 100%);
}

.weather-hud-widget[data-phenomenon="hail"] {
  --weather-hud-shell-top: #1c2c40;
  --weather-hud-shell-mid: #2c415c;
  --weather-hud-shell-bottom: #121d2c;
  --weather-hud-aura-primary: rgba(196, 228, 255, 0.32);
  --weather-hud-aura-secondary: rgba(124, 174, 224, 0.26);
  --weather-hud-accent: #c4e4ff;
  --weather-hud-icon-bg: rgba(196, 228, 255, 0.17);
  --weather-hud-icon-color: #eef7ff;
  --weather-hud-line: rgba(196, 228, 255, 0.25);
  --weather-hud-phenomenon-overlay:
    radial-gradient(circle 2.5px at 22% 32%, rgba(226, 244, 255, 0.52) 0 60%, transparent 100%),
    radial-gradient(circle 2.2px at 64% 68%, rgba(210, 236, 255, 0.46) 0 60%, transparent 100%),
    radial-gradient(circle 2.4px at 82% 28%, rgba(232, 248, 255, 0.48) 0 60%, transparent 100%);
}

/* 2.0 Festivals, Districts, Natural, Dramatic, Fantasy & Sci-Fi Phenomenon Themes */
.weather-hud-widget[data-phenomenon="fireworks"] {
  --weather-hud-shell-top: #161030;
  --weather-hud-shell-mid: #2b1846;
  --weather-hud-shell-bottom: #0d0a1e;
  --weather-hud-aura-primary: rgba(255, 206, 94, 0.42);
  --weather-hud-aura-secondary: rgba(255, 92, 138, 0.32);
  --weather-hud-accent: #ffd166;
  --weather-hud-icon-bg: rgba(255, 209, 102, 0.2);
  --weather-hud-icon-color: #fff2c4;
  --weather-hud-line: rgba(255, 204, 112, 0.28);
  --weather-hud-phenomenon-overlay:
    radial-gradient(circle 20px at 24% 26%, rgba(255, 214, 96, 0.32) 0 22%, rgba(255, 118, 86, 0.16) 52%, transparent 82%),
    radial-gradient(circle 18px at 78% 22%, rgba(92, 234, 255, 0.28) 0 20%, rgba(196, 112, 255, 0.16) 50%, transparent 80%),
    radial-gradient(circle 14px at 56% 74%, rgba(255, 108, 166, 0.26) 0 24%, transparent 76%);
}
.weather-hud-widget[data-phenomenon="fireworks"][data-time-phase="day"] {
  --weather-hud-shell-top: #2f4d82;
  --weather-hud-shell-mid: #4c6aa2;
  --weather-hud-shell-bottom: #253860;
  --weather-hud-accent: #ffe08a;
}

.weather-hud-widget[data-phenomenon="sky-lanterns"] {
  --weather-hud-shell-top: #261634;
  --weather-hud-shell-mid: #4a2334;
  --weather-hud-shell-bottom: #190e22;
  --weather-hud-aura-primary: rgba(255, 184, 82, 0.42);
  --weather-hud-aura-secondary: rgba(244, 104, 56, 0.32);
  --weather-hud-accent: #ffb85c;
  --weather-hud-icon-bg: rgba(255, 184, 92, 0.2);
  --weather-hud-icon-color: #ffedc8;
  --weather-hud-line: rgba(255, 186, 98, 0.28);
  --weather-hud-phenomenon-overlay:
    radial-gradient(ellipse 7px 10px at 20% 62%, rgba(255, 208, 112, 0.46) 0 48%, rgba(255, 134, 56, 0.22) 76%, transparent 100%),
    radial-gradient(ellipse 6px 9px at 74% 34%, rgba(255, 198, 98, 0.42) 0 48%, rgba(255, 122, 48, 0.18) 76%, transparent 100%),
    radial-gradient(ellipse 5px 8px at 54% 78%, rgba(255, 214, 128, 0.36) 0 48%, transparent 100%);
}
.weather-hud-widget[data-phenomenon="sky-lanterns"][data-time-phase="day"] {
  --weather-hud-shell-top: #35588c;
  --weather-hud-shell-mid: #537ab0;
  --weather-hud-shell-bottom: #27406a;
  --weather-hud-accent: #ffd480;
}

.weather-hud-widget[data-phenomenon="festival-lights"] {
  --weather-hud-shell-top: #2c172e;
  --weather-hud-shell-mid: #4e2432;
  --weather-hud-shell-bottom: #1d0f20;
  --weather-hud-aura-primary: rgba(255, 196, 96, 0.4);
  --weather-hud-aura-secondary: rgba(242, 96, 86, 0.3);
  --weather-hud-accent: #ffc76e;
  --weather-hud-icon-bg: rgba(255, 196, 102, 0.2);
  --weather-hud-icon-color: #fff0cc;
  --weather-hud-line: rgba(255, 196, 112, 0.28);
  --weather-hud-phenomenon-overlay:
    radial-gradient(circle 10px at 14% 12%, rgba(255, 206, 102, 0.38), transparent 72%),
    radial-gradient(circle 10px at 38% 18%, rgba(255, 118, 88, 0.34), transparent 72%),
    radial-gradient(circle 10px at 64% 16%, rgba(255, 224, 132, 0.36), transparent 72%),
    radial-gradient(circle 10px at 88% 12%, rgba(255, 146, 112, 0.34), transparent 72%);
}
.weather-hud-widget[data-phenomenon="festival-lights"][data-time-phase="day"] {
  --weather-hud-shell-top: #3c4c7a;
  --weather-hud-shell-mid: #6a4d68;
  --weather-hud-shell-bottom: #2c2a44;
  --weather-hud-accent: #ffd486;
}

.weather-hud-widget[data-phenomenon="neon-haze"] {
  --weather-hud-shell-top: #120a2c;
  --weather-hud-shell-mid: #28124e;
  --weather-hud-shell-bottom: #09071a;
  --weather-hud-aura-primary: rgba(255, 52, 194, 0.42);
  --weather-hud-aura-secondary: rgba(28, 228, 255, 0.36);
  --weather-hud-accent: #ff62d4;
  --weather-hud-icon-bg: rgba(34, 226, 255, 0.16);
  --weather-hud-icon-color: #9cf6ff;
  --weather-hud-line: rgba(255, 86, 208, 0.3);
  --weather-hud-phenomenon-overlay:
    linear-gradient(118deg, transparent 14%, rgba(28, 228, 255, 0.18) 34%, transparent 46%),
    linear-gradient(242deg, transparent 18%, rgba(255, 52, 194, 0.2) 38%, transparent 52%),
    linear-gradient(180deg, transparent 68%, rgba(255, 62, 192, 0.22) 100%);
}

.weather-hud-widget[data-phenomenon="confetti"] {
  --weather-hud-shell-top: #2a204a;
  --weather-hud-shell-mid: #402c68;
  --weather-hud-shell-bottom: #1b1534;
  --weather-hud-aura-primary: rgba(244, 114, 232, 0.36);
  --weather-hud-aura-secondary: rgba(56, 214, 248, 0.3);
  --weather-hud-accent: #f48ce8;
  --weather-hud-icon-bg: rgba(244, 140, 232, 0.18);
  --weather-hud-icon-color: #ffe8fc;
  --weather-hud-line: rgba(244, 152, 236, 0.26);
  --weather-hud-phenomenon-overlay:
    radial-gradient(ellipse 5px 3px at 18% 28%, rgba(255, 92, 142, 0.56) 0 60%, transparent 100%),
    radial-gradient(ellipse 5px 3px at 42% 64%, rgba(255, 216, 72, 0.54) 0 60%, transparent 100%),
    radial-gradient(ellipse 5px 3px at 72% 24%, rgba(62, 226, 255, 0.54) 0 60%, transparent 100%),
    radial-gradient(ellipse 5px 3px at 84% 72%, rgba(112, 246, 152, 0.5) 0 60%, transparent 100%);
}

.weather-hud-widget[data-phenomenon="god-rays"] {
  --weather-hud-shell-top: #2f4368;
  --weather-hud-shell-mid: #536076;
  --weather-hud-shell-bottom: #222b3e;
  --weather-hud-aura-primary: rgba(255, 226, 134, 0.42);
  --weather-hud-aura-secondary: rgba(255, 198, 108, 0.28);
  --weather-hud-accent: #ffe082;
  --weather-hud-icon-bg: rgba(255, 224, 130, 0.2);
  --weather-hud-icon-color: #fff6d4;
  --weather-hud-line: rgba(255, 224, 142, 0.28);
  --weather-hud-phenomenon-overlay:
    linear-gradient(128deg, rgba(255, 236, 162, 0.24) 0%, transparent 32%, rgba(255, 228, 148, 0.18) 46%, transparent 72%);
}
.weather-hud-widget[data-phenomenon="god-rays"][data-time-phase="night"] {
  --weather-hud-shell-top: #101c34;
  --weather-hud-shell-mid: #1c2e4f;
  --weather-hud-shell-bottom: #0a1224;
  --weather-hud-accent: #c8e0ff;
  --weather-hud-phenomenon-overlay:
    linear-gradient(128deg, rgba(196, 224, 255, 0.22) 0%, transparent 34%, rgba(164, 204, 255, 0.16) 50%, transparent 74%);
}

.weather-hud-widget[data-phenomenon="pollen"] {
  --weather-hud-shell-top: #37432a;
  --weather-hud-shell-mid: #525934;
  --weather-hud-shell-bottom: #232a1c;
  --weather-hud-aura-primary: rgba(252, 224, 102, 0.38);
  --weather-hud-aura-secondary: rgba(186, 222, 106, 0.26);
  --weather-hud-accent: #fde068;
  --weather-hud-icon-bg: rgba(253, 224, 104, 0.18);
  --weather-hud-icon-color: #fff8ce;
  --weather-hud-line: rgba(250, 224, 118, 0.26);
  --weather-hud-phenomenon-overlay:
    radial-gradient(circle 6px at 24% 34%, rgba(255, 234, 132, 0.4), transparent 72%),
    radial-gradient(circle 5px at 72% 62%, rgba(255, 226, 112, 0.36), transparent 72%),
    radial-gradient(circle 4px at 58% 22%, rgba(255, 242, 158, 0.34), transparent 72%);
}

.weather-hud-widget[data-phenomenon="diamond-dust"] {
  --weather-hud-shell-top: #1c3554;
  --weather-hud-shell-mid: #2f547a;
  --weather-hud-shell-bottom: #122238;
  --weather-hud-aura-primary: rgba(186, 238, 255, 0.42);
  --weather-hud-aura-secondary: rgba(146, 204, 255, 0.32);
  --weather-hud-accent: #a8e4ff;
  --weather-hud-icon-bg: rgba(168, 228, 255, 0.2);
  --weather-hud-icon-color: #f0fbff;
  --weather-hud-line: rgba(186, 234, 255, 0.3);
  --weather-hud-phenomenon-overlay:
    radial-gradient(circle 3px at 22% 28%, rgba(255, 255, 255, 0.85) 0 40%, rgba(168, 232, 255, 0.35) 70%, transparent 100%),
    radial-gradient(circle 3px at 76% 42%, rgba(255, 255, 255, 0.82) 0 40%, rgba(214, 196, 255, 0.34) 70%, transparent 100%),
    radial-gradient(circle 2.5px at 54% 76%, rgba(255, 255, 255, 0.78) 0 40%, rgba(168, 242, 255, 0.32) 70%, transparent 100%);
}

.weather-hud-widget[data-phenomenon="leaf-canopy"] {
  --weather-hud-shell-top: #1a3322;
  --weather-hud-shell-mid: #294c31;
  --weather-hud-shell-bottom: #112217;
  --weather-hud-aura-primary: rgba(154, 236, 134, 0.36);
  --weather-hud-aura-secondary: rgba(246, 224, 118, 0.26);
  --weather-hud-accent: #86efac;
  --weather-hud-icon-bg: rgba(134, 239, 172, 0.18);
  --weather-hud-icon-color: #e2fce9;
  --weather-hud-line: rgba(146, 238, 168, 0.25);
  --weather-hud-phenomenon-overlay:
    radial-gradient(circle 16px at 24% 24%, rgba(255, 242, 162, 0.24), transparent 72%),
    radial-gradient(circle 18px at 78% 58%, rgba(142, 238, 152, 0.2), transparent 74%);
}

.weather-hud-widget[data-phenomenon="monsoon"] {
  --weather-hud-shell-top: #0f2030;
  --weather-hud-shell-mid: #1a354a;
  --weather-hud-shell-bottom: #09131e;
  --weather-hud-aura-primary: rgba(88, 188, 236, 0.34);
  --weather-hud-aura-secondary: rgba(56, 136, 186, 0.28);
  --weather-hud-accent: #67c8f8;
  --weather-hud-icon-bg: rgba(103, 200, 248, 0.18);
  --weather-hud-icon-color: #dbf4ff;
  --weather-hud-line: rgba(108, 198, 242, 0.26);
  --weather-hud-phenomenon-overlay:
    repeating-linear-gradient(-24deg, transparent 0 10px, rgba(162, 222, 255, 0.08) 10px 12px, transparent 12px 24px);
}

.weather-hud-widget[data-phenomenon="wildfire-haze"] {
  --weather-hud-shell-top: #331d15;
  --weather-hud-shell-mid: #562c1a;
  --weather-hud-shell-bottom: #1f100c;
  --weather-hud-aura-primary: rgba(246, 124, 52, 0.42);
  --weather-hud-aura-secondary: rgba(214, 72, 28, 0.34);
  --weather-hud-accent: #fb923c;
  --weather-hud-icon-bg: rgba(251, 146, 60, 0.2);
  --weather-hud-icon-color: #ffdfc2;
  --weather-hud-line: rgba(248, 138, 68, 0.28);
  --weather-hud-phenomenon-overlay:
    linear-gradient(180deg, rgba(142, 76, 38, 0.16) 0%, transparent 45%, rgba(255, 96, 32, 0.3) 100%);
}

.weather-hud-widget[data-phenomenon="whirlwind"] {
  --weather-hud-shell-top: #332920;
  --weather-hud-shell-mid: #4d3c2d;
  --weather-hud-shell-bottom: #211a14;
  --weather-hud-aura-primary: rgba(232, 184, 122, 0.34);
  --weather-hud-aura-secondary: rgba(182, 136, 86, 0.26);
  --weather-hud-accent: #eab87c;
  --weather-hud-icon-bg: rgba(234, 184, 124, 0.18);
  --weather-hud-icon-color: #ffecd2;
  --weather-hud-line: rgba(234, 186, 128, 0.25);
  --weather-hud-phenomenon-overlay:
    repeating-radial-gradient(ellipse at 50% 54%, transparent 0 18px, rgba(238, 194, 136, 0.08) 18px 21px, transparent 21px 40px);
}

.weather-hud-widget[data-phenomenon="will-o-wisps"] {
  --weather-hud-shell-top: #101e2e;
  --weather-hud-shell-mid: #1b2c44;
  --weather-hud-shell-bottom: #09121e;
  --weather-hud-aura-primary: rgba(52, 240, 220, 0.38);
  --weather-hud-aura-secondary: rgba(158, 114, 255, 0.32);
  --weather-hud-accent: #4ef2e0;
  --weather-hud-icon-bg: rgba(78, 242, 224, 0.17);
  --weather-hud-icon-color: #d6fff9;
  --weather-hud-line: rgba(94, 238, 226, 0.26);
  --weather-hud-phenomenon-overlay:
    radial-gradient(circle 12px at 22% 38%, rgba(62, 248, 228, 0.36), transparent 72%),
    radial-gradient(circle 14px at 78% 66%, rgba(168, 118, 255, 0.34), transparent 74%),
    radial-gradient(circle 9px at 64% 20%, rgba(82, 244, 236, 0.28), transparent 72%);
}

.weather-hud-widget[data-phenomenon="arcane-aether"] {
  --weather-hud-shell-top: #1a1236;
  --weather-hud-shell-mid: #2f1f5c;
  --weather-hud-shell-bottom: #100b24;
  --weather-hud-aura-primary: rgba(182, 118, 255, 0.4);
  --weather-hud-aura-secondary: rgba(78, 232, 255, 0.32);
  --weather-hud-accent: #c492ff;
  --weather-hud-icon-bg: rgba(186, 128, 255, 0.19);
  --weather-hud-icon-color: #f0e4ff;
  --weather-hud-line: rgba(188, 140, 255, 0.28);
  --weather-hud-phenomenon-overlay:
    linear-gradient(135deg, transparent 22%, rgba(92, 234, 255, 0.16) 46%, rgba(192, 122, 255, 0.18) 64%, transparent 86%),
    radial-gradient(circle 8px at 28% 72%, rgba(122, 242, 255, 0.36), transparent 72%),
    radial-gradient(circle 9px at 76% 28%, rgba(202, 138, 255, 0.36), transparent 72%);
}

.weather-hud-widget[data-phenomenon="spores"] {
  --weather-hud-shell-top: #0f2628;
  --weather-hud-shell-mid: #1a3e3c;
  --weather-hud-shell-bottom: #09181a;
  --weather-hud-aura-primary: rgba(74, 242, 186, 0.36);
  --weather-hud-aura-secondary: rgba(56, 198, 214, 0.28);
  --weather-hud-accent: #5ef2c0;
  --weather-hud-icon-bg: rgba(94, 242, 192, 0.17);
  --weather-hud-icon-color: #d8ffef;
  --weather-hud-line: rgba(96, 240, 194, 0.25);
  --weather-hud-phenomenon-overlay:
    radial-gradient(circle 8px at 18% 66%, rgba(96, 248, 196, 0.36), transparent 72%),
    radial-gradient(circle 10px at 74% 34%, rgba(68, 232, 212, 0.34), transparent 74%),
    radial-gradient(circle 6px at 48% 22%, rgba(142, 255, 206, 0.32), transparent 72%);
}

.weather-hud-widget[data-phenomenon="cosmic-nebula"] {
  --weather-hud-shell-top: #0d0a24;
  --weather-hud-shell-mid: #231444;
  --weather-hud-shell-bottom: #060514;
  --weather-hud-aura-primary: rgba(214, 96, 242, 0.4);
  --weather-hud-aura-secondary: rgba(54, 212, 242, 0.34);
  --weather-hud-accent: #d896ff;
  --weather-hud-icon-bg: rgba(210, 128, 255, 0.18);
  --weather-hud-icon-color: #f4e6ff;
  --weather-hud-line: rgba(204, 134, 255, 0.28);
  --weather-hud-phenomenon-overlay:
    linear-gradient(128deg, transparent 10%, rgba(214, 86, 226, 0.22) 42%, rgba(48, 212, 242, 0.18) 68%, transparent 92%),
    radial-gradient(circle 1.5px at 20% 24%, rgba(255, 255, 255, 0.78), transparent 100%),
    radial-gradient(circle 1.5px at 80% 72%, rgba(226, 244, 255, 0.72), transparent 100%);
}

.weather-hud-widget[data-phenomenon="acid-rain"] {
  --weather-hud-shell-top: #0d2220;
  --weather-hud-shell-mid: #163932;
  --weather-hud-shell-bottom: #081514;
  --weather-hud-aura-primary: rgba(58, 246, 174, 0.38);
  --weather-hud-aura-secondary: rgba(34, 214, 228, 0.28);
  --weather-hud-accent: #42f5b3;
  --weather-hud-icon-bg: rgba(66, 245, 179, 0.17);
  --weather-hud-icon-color: #d6fff0;
  --weather-hud-line: rgba(74, 242, 184, 0.28);
  --weather-hud-phenomenon-overlay:
    repeating-linear-gradient(-18deg, transparent 0 12px, rgba(66, 245, 179, 0.1) 12px 14px, transparent 14px 28px);
}

`;
