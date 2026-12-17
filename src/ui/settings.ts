import type {
  SpindleComponentsHelper,
  SpindleConnectionOrganizationSnapshot,
  SpindleSelectOption,
} from "lumiverse-spindle-types";
import { buildPresetWeatherState, matchWeatherScenePreset, WEATHER_SCENE_PRESETS } from "../presets";
import { decodeForecastText, encodeForecastText, forecastTextHint } from "../forecast-text";
import { MAX_FORECAST_DAYS, normalizeTemperatureToken } from "../forecast-utils";
import {
  WEATHER_EXPOSURES,
  WEATHER_PHENOMENA,
  WEATHER_SEASONS,
  WEATHER_WIND_DIRECTIONS,
  formatTemperatureForUnit,
  parseStoryDateTime,
  resolveLunarPhase,
} from "../shared";
import type {
  ConnectionProfileSummary,
  CustomAmbientTrackConfig,
  CustomAmbientTrackRouting,
  LocationClimateMemoryEntry,
  SidecarTriggerMode,
  SoundVolumeChannel,
  SoundscapeBiomeOverride,
  SoundscapeHearthMode,
  SoundscapeMixPreset,
  WeatherAlmanac,
  WeatherCalendarMode,
  WeatherCondition,
  WeatherExposure,
  WeatherPalette,
  WeatherPhenomenon,
  WeatherPrefs,
  WeatherSeason,
  WeatherState,
  WeatherTimeStep,
  WeatherTrackingMode,
  WeatherWindDirection,
  WeatherWorldConfig,
} from "../types";
import { describeActiveSoundscapeLayers, type SoundscapeProfile } from "../soundscape";
import { formatSolarHour, hourFromStoryTime, resolveHudTimePhase, resolveSolarArc } from "../time-utils";
import { conditionIcon } from "../weather-icons";
import { DEFAULT_WORLD_CONFIG, LATITUDE_PRESETS, formatWorldDate } from "../world-config";
import {
  buildOrganizedConnectionOptions,
  createModelComboboxControl,
  createSelectControl,
  createSliderControl,
  createStepperControl,
  createSwitchControl,
  type ModelComboboxControl,
  type SelectControl,
  type SliderControl,
  type StepperControl,
  type SwitchControl,
} from "./controls";

const MAX_CUSTOM_TRACK_BYTES = 6 * 1024 * 1024;
const CONDITIONS: WeatherCondition[] = ["clear", "cloudy", "rain", "storm", "snow", "fog"];
const PALETTES: WeatherPalette[] = ["dawn", "day", "dusk", "night", "storm", "mist", "snow"];

const PALETTE_SWATCHES: Record<WeatherPalette, string> = {
  dawn: "#f4a261",
  day: "#60a5fa",
  dusk: "#e76f51",
  night: "#6366f1",
  storm: "#64748b",
  mist: "#94a3b8",
  snow: "#cbd5e1",
};

const GRANULAR_MACROS = [
  "{{weather_location}}",
  "{{weather_date}}",
  "{{weather_time}}",
  "{{weather_temp}}",
  "{{weather_condition}}",
  "{{weather_summary}}",
  "{{weather_season}}",
  "{{weather_exposure}}",
  "{{weather_phenomenon}}",
  "{{weather_moon}}",
  "{{weather_forecast}}",
  "{{weather_sunrise}}",
  "{{weather_sunset}}",
  "{{weather_days_elapsed}}",
] as const;

type StudioTabId = "scene" | "atmosphere" | "tracking" | "world";

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function formatLabelWords(raw: string): string {
  return raw
    .split("-")
    .map((part) => (part ? `${part[0]!.toUpperCase()}${part.slice(1)}` : ""))
    .join(" ");
}

function formatRelativeTime(timestampMs: number): string {
  const seconds = Math.max(0, Math.round((Date.now() - timestampMs) / 1000));
  if (seconds < 10) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  return `${Math.round(minutes / 60)}h ago`;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export interface SettingsSyncOptions {
  connections?: ConnectionProfileSummary[];
  connectionOrganization?: SpindleConnectionOrganizationSnapshot | null;
  extractionStatus?: "idle" | "running" | "error";
  extractionDetail?: string;
  migrationStatus?: "idle" | "running" | "done" | "error";
  migrationDetail?: string;
  worldConfig?: WeatherWorldConfig;
  locationMemory?: LocationClimateMemoryEntry[];
  almanac?: WeatherAlmanac;
  customTrack?: CustomAmbientTrackConfig | null;
  soundProfile?: SoundscapeProfile | null;
  efficiencyMode?: boolean;
}

export interface SettingsUI {
  root: HTMLElement;
  sync(
    prefs: WeatherPrefs,
    state: WeatherState | null,
    statusOverride?: string,
    chatId?: string | null,
    options?: SettingsSyncOptions,
  ): void;
  reportError(message: string): void;
  clearError(): void;
  destroy(): void;
}

export interface CreateSettingsUIOptions {
  components?: SpindleComponentsHelper;
  inDrawer?: boolean;
  showConfirm?: (options: {
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    destructive?: boolean;
  }) => Promise<boolean>;
}

export function createSettingsUI(
  sendToBackend: (payload: unknown) => void,
  options?: CreateSettingsUIOptions,
): SettingsUI {
  const components = options?.components;
  const inDrawer = Boolean(options?.inDrawer);
  const confirmAction = async (prompt: {
    title: string;
    message: string;
    confirmLabel?: string;
    destructive?: boolean;
  }): Promise<boolean> => {
    if (typeof options?.showConfirm === "function") {
      try {
        return await options.showConfirm({
          title: prompt.title,
          message: prompt.message,
          confirmLabel: prompt.confirmLabel ?? "Confirm",
          cancelLabel: "Cancel",
          destructive: prompt.destructive,
        });
      } catch {
        return true;
      }
    }
    return true;
  };

  const destroyables: Array<{ destroy(): void }> = [];
  const track = <T extends { destroy(): void }>(control: T): T => {
    destroyables.push(control);
    return control;
  };

  const root = el("div", `lws-root${inDrawer ? " lws-root--drawer" : ""}`);
  const shell = el("div", "lws-shell");
  root.appendChild(shell);

  // Only render a title header when mounted outside the host drawer (e.g. legacy Settings Extensions fallback)
  let fallbackHeaderStatus: HTMLElement | null = null;
  if (!inDrawer) {
    const fallbackHeader = el("header", "lws-fallback-header");
    const brand = el("div", "lws-fallback-brand");
    const title = el("h3", "lws-fallback-title", "LumiWeather Studio");
    fallbackHeaderStatus = el("span", "lws-badge", "Waiting");
    brand.append(title, fallbackHeaderStatus);
    fallbackHeader.appendChild(brand);
    shell.appendChild(fallbackHeader);
  }

  // Top-level dismissible notice banner (replaces hijacking the bottom Manual Scene error box)
  const noticeEl = el("div", "lws-notice");
  noticeEl.setAttribute("role", "alert");
  noticeEl.hidden = true;
  const noticeCopy = el("span", "lws-notice-copy");
  const noticeDismiss = el("button", "lws-icon-btn", "×");
  noticeDismiss.type = "button";
  noticeDismiss.setAttribute("aria-label", "Dismiss notice");
  noticeDismiss.addEventListener("click", () => {
    explicitError = null;
    syncNotice();
  });
  noticeEl.append(noticeCopy, noticeDismiss);
  shell.appendChild(noticeEl);

  // Sticky 4-Tab Segmented Bar
  const tabBar = el("div", "lws-tabs");
  tabBar.setAttribute("role", "tablist");
  tabBar.setAttribute("aria-label", "LumiWeather sections");

  const TAB_DEFS: Array<{ id: StudioTabId; label: string; title: string }> = [
    { id: "scene", label: "Scene", title: "Live Scene, Presets & Manual Override" },
    { id: "atmosphere", label: "FX & Audio", title: "Visual Effects & Soundscape Mixer" },
    { id: "tracking", label: "Tracking", title: "AI Scene Tracking & Macros" },
    { id: "world", label: "World", title: "World Calendar, Climate & Almanac" },
  ];

  let activeTab: StudioTabId = "scene";
  const tabButtons = new Map<StudioTabId, HTMLButtonElement>();
  const tabDots = new Map<StudioTabId, HTMLElement>();
  const tabPanels = new Map<StudioTabId, HTMLElement>();

  const setActiveTab = (next: StudioTabId) => {
    activeTab = next;
    for (const def of TAB_DEFS) {
      const btn = tabButtons.get(def.id);
      const panel = tabPanels.get(def.id);
      const isSelected = def.id === next;
      if (btn) {
        btn.setAttribute("aria-selected", String(isSelected));
        btn.tabIndex = isSelected ? 0 : -1;
      }
      if (panel) panel.hidden = !isSelected;
    }
  };

  for (const def of TAB_DEFS) {
    const btn = el("button", "lws-tab");
    btn.type = "button";
    btn.setAttribute("role", "tab");
    btn.setAttribute("aria-selected", String(def.id === activeTab));
    btn.title = def.title;
    const content = el("span", "lws-tab-content");
    const label = el("span", "lws-tab-label", def.label);
    const dot = el("span", "lws-tab-dot");
    dot.hidden = true;
    content.append(label, dot);
    btn.appendChild(content);
    btn.addEventListener("click", () => setActiveTab(def.id));
    tabBar.appendChild(btn);
    tabButtons.set(def.id, btn);
    tabDots.set(def.id, dot);
  }
  shell.appendChild(tabBar);

  // Create the 4 tab panels
  const createPanel = (id: StudioTabId): HTMLElement => {
    const panel = el("div", "lws-panel-view");
    panel.setAttribute("role", "tabpanel");
    panel.hidden = id !== activeTab;
    shell.appendChild(panel);
    tabPanels.set(id, panel);
    return panel;
  };

  const scenePanel = createPanel("scene");
  const atmospherePanel = createPanel("atmosphere");
  const trackingPanel = createPanel("tracking");
  const worldPanel = createPanel("world");

  // Reusable layout helpers
  const makeCard = (titleText?: string, badge?: HTMLElement, rightControl?: HTMLElement) => {
    const card = el("section", "lws-card");
    if (titleText || badge || rightControl) {
      const head = el("div", "lws-card-head");
      const left = el("div", "lws-card-title-wrap");
      if (titleText) left.appendChild(el("h4", "lws-card-title", titleText));
      if (badge) left.appendChild(badge);
      head.appendChild(left);
      if (rightControl) head.appendChild(rightControl);
      card.appendChild(head);
    }
    return card;
  };

  const makeDetailsCard = (titleText: string, defaultOpen: boolean, badgeEl?: HTMLElement) => {
    const details = el("details", "lws-card-details");
    details.open = defaultOpen;
    const summary = el("summary");
    const titleSpan = el("span", "lws-details-title", titleText);
    summary.appendChild(titleSpan);
    if (badgeEl) {
      const slot = el("span", "lws-summary-badge");
      slot.appendChild(badgeEl);
      summary.appendChild(slot);
    }
    const body = el("div", "lws-details-body");
    details.append(summary, body);
    return { details, body };
  };

  const makeSwitchRow = (titleText: string, control: SwitchControl, hintText?: string) => {
    const row = el("div", "lws-row");
    const copy = el("div", "lws-row-copy");
    copy.appendChild(el("div", "lws-row-title", titleText));
    if (hintText) copy.appendChild(el("div", "lws-hint", hintText));
    row.append(copy, control.element);
    return row;
  };

  const makeField = (labelText: string, controlEl: HTMLElement, headerAction?: HTMLElement) => {
    const field = el("div", "lws-field");
    if (headerAction) {
      const head = el("div", "lws-field-head");
      head.append(el("span", "lws-field-label", labelText), headerAction);
      field.append(head, controlEl);
    } else {
      field.append(el("span", "lws-field-label", labelText), controlEl);
    }
    return field;
  };

  const makeBadge = (text: string, tone: "neutral" | "primary" | "success" | "warning" | "error" = "neutral") => {
    const badge = el("span", "lws-badge");
    if (tone !== "neutral") badge.dataset.tone = tone;
    const dot = el("span", "lws-dot");
    const label = el("span", undefined, text);
    badge.append(dot, label);
    return {
      el: badge,
      set(nextText: string, nextTone: "neutral" | "primary" | "success" | "warning" | "error" = "neutral") {
        label.textContent = nextText;
        if (nextTone === "neutral") delete badge.dataset.tone;
        else badge.dataset.tone = nextTone;
      },
    };
  };

  // Runtime state tracking
  let currentChatId: string | null = null;
  let currentPrefs: WeatherPrefs | null = null;
  let currentState: WeatherState | null = null;
  let currentWorldConfig: WeatherWorldConfig = {
    ...DEFAULT_WORLD_CONFIG,
    fantasyMonths: [...DEFAULT_WORLD_CONFIG.fantasyMonths],
  };
  let currentConnections: ConnectionProfileSummary[] = [];
  let currentConnectionOrg: SpindleConnectionOrganizationSnapshot | null = null;
  let currentStatusOverride: string | undefined;
  let explicitError: string | null = null;
  let manualDraftDirty = false;
  let worldDraftDirty = false;
  let intensitySaveTimer: number | null = null;
  let pendingIntensity: number | null = null;
  let modelSaveTimer: number | null = null;
  let pendingModelValue: string | null = null;
  let customTrackVolumeTimer: number | null = null;
  const volumeSaveTimers = new Map<SoundVolumeChannel, number>();

  const syncNotice = () => {
    const text = explicitError ?? currentStatusOverride ?? null;
    if (!text) {
      noticeEl.hidden = true;
      return;
    }
    noticeCopy.textContent = text;
    noticeEl.dataset.tone = explicitError ? "error" : "warning";
    noticeDismiss.hidden = !explicitError;
    noticeEl.hidden = false;
  };

  // =========================================================================
  // TAB 1: SCENE (Live Scene Card + Time Steppers + Presets + Manual Editor)
  // =========================================================================

  const sceneStatusBadge = makeBadge("Waiting", "neutral");
  const liveSceneCard = el("section", "lws-card lws-scene-card");

  const sceneTopRow = el("div", "lws-scene-top");
  const sceneIconWrap = el("div", "lws-scene-icon");
  const sceneTitleCol = el("div", "lws-scene-title-col");
  const sceneLocationEl = el("div", "lws-scene-location", "No active scene");
  const sceneConditionLine = el("div", "lws-scene-condition", "Waiting for weather state");
  sceneTitleCol.append(sceneLocationEl, sceneConditionLine);
  const sceneTempEl = el("div", "lws-scene-temp", "--");
  sceneTopRow.append(sceneIconWrap, sceneTitleCol, sceneTempEl);

  const sceneSummaryEl = el("p", "lws-scene-summary");
  const sceneMetaChips = el("div", "lws-meta-chips");
  const sceneForecastStrip = el("div", "lws-forecast-strip");
  sceneForecastStrip.hidden = true;

  const sceneMetaFooter = el("div", "lws-scene-meta-footer");
  const sceneSyncHint = el("span", "lws-hint");
  sceneMetaFooter.append(sceneStatusBadge.el, sceneSyncHint);

  const timeSteps: Array<{ step: WeatherTimeStep; label: string }> = [
    { step: "+15m", label: "+15m" },
    { step: "+1h", label: "+1h" },
    { step: "+6h", label: "+6h" },
    { step: "next-dawn", label: "Next dawn" },
    { step: "next-day", label: "+1 day" },
  ];
  const stepperRow = el("div", "lws-stepper-row");
  const stepperButtons: HTMLButtonElement[] = [];
  for (const item of timeSteps) {
    const btn = el("button", "lws-btn lws-btn-sm lws-step-btn", item.label);
    btn.type = "button";
    btn.addEventListener("click", () => {
      explicitError = null;
      syncNotice();
      manualDraftDirty = false;
      sendToBackend({ type: "step_time", step: item.step });
    });
    stepperButtons.push(btn);
    stepperRow.appendChild(btn);
  }

  const sceneQuickActions = el("div", "lws-btn-row");
  const sceneAnalyzeBtn = el("button", "lws-btn lws-btn-primary", "Analyze scene");
  sceneAnalyzeBtn.type = "button";
  sceneAnalyzeBtn.addEventListener("click", () => {
    explicitError = null;
    syncNotice();
    sendToBackend({ type: "extract_now" });
  });
  const sceneSyncToggleBtn = el("button", "lws-btn", "Resume story sync");
  sceneSyncToggleBtn.type = "button";
  sceneSyncToggleBtn.addEventListener("click", () => {
    explicitError = null;
    syncNotice();
    manualDraftDirty = false;
    if (currentState?.source === "manual") {
      sendToBackend({ type: "clear_manual_override" });
    } else if (currentState) {
      sendToBackend({ type: "set_manual_state", state: { ...currentState, source: "manual" } });
    }
  });
  sceneQuickActions.append(sceneAnalyzeBtn, sceneSyncToggleBtn);

  liveSceneCard.append(
    sceneTopRow,
    sceneSummaryEl,
    sceneMetaChips,
    sceneForecastStrip,
    sceneMetaFooter,
    stepperRow,
    sceneQuickActions,
  );
  scenePanel.appendChild(liveSceneCard);

  // Scene Presets (Collapsible card, open by default)
  const presetsBadge = makeBadge(`${WEATHER_SCENE_PRESETS.length} presets`, "neutral");
  const presetsSection = makeDetailsCard("Quick scene presets", true, presetsBadge.el);
  const presetGrid = el("div", "lws-preset-grid");
  const presetButtons = new Map<string, HTMLButtonElement>();

  for (const preset of WEATHER_SCENE_PRESETS) {
    const btn = el("button", "lws-preset");
    btn.type = "button";
    const head = el("span", "lws-preset-head");
    const swatch = el("span", "lws-preset-swatch");
    swatch.style.background = PALETTE_SWATCHES[preset.state.palette] ?? "var(--lumiverse-primary)";
    const label = el("span", "lws-preset-label", preset.label);
    head.append(swatch, label);
    const copy = el("span", "lws-preset-copy", preset.description);
    btn.append(head, copy);
    btn.addEventListener("click", () => {
      const next = buildPresetWeatherState(preset.id, currentState);
      if (!next) return;
      explicitError = null;
      syncNotice();
      manualDraftDirty = false;
      sendToBackend({ type: "set_manual_state", state: next });
    });
    presetButtons.set(preset.id, btn);
    presetGrid.appendChild(btn);
  }
  presetsSection.body.appendChild(presetGrid);
  scenePanel.appendChild(presetsSection.details);

  // Manual Scene Editor (Collapsible card)
  const manualBadge = makeBadge("Story sync", "neutral");
  const manualSection = makeDetailsCard("Manual scene editor", false, manualBadge.el);

  const manualConditionSelect = track(
    createSelectControl(components, {
      value: "clear",
      ariaLabel: "Condition",
      searchThreshold: 99,
      options: CONDITIONS.map((c) => ({
        value: c,
        label: formatLabelWords(c),
        leading: { type: "icon-svg", svg: conditionIcon(c, "day") },
      })),
      onChange: () => { manualDraftDirty = true; },
    }),
  );

  const manualPaletteSelect = track(
    createSelectControl(components, {
      value: "day",
      ariaLabel: "Palette",
      searchThreshold: 99,
      options: PALETTES.map((p) => ({
        value: p,
        label: formatLabelWords(p),
        leading: { type: "swatch", color: PALETTE_SWATCHES[p] },
      })),
      onChange: () => { manualDraftDirty = true; },
    }),
  );

  const manualSeasonSelect = track(
    createSelectControl(components, {
      value: "",
      ariaLabel: "Season",
      searchThreshold: 99,
      options: [
        { value: "", label: "Auto (from date)" },
        ...WEATHER_SEASONS.map((s) => ({ value: s, label: formatLabelWords(s) })),
      ],
      onChange: () => { manualDraftDirty = true; },
    }),
  );

  const manualExposureSelect = track(
    createSelectControl(components, {
      value: "outdoor",
      ariaLabel: "Exposure",
      searchThreshold: 99,
      options: WEATHER_EXPOSURES.map((e) => ({ value: e, label: formatLabelWords(e) })),
      onChange: () => { manualDraftDirty = true; },
    }),
  );

  const manualPhenomenonSelect = track(
    createSelectControl(components, {
      value: "none",
      ariaLabel: "Phenomenon",
      searchThreshold: 8,
      options: WEATHER_PHENOMENA.map((p) => ({
        value: p,
        label: p === "none" ? "None" : formatLabelWords(p),
      })),
      onChange: () => { manualDraftDirty = true; },
    }),
  );

  const manualWindDirectionSelect = track(
    createSelectControl(components, {
      value: "none",
      ariaLabel: "Wind direction",
      searchThreshold: 12,
      options: WEATHER_WIND_DIRECTIONS.map((d) => ({
        value: d,
        label: d === "none" ? "Auto" : formatLabelWords(d),
      })),
      onChange: () => { manualDraftDirty = true; },
    }),
  );

  const makeTextInput = (placeholder: string, type = "text") => {
    const input = el("input", "lws-input");
    input.type = type;
    input.placeholder = placeholder;
    input.addEventListener("input", () => { manualDraftDirty = true; });
    return input;
  };

  const locationInput = makeTextInput("e.g. Harbor District");
  const dateInput = makeTextInput("YYYY-MM-DD", "date");
  const timeInput = makeTextInput("e.g. 8:14 PM");
  const temperatureInput = makeTextInput("e.g. 64F or 18C");
  const windInput = makeTextInput("e.g. Steady harbor wind");
  const summaryInput = makeTextInput("e.g. Warm rain on cobblestone");

  const forecastInput = el("textarea", "lws-textarea");
  forecastInput.rows = 3;
  forecastInput.placeholder = "2026-09-19: cloudy, 60F, Lingering harbor mist";
  forecastInput.addEventListener("input", () => { manualDraftDirty = true; });

  const manualIntensitySlider = track(
    createSliderControl(components, {
      label: "Scene intensity",
      min: 0,
      max: 100,
      step: 5,
      value: 30,
      integer: true,
      format: { suffix: "%" },
      onCommit: () => { manualDraftDirty = true; },
    }),
  );

  const collectManualState = (): Partial<WeatherState> | null => {
    const dateValue = dateInput.value.trim();
    const timeValue = timeInput.value.trim();
    if ((dateValue || timeValue) && !parseStoryDateTime(dateValue, timeValue)) {
      explicitError = "Enter a valid YYYY-MM-DD story date and time (for example 8:14 PM or 20:14).";
      syncNotice();
      return null;
    }

    const decodedForecast = decodeForecastText(forecastInput.value);
    if (decodedForecast.invalidLines.length > 0) {
      explicitError = `Could not parse forecast line: "${decodedForecast.invalidLines[0]}". Use YYYY-MM-DD: condition, temperature, summary.`;
      syncNotice();
      return null;
    }
    if (decodedForecast.duplicateDates.length > 0) {
      explicitError = `Duplicate forecast date: ${decodedForecast.duplicateDates.join(", ")}. Use each date once.`;
      syncNotice();
      return null;
    }
    if (decodedForecast.exceedsDayLimit) {
      explicitError = `Enter at most ${MAX_FORECAST_DAYS} forecast days.`;
      syncNotice();
      return null;
    }

    const rawTemp = temperatureInput.value.trim();
    const normalizedTemp = rawTemp ? normalizeTemperatureToken(rawTemp) : null;
    if (rawTemp && !normalizedTemp) {
      explicitError = "Enter temperature like 64F, 18C, or 64.";
      syncNotice();
      return null;
    }

    const seasonValue = manualSeasonSelect.getValue() as WeatherSeason | "";
    return {
      condition: manualConditionSelect.getValue() as WeatherCondition,
      palette: manualPaletteSelect.getValue() as WeatherPalette,
      seasonOverride: seasonValue || null,
      exposure: manualExposureSelect.getValue() as WeatherExposure,
      phenomenon: manualPhenomenonSelect.getValue() as WeatherPhenomenon,
      location: locationInput.value.trim() || undefined,
      date: dateValue || undefined,
      time: timeValue || undefined,
      temperature: normalizedTemp ?? undefined,
      wind: windInput.value.trim() || undefined,
      windDirection: manualWindDirectionSelect.getValue() as WeatherWindDirection,
      summary: summaryInput.value.trim() || undefined,
      forecast: decodedForecast.entries,
      intensity: manualIntensitySlider.getValue() / 100,
      source: "manual",
    };
  };

  const manualOverrideSwitch = track(
    createSwitchControl(components, {
      checked: false,
      size: "md",
      ariaLabel: "Manual override",
      onChange: (checked) => {
        explicitError = null;
        syncNotice();
        if (checked) {
          const payload = collectManualState();
          if (!payload) {
            manualOverrideSwitch.setValue(false);
            return;
          }
          manualDraftDirty = false;
          sendToBackend({ type: "set_manual_state", state: payload });
        } else {
          manualDraftDirty = false;
          sendToBackend({ type: "clear_manual_override" });
        }
      },
    }),
  );

  const manualGrid = el("div", "lws-grid-2");
  manualGrid.append(
    makeField("Condition", manualConditionSelect.element),
    makeField("Palette", manualPaletteSelect.element),
    makeField("Season", manualSeasonSelect.element),
    makeField("Exposure", manualExposureSelect.element),
    makeField("Phenomenon", manualPhenomenonSelect.element),
    makeField("Location", locationInput),
    makeField("Story date", dateInput),
    makeField("Story time", timeInput),
    makeField("Temperature", temperatureInput),
    makeField("Wind", windInput),
    makeField("Wind direction", manualWindDirectionSelect.element),
    makeField("Summary", summaryInput),
  );

  const manualActions = el("div", "lws-btn-row");
  const applyManualBtn = el("button", "lws-btn lws-btn-primary", "Apply manual scene");
  applyManualBtn.type = "button";
  applyManualBtn.addEventListener("click", () => {
    explicitError = null;
    syncNotice();
    const payload = collectManualState();
    if (!payload) return;
    manualDraftDirty = false;
    sendToBackend({ type: "set_manual_state", state: payload });
  });
  const resumeSyncBtn = el("button", "lws-btn", "Resume story sync");
  resumeSyncBtn.type = "button";
  resumeSyncBtn.addEventListener("click", () => {
    explicitError = null;
    syncNotice();
    manualDraftDirty = false;
    sendToBackend({ type: "clear_manual_override" });
  });
  manualActions.append(applyManualBtn, resumeSyncBtn);

  manualSection.body.append(
    makeSwitchRow(
      "Manual override",
      manualOverrideSwitch,
      "Lock this chat to your custom scene instead of following story updates.",
    ),
    manualGrid,
    manualIntensitySlider.element,
    makeField("Forecast outlook", forecastInput),
    el("p", "lws-hint", forecastTextHint()),
    manualActions,
  );
  scenePanel.appendChild(manualSection.details);

  // =========================================================================
  // TAB 2: FX & AUDIO (Visual Effects + Soundscape Mixer + Custom Track)
  // =========================================================================

  const savePrefs = (patch: Partial<WeatherPrefs>) => {
    sendToBackend({ type: "save_prefs", prefs: patch });
  };

  const effectsMasterSwitch = track(
    createSwitchControl(components, {
      checked: true,
      size: "md",
      ariaLabel: "Animated effects",
      onChange: (checked) => savePrefs({ effectsEnabled: checked }),
    }),
  );
  const efficiencyBadge = makeBadge("Efficiency Mode", "warning");
  efficiencyBadge.el.hidden = true;
  efficiencyBadge.el.title = "Lumiverse Efficiency Mode is active; heavy motion and lightning are reduced automatically.";

  const effectsCard = makeCard("Visual atmosphere", efficiencyBadge.el, effectsMasterSwitch.element);

  const lightningSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Lightning flashes",
      onChange: (checked) => savePrefs({ lightningFlashEnabled: checked }),
    }),
  );
  const indoorWarmthSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Indoor hearth glow",
      onChange: (checked) => savePrefs({ indoorWarmthEnabled: checked }),
    }),
  );
  const parallaxSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Subtle depth parallax",
      onChange: (checked) => savePrefs({ parallaxEnabled: checked }),
    }),
  );
  const transitionsSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Blend scene changes",
      onChange: (checked) => savePrefs({ transitionsEnabled: checked }),
    }),
  );
  const pauseSwitch = track(
    createSwitchControl(components, {
      checked: false,
      ariaLabel: "Pause motion",
      onChange: (checked) => savePrefs({ pauseEffects: checked }),
    }),
  );
  const forecastSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Show forecast outlook",
      onChange: (checked) => savePrefs({ showForecast: checked }),
    }),
  );

  const layerModeSelect = track(
    createSelectControl(components, {
      value: "both",
      ariaLabel: "Effect placement",
      searchThreshold: 99,
      options: [
        { value: "both", label: "Behind + Foreground" },
        { value: "back", label: "Behind chat" },
        { value: "front", label: "Foreground" },
      ],
      onChange: (value) => savePrefs({ layerMode: value as WeatherPrefs["layerMode"] }),
    }),
  );

  const unitSelect = track(
    createSelectControl(components, {
      value: "fahrenheit",
      ariaLabel: "Temperature unit",
      searchThreshold: 99,
      options: [
        { value: "fahrenheit", label: "Fahrenheit (°F)" },
        { value: "celsius", label: "Celsius (°C)" },
      ],
      onChange: (value) => savePrefs({ temperatureUnit: value as WeatherPrefs["temperatureUnit"] }),
    }),
  );

  const reducedMotionSelect = track(
    createSelectControl(components, {
      value: "system",
      ariaLabel: "Reduced motion",
      searchThreshold: 99,
      options: [
        { value: "system", label: "Follow system" },
        { value: "always", label: "Always reduce" },
        { value: "never", label: "Full motion" },
      ],
      onChange: (value) => savePrefs({ reducedMotion: value as WeatherPrefs["reducedMotion"] }),
    }),
  );

  const clockModeSelect = track(
    createSelectControl(components, {
      value: "auto",
      ariaLabel: "HUD clock",
      searchThreshold: 99,
      options: [
        { value: "auto", label: "Auto (story + live lock)" },
        { value: "live", label: "Always live clock" },
        { value: "story", label: "Always story time" },
      ],
      onChange: (value) => savePrefs({ clockMode: value as WeatherPrefs["clockMode"] }),
    }),
  );

  const intensitySlider = track(
    createSliderControl(components, {
      label: "Animation intensity",
      min: 25,
      max: 150,
      step: 5,
      value: 100,
      integer: true,
      format: { suffix: "%" },
      onDragValue: (live) => {
        if (live === null) return;
        pendingIntensity = live / 100;
        if (intensitySaveTimer !== null) window.clearTimeout(intensitySaveTimer);
        intensitySaveTimer = window.setTimeout(() => {
          intensitySaveTimer = null;
          if (pendingIntensity !== null) {
            savePrefs({ intensity: pendingIntensity });
            pendingIntensity = null;
          }
        }, 120);
      },
      onCommit: (next) => {
        if (intensitySaveTimer !== null) {
          window.clearTimeout(intensitySaveTimer);
          intensitySaveTimer = null;
        }
        pendingIntensity = null;
        savePrefs({ intensity: next / 100 });
      },
    }),
  );

  const fxSelectGrid = el("div", "lws-grid-2");
  fxSelectGrid.append(
    makeField("Effect placement", layerModeSelect.element),
    makeField("Temperature unit", unitSelect.element),
    makeField("Reduced motion", reducedMotionSelect.element),
    makeField("HUD clock", clockModeSelect.element),
  );

  const fxSwitchStack = el("div", "lws-switch-stack");
  fxSwitchStack.append(
    makeSwitchRow("Lightning flashes", lightningSwitch),
    makeSwitchRow("Indoor hearth glow", indoorWarmthSwitch),
    makeSwitchRow("Subtle depth parallax", parallaxSwitch),
    makeSwitchRow("Blend scene changes", transitionsSwitch),
    makeSwitchRow("Pause motion", pauseSwitch),
    makeSwitchRow("Show forecast on HUD", forecastSwitch),
  );

  const resetPositionBtn = el("button", "lws-btn lws-btn-sm", "Reset floating HUD position");
  resetPositionBtn.type = "button";
  resetPositionBtn.addEventListener("click", () => {
    sendToBackend({ type: "reset_widget_position" });
  });

  effectsCard.append(intensitySlider.element, fxSelectGrid, fxSwitchStack, resetPositionBtn);
  atmospherePanel.appendChild(effectsCard);

  // Soundscape Mixer Card
  const soundEnabledSwitch = track(
    createSwitchControl(components, {
      checked: false,
      size: "md",
      ariaLabel: "Ambient soundscape",
      onChange: (checked) => savePrefs({ soundEnabled: checked }),
    }),
  );
  const soundAcousticsBadge = makeBadge("Off", "neutral");
  const soundCard = makeCard("Ambient soundscape", soundAcousticsBadge.el, soundEnabledSwitch.element);

  const activeLayersBox = el("div", "lws-layer-panel");
  const activeLayersHead = el("div", "lws-layer-head");
  activeLayersHead.appendChild(el("span", "lws-section-label", "Active audio layers"));
  const activeLayersAcoustics = el("span", "lws-hint");
  activeLayersHead.appendChild(activeLayersAcoustics);
  const activeLayerChips = el("div", "lws-layer-chips");
  activeLayersBox.append(activeLayersHead, activeLayerChips);

  const soundMixPresetSelect = track(
    createSelectControl(components, {
      value: "balanced",
      ariaLabel: "Acoustic mix preset",
      searchThreshold: 99,
      options: [
        { value: "balanced", label: "Balanced" },
        { value: "asmr", label: "ASMR (intimate & close)" },
        { value: "cinematic", label: "Cinematic (wide & dramatic)" },
        { value: "study", label: "Study (gentle background)" },
      ],
      onChange: (value) => savePrefs({ soundMixPreset: value as SoundscapeMixPreset }),
    }),
  );

  const soundBiomeSelect = track(
    createSelectControl(components, {
      value: "auto",
      ariaLabel: "Biome ambience",
      searchThreshold: 12,
      options: [
        { value: "auto", label: "Auto (match location)" },
        { value: "none", label: "None (weather only)" },
        { value: "coastal", label: "Coastal ocean" },
        { value: "forest", label: "Forest & woodland" },
        { value: "water", label: "Brook & river" },
        { value: "urban", label: "City dusk" },
        { value: "cozy-interior", label: "Cozy interior" },
        { value: "alpine", label: "Alpine ridge" },
        { value: "desert", label: "Arid desert" },
        { value: "nautical", label: "Open sea / ship deck" },
      ],
      onChange: (value) => savePrefs({ soundBiomeOverride: value as SoundscapeBiomeOverride }),
    }),
  );

  const soundHearthSelect = track(
    createSelectControl(components, {
      value: "auto",
      ariaLabel: "Cozy hearth",
      searchThreshold: 99,
      options: [
        { value: "auto", label: "Auto (cozy interiors)" },
        { value: "on", label: "Always on" },
        { value: "off", label: "Off" },
      ],
      onChange: (value) => savePrefs({ soundHearthMode: value as SoundscapeHearthMode }),
    }),
  );

  const soundSelectGrid = el("div", "lws-grid-2");
  soundSelectGrid.append(
    makeField("Mix preset", soundMixPresetSelect.element),
    makeField("Biome ambience", soundBiomeSelect.element),
    makeField("Cozy hearth", soundHearthSelect.element),
  );

  const makeVolumeSlider = (channel: SoundVolumeChannel, label: string, initialPercent: number) =>
    track(
      createSliderControl(components, {
        label,
        min: 0,
        max: 100,
        step: 1,
        value: initialPercent,
        integer: true,
        format: { suffix: "%" },
        onDragValue: (live) => {
          if (live === null) return;
          const existing = volumeSaveTimers.get(channel);
          if (existing !== undefined) window.clearTimeout(existing);
          volumeSaveTimers.set(
            channel,
            window.setTimeout(() => {
              volumeSaveTimers.delete(channel);
              savePrefs({ [channel]: live / 100 });
            }, 90),
          );
        },
        onCommit: (next) => {
          const existing = volumeSaveTimers.get(channel);
          if (existing !== undefined) {
            window.clearTimeout(existing);
            volumeSaveTimers.delete(channel);
          }
          savePrefs({ [channel]: next / 100 });
        },
      }),
    );

  const masterVolSlider = makeVolumeSlider("soundVolume", "Master volume", 55);
  const rainVolSlider = makeVolumeSlider("rainVolume", "Rain", 100);
  const windVolSlider = makeVolumeSlider("windVolume", "Wind", 100);
  const thunderVolSlider = makeVolumeSlider("thunderVolume", "Thunder", 100);
  const ambienceVolSlider = makeVolumeSlider("ambienceVolume", "Ambience & phenomena", 100);

  const volumeStack = el("div", "lws-slider-stack");
  volumeStack.append(
    masterVolSlider.element,
    rainVolSlider.element,
    windVolSlider.element,
    thunderVolSlider.element,
    ambienceVolSlider.element,
  );

  const soundOptionsDetails = el("details", "lws-sub-details");
  const soundOptionsSummary = el("summary", undefined, "Acoustic & layer toggles");
  const soundOptionsBody = el("div", "lws-details-body");

  const soundWarmthSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Soft ASMR warmth",
      onChange: (checked) => savePrefs({ soundWarmthEnabled: checked }),
    }),
  );
  const soundDuckSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Duck during TTS / voice playback",
      onChange: (checked) => savePrefs({ soundDuckOnTts: checked }),
    }),
  );
  const soundBackgroundSwitch = track(
    createSwitchControl(components, {
      checked: false,
      ariaLabel: "Keep playing in background tabs",
      onChange: (checked) => savePrefs({ soundPlayInBackground: checked }),
    }),
  );
  const waterSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Ocean & brook water",
      onChange: (checked) => savePrefs({ waterEnabled: checked }),
    }),
  );
  const wildlifeSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Wildlife & nature calls",
      onChange: (checked) => savePrefs({ wildlifeEnabled: checked }),
    }),
  );
  const airBedSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Air bed / room tone",
      onChange: (checked) => savePrefs({ airBedEnabled: checked }),
    }),
  );
  const phenomenaAudioSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Phenomena & wind chimes",
      onChange: (checked) => savePrefs({ phenomenaAudioEnabled: checked }),
    }),
  );

  const soundTogglesStack = el("div", "lws-switch-stack");
  soundTogglesStack.append(
    makeSwitchRow("Soft ASMR warmth", soundWarmthSwitch),
    makeSwitchRow("Duck during TTS / voice", soundDuckSwitch),
    makeSwitchRow("Keep playing in background tabs", soundBackgroundSwitch),
    makeSwitchRow("Ocean & brook water", waterSwitch),
    makeSwitchRow("Wildlife & nature calls", wildlifeSwitch),
    makeSwitchRow("Air bed / room tone", airBedSwitch),
    makeSwitchRow("Phenomena & wind chimes", phenomenaAudioSwitch),
  );
  soundOptionsBody.appendChild(soundTogglesStack);
  soundOptionsDetails.append(soundOptionsSummary, soundOptionsBody);

  soundCard.append(activeLayersBox, soundSelectGrid, volumeStack, soundOptionsDetails);
  atmospherePanel.appendChild(soundCard);

  // Per-Chat Custom Ambient Loop (Collapsible card)
  const customTrackBadge = makeBadge("None", "neutral");
  const customTrackSection = makeDetailsCard("Per-chat custom ambient loop", false, customTrackBadge.el);

  const customTrackHint = el(
    "p",
    "lws-hint",
    "Attach a personal MP3, OGG, or WAV loop (up to 6 MB) for this chat.",
  );
  const customTrackFileInput = el("input");
  customTrackFileInput.type = "file";
  customTrackFileInput.accept = "audio/*";
  customTrackFileInput.hidden = true;

  const customTrackBtnRow = el("div", "lws-btn-row");
  const customTrackUploadBtn = el("button", "lws-btn", "Upload audio loop…");
  customTrackUploadBtn.type = "button";
  customTrackUploadBtn.addEventListener("click", () => customTrackFileInput.click());

  const customTrackClearBtn = el("button", "lws-btn lws-btn-danger", "Remove");
  customTrackClearBtn.type = "button";
  customTrackClearBtn.hidden = true;
  customTrackClearBtn.addEventListener("click", () => {
    void confirmAction({
      title: "Remove custom ambient loop?",
      message: "This removes the uploaded ambient audio track from the current chat.",
      confirmLabel: "Remove track",
      destructive: true,
    }).then((ok) => {
      if (!ok) return;
      sendToBackend({ type: "clear_custom_track" });
    });
  });
  customTrackBtnRow.append(customTrackUploadBtn, customTrackClearBtn);

  const customTrackControls = el("div", "lws-stack");
  customTrackControls.hidden = true;

  const customTrackEnabledSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Play custom track",
      onChange: (checked) => sendToBackend({ type: "update_custom_track", enabled: checked }),
    }),
  );

  const customTrackRoutingSelect = track(
    createSelectControl(components, {
      value: "room",
      ariaLabel: "Acoustic routing",
      searchThreshold: 99,
      options: [
        { value: "room", label: "Room / interior (unmuffled)" },
        { value: "exterior", label: "Exterior (follows shelter acoustics)" },
      ],
      onChange: (value) =>
        sendToBackend({ type: "update_custom_track", routing: value as CustomAmbientTrackRouting }),
    }),
  );

  const customTrackVolumeSlider = track(
    createSliderControl(components, {
      label: "Track volume",
      min: 0,
      max: 100,
      step: 1,
      value: 65,
      integer: true,
      format: { suffix: "%" },
      onDragValue: (live) => {
        if (live === null) return;
        if (customTrackVolumeTimer !== null) window.clearTimeout(customTrackVolumeTimer);
        customTrackVolumeTimer = window.setTimeout(() => {
          customTrackVolumeTimer = null;
          sendToBackend({ type: "update_custom_track", volume: live / 100 });
        }, 90);
      },
      onCommit: (next) => {
        if (customTrackVolumeTimer !== null) {
          window.clearTimeout(customTrackVolumeTimer);
          customTrackVolumeTimer = null;
        }
        sendToBackend({ type: "update_custom_track", volume: next / 100 });
      },
    }),
  );

  customTrackFileInput.addEventListener("change", () => {
    const file = customTrackFileInput.files?.[0];
    customTrackFileInput.value = "";
    if (!file) return;
    if (file.size === 0) {
      explicitError = "Selected audio file is empty.";
      syncNotice();
      return;
    }
    if (file.size > MAX_CUSTOM_TRACK_BYTES) {
      explicitError = "Custom ambient track must be 6 MB or smaller.";
      syncNotice();
      return;
    }
    explicitError = null;
    syncNotice();
    void file
      .arrayBuffer()
      .then((buffer) => {
        const base64 = arrayBufferToBase64(buffer);
        sendToBackend({
          type: "upload_custom_track",
          name: file.name,
          base64,
          routing: customTrackRoutingSelect.getValue() as CustomAmbientTrackRouting,
        });
      })
      .catch(() => {
        explicitError = "Could not read the selected audio file.";
        syncNotice();
      });
  });

  customTrackControls.append(
    makeSwitchRow("Play custom track", customTrackEnabledSwitch),
    makeField("Acoustic routing", customTrackRoutingSelect.element),
    customTrackVolumeSlider.element,
  );
  customTrackSection.body.append(customTrackHint, customTrackFileInput, customTrackBtnRow, customTrackControls);
  atmospherePanel.appendChild(customTrackSection.details);

  // =========================================================================
  // TAB 3: TRACKING (Mode + Sidecar AI + Legacy Prompt + Reference Macros)
  // =========================================================================

  const trackingCard = makeCard("Scene tracking");

  const trackingModeSelect = track(
    createSelectControl(components, {
      value: "sidecar",
      ariaLabel: "Tracking mode",
      searchThreshold: 99,
      options: [
        {
          value: "sidecar",
          label: "Background sidecar AI",
          sublabel: "Prompt-cache friendly · zero tags in prose",
        },
        {
          value: "tags",
          label: "Legacy XML tags",
          sublabel: "Main model emits <weather-state> tags",
        },
      ],
      onChange: (value) => savePrefs({ trackingMode: value as WeatherTrackingMode }),
    }),
  );

  const sensoryCuesSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Include sensory and shift cues in prompt",
      onChange: (checked) => savePrefs({ includeSensoryCues: checked }),
    }),
  );

  trackingCard.append(
    makeField("Tracking mode", trackingModeSelect.element),
    makeSwitchRow(
      "Include sensory & shift cues in prompt",
      sensoryCuesSwitch,
      "Adds compact weather transition deltas and atmospheric cues when the scene changes.",
    ),
  );
  trackingPanel.appendChild(trackingCard);

  // Sidecar AI Card
  const sidecarStatusBadge = makeBadge("Ready", "success");
  const sidecarCard = makeCard("Sidecar AI", sidecarStatusBadge.el);
  const sidecarHint = el(
    "p",
    "lws-hint",
    "Runs after each reply with reasoning off and injects only the current scene state at the end of context.",
  );

  const sidecarConnectionSelect = track(
    createSelectControl(components, {
      value: "",
      ariaLabel: "Sidecar connection profile",
      placeholder: "Active / default connection",
      searchThreshold: 6,
      options: buildOrganizedConnectionOptions([], null, { selectedId: null }),
      onChange: (value) => savePrefs({ sidecarConnectionId: value || null }),
    }),
  );

  const clearModelBtn = el("button", "lws-link-btn", "Use profile default");
  clearModelBtn.type = "button";
  clearModelBtn.hidden = true;

  const sidecarModelControl = track(
    createModelComboboxControl(components, {
      value: "",
      connectionId: null,
      placeholder: "Use profile default model",
      browseHint: "Leave empty to use the selected connection profile's default model.",
      onChange: (trimmed) => {
        clearModelBtn.hidden = !trimmed;
        pendingModelValue = trimmed;
        if (modelSaveTimer !== null) window.clearTimeout(modelSaveTimer);
        modelSaveTimer = window.setTimeout(() => {
          modelSaveTimer = null;
          if (pendingModelValue !== null) {
            savePrefs({ sidecarModel: pendingModelValue || null });
            pendingModelValue = null;
          }
        }, 250);
      },
    }),
  );

  clearModelBtn.addEventListener("click", () => {
    if (modelSaveTimer !== null) {
      window.clearTimeout(modelSaveTimer);
      modelSaveTimer = null;
    }
    pendingModelValue = null;
    sidecarModelControl.setValue("");
    clearModelBtn.hidden = true;
    savePrefs({ sidecarModel: null });
  });

  const sidecarTriggerSelect = track(
    createSelectControl(components, {
      value: "every-turn",
      ariaLabel: "Extraction cadence",
      searchThreshold: 99,
      options: [
        { value: "every-turn", label: "Every assistant turn" },
        { value: "smart", label: "Smart (on scene/time shifts)" },
        { value: "every-n-turns", label: "Every N assistant turns" },
        { value: "manual-only", label: "Manual only" },
      ],
      onChange: (value) => savePrefs({ sidecarTriggerMode: value as SidecarTriggerMode }),
    }),
  );

  const sidecarIntervalStepper = track(
    createStepperControl(components, {
      value: 2,
      min: 1,
      max: 20,
      step: 1,
      integer: true,
      ariaLabel: "Extract every N turns",
      onChange: (value) => savePrefs({ sidecarIntervalTurns: Math.max(1, Math.min(20, Math.round(value))) }),
    }),
  );
  const sidecarIntervalField = makeField("Extract every N turns", sidecarIntervalStepper.element);
  sidecarIntervalField.hidden = true;

  const sidecarActionRow = el("div", "lws-btn-row");
  const extractNowBtn = el("button", "lws-btn lws-btn-primary", "Analyze scene now");
  extractNowBtn.type = "button";
  extractNowBtn.addEventListener("click", () => {
    explicitError = null;
    syncNotice();
    sendToBackend({ type: "extract_now" });
  });
  const refreshProfilesBtn = el("button", "lws-btn", "Refresh profiles");
  refreshProfilesBtn.type = "button";
  refreshProfilesBtn.addEventListener("click", () => {
    sendToBackend({ type: "refresh_connections" });
  });
  sidecarActionRow.append(extractNowBtn, refreshProfilesBtn);

  const migrationBox = el("div", "lws-inset-box");
  const migrationRow = el("div", "lws-row");
  const migrationCopy = el("div", "lws-row-copy");
  migrationCopy.append(
    el("div", "lws-row-title", "Legacy tag migration"),
    el("div", "lws-hint", "Move inline <weather-state> tags from older messages into hidden metadata."),
  );
  const migrateTagsBtn = el("button", "lws-btn lws-btn-sm", "Migrate chat");
  migrateTagsBtn.type = "button";
  migrateTagsBtn.addEventListener("click", () => {
    explicitError = null;
    syncNotice();
    sendToBackend({ type: "migrate_chat_tags" });
  });
  migrationRow.append(migrationCopy, migrateTagsBtn);
  const migrationStatusText = el("p", "lws-hint");
  migrationStatusText.hidden = true;
  migrationBox.append(migrationRow, migrationStatusText);

  sidecarCard.append(
    sidecarHint,
    makeField("Connection profile", sidecarConnectionSelect.element),
    makeField("Model override", sidecarModelControl.element, clearModelBtn),
    makeField("Extraction cadence", sidecarTriggerSelect.element),
    sidecarIntervalField,
    sidecarActionRow,
    migrationBox,
  );
  trackingPanel.appendChild(sidecarCard);

  // Legacy Tag Prompt Card (shown only in Legacy XML mode)
  const legacyPromptCard = makeCard("Legacy tag prompt snippet");
  legacyPromptCard.hidden = true;
  const legacyCopyBtn = el("button", "lws-btn lws-btn-sm", "Copy");
  legacyCopyBtn.type = "button";
  legacyCopyBtn.addEventListener("click", () => {
    void copyTextToClipboard("{{weather_tracker}}").then((ok) => {
      if (!ok) return;
      legacyCopyBtn.textContent = "Copied";
      window.setTimeout(() => { legacyCopyBtn.textContent = "Copy"; }, 1400);
    });
  });
  const legacyCodeRow = el("div", "lws-code-row");
  legacyCodeRow.append(el("code", "lws-code-pill", "{{weather_tracker}}"), legacyCopyBtn);
  legacyPromptCard.append(
    el("p", "lws-hint", "Place this in your active character or preset system prompt so the main model emits <weather-state> tags."),
    legacyCodeRow,
  );
  trackingPanel.appendChild(legacyPromptCard);

  // Reference Macros (Collapsible, collapsed by default)
  const macrosSection = makeDetailsCard("Reference macros", false);
  const visualCopyBtn = el("button", "lws-btn lws-btn-sm", "Copy");
  visualCopyBtn.type = "button";
  visualCopyBtn.addEventListener("click", () => {
    void copyTextToClipboard("{{weather_visual_tags}}").then((ok) => {
      if (!ok) return;
      visualCopyBtn.textContent = "Copied";
      window.setTimeout(() => { visualCopyBtn.textContent = "Copy"; }, 1400);
    });
  });
  const visualRow = el("div", "lws-code-row");
  visualRow.append(el("code", "lws-code-pill", "{{weather_visual_tags}}"), visualCopyBtn);

  const macroChipsWrap = el("div", "lws-macro-chips");
  for (const macro of GRANULAR_MACROS) {
    const chip = el("button", "lws-macro-chip", macro);
    chip.type = "button";
    chip.title = `Copy ${macro}`;
    chip.addEventListener("click", () => {
      void copyTextToClipboard(macro).then((ok) => {
        if (!ok) return;
        const original = macro;
        chip.textContent = "Copied!";
        chip.dataset.copied = "true";
        window.setTimeout(() => {
          chip.textContent = original;
          delete chip.dataset.copied;
        }, 1200);
      });
    });
    macroChipsWrap.appendChild(chip);
  }
  macrosSection.body.append(
    el("p", "lws-hint", "Click any macro to copy it for prompts or image generation. Current scene state is injected automatically."),
    visualRow,
    macroChipsWrap,
  );
  trackingPanel.appendChild(macrosSection.details);

  // =========================================================================
  // TAB 4: WORLD & ALMANAC (World Config + Location Memory + Weather Chronicle)
  // =========================================================================

  const worldSaveBadge = makeBadge("Saved", "neutral");
  const worldCard = makeCard("World, calendar & climate", worldSaveBadge.el);

  const markWorldDirty = () => {
    worldDraftDirty = true;
    worldSaveBadge.set("Unsaved", "warning");
  };

  const latitudeStepper = track(
    createStepperControl(components, {
      value: DEFAULT_WORLD_CONFIG.latitude,
      min: -89,
      max: 89,
      step: 1,
      integer: false,
      ariaLabel: "Latitude degrees",
      onChange: () => {
        markWorldDirty();
        syncLatitudePresetFromValue();
      },
    }),
  );

  const latitudePresetSelect = track(
    createSelectControl(components, {
      value: "40",
      ariaLabel: "Hemisphere / region preset",
      searchThreshold: 12,
      options: [
        ...LATITUDE_PRESETS.map((p) => ({ value: String(p.latitude), label: p.label })),
        { value: "custom", label: "Custom latitude" },
      ],
      onChange: (value) => {
        if (value !== "custom") {
          latitudeStepper.setValue(Number(value));
          markWorldDirty();
        }
      },
    }),
  );

  const syncLatitudePresetFromValue = () => {
    const val = latitudeStepper.getValue();
    const matched = LATITUDE_PRESETS.find((p) => Math.abs(p.latitude - val) < 0.05);
    latitudePresetSelect.setValue(matched ? String(matched.latitude) : "custom");
  };

  const calendarModeSelect = track(
    createSelectControl(components, {
      value: "gregorian",
      ariaLabel: "Calendar display",
      searchThreshold: 99,
      options: [
        { value: "gregorian", label: "Gregorian (standard)" },
        { value: "day-counter", label: "Day counter (Day 1, Day 2…)" },
        { value: "fantasy", label: "Fantasy (custom 12-month)" },
        { value: "stardate", label: "Stardate (sci-fi)" },
      ],
      onChange: () => markWorldDirty(),
    }),
  );

  const eraLabelInput = el("input", "lws-input");
  eraLabelInput.type = "text";
  eraLabelInput.placeholder = "e.g. Third Age, Stardate, Year 1";
  eraLabelInput.addEventListener("input", markWorldDirty);

  const lunarCycleInput = el("input", "lws-input");
  lunarCycleInput.type = "number";
  lunarCycleInput.min = "4";
  lunarCycleInput.max = "365";
  lunarCycleInput.step = "0.1";
  lunarCycleInput.value = String(Math.round(DEFAULT_WORLD_CONFIG.lunarCycleDays * 10) / 10);
  lunarCycleInput.addEventListener("input", markWorldDirty);

  const secondMoonInput = el("input", "lws-input");
  secondMoonInput.type = "number";
  secondMoonInput.min = "4";
  secondMoonInput.max = "365";
  secondMoonInput.step = "0.1";
  secondMoonInput.value = String(DEFAULT_WORLD_CONFIG.secondMoonCycleDays);
  secondMoonInput.addEventListener("input", markWorldDirty);
  const secondMoonField = makeField("Second moon cycle (days)", secondMoonInput);
  secondMoonField.hidden = true;

  const secondMoonSwitch = track(
    createSwitchControl(components, {
      checked: false,
      ariaLabel: "Enable twin fantasy moon",
      onChange: (checked) => {
        secondMoonField.hidden = !checked;
        markWorldDirty();
      },
    }),
  );

  const climateRuleInput = el("textarea", "lws-textarea");
  climateRuleInput.rows = 2;
  climateRuleInput.placeholder = "e.g. Perpetual winter; snow never melts; temperatures stay below 28F";
  climateRuleInput.addEventListener("input", markWorldDirty);

  const saveWorldBtn = el("button", "lws-btn lws-btn-primary", "Save world settings");
  saveWorldBtn.type = "button";
  saveWorldBtn.addEventListener("click", () => {
    explicitError = null;
    syncNotice();
    worldDraftDirty = false;
    worldSaveBadge.set("Saved", "success");
    const latitude = Number(latitudeStepper.getValue());
    const lunarCycle = Number(lunarCycleInput.value);
    const secondCycle = Number(secondMoonInput.value);
    sendToBackend({
      type: "save_world_config",
      config: {
        latitude: Number.isFinite(latitude) ? latitude : DEFAULT_WORLD_CONFIG.latitude,
        calendarMode: calendarModeSelect.getValue() as WeatherCalendarMode,
        calendarEraLabel: eraLabelInput.value.trim(),
        lunarCycleDays: Number.isFinite(lunarCycle) && lunarCycle >= 4 ? lunarCycle : DEFAULT_WORLD_CONFIG.lunarCycleDays,
        secondMoonEnabled: secondMoonSwitch.getValue(),
        secondMoonCycleDays: Number.isFinite(secondCycle) && secondCycle >= 4 ? secondCycle : DEFAULT_WORLD_CONFIG.secondMoonCycleDays,
        climateRule: climateRuleInput.value.trim(),
      },
    });
  });

  const worldGrid = el("div", "lws-grid-2");
  worldGrid.append(
    makeField("Region preset", latitudePresetSelect.element),
    makeField("Latitude (°)", latitudeStepper.element),
    makeField("Calendar display", calendarModeSelect.element),
    makeField("Era / prefix label", eraLabelInput),
    makeField("Lunar cycle (days)", lunarCycleInput),
    secondMoonField,
  );

  worldCard.append(
    el("p", "lws-hint", "Set per-chat hemisphere astronomy, custom calendars, lunar cycles, and climate rules."),
    worldGrid,
    makeSwitchRow("Enable twin fantasy moon", secondMoonSwitch),
    makeField("World climate rule", climateRuleInput),
    saveWorldBtn,
  );
  worldPanel.appendChild(worldCard);

  // Remembered Locations (Collapsible)
  const locationCountBadge = makeBadge("0 saved", "neutral");
  const locationsSection = makeDetailsCard("Remembered locations", true, locationCountBadge.el);
  const locationBar = el("div", "lws-row");
  const locationBarHint = el("span", "lws-hint", "Locations remembered in this chat for climate continuity.");
  const clearLocationsBtn = el("button", "lws-link-btn", "Clear all");
  clearLocationsBtn.type = "button";
  clearLocationsBtn.addEventListener("click", () => {
    void confirmAction({
      title: "Clear location climate memory?",
      message: "LumiWeather will forget all remembered location climates for this chat.",
      confirmLabel: "Clear all",
      destructive: true,
    }).then((ok) => {
      if (!ok) return;
      sendToBackend({ type: "clear_location_memory" });
    });
  });
  locationBar.append(locationBarHint, clearLocationsBtn);
  const locationMemoryList = el("div", "lws-chip-list");
  locationsSection.body.append(locationBar, locationMemoryList);
  worldPanel.appendChild(locationsSection.details);

  // Weather Chronicle / Almanac Card
  const almanacRefreshBtn = el("button", "lws-btn lws-btn-sm", "Refresh");
  almanacRefreshBtn.type = "button";
  almanacRefreshBtn.addEventListener("click", () => {
    sendToBackend({ type: "request_almanac" });
  });
  const almanacStatsBadge = makeBadge("0 scenes", "neutral");
  const almanacCard = makeCard("Weather chronicle", almanacStatsBadge.el, almanacRefreshBtn);
  const almanacMetaText = el("p", "lws-hint", "Chronological weather log for this chat. Lock any entry to revisit it.");
  const almanacList = el("div", "lws-almanac-list");
  almanacCard.append(almanacMetaText, almanacList);
  worldPanel.appendChild(almanacCard);

  // =========================================================================
  // Helpers to populate manual editor & sync state
  // =========================================================================

  const applyStateToManualEditor = (state: WeatherState | null) => {
    if (!state) {
      manualConditionSelect.setValue("clear");
      manualPaletteSelect.setValue("day");
      manualSeasonSelect.setValue("");
      manualExposureSelect.setValue("outdoor");
      manualPhenomenonSelect.setValue("none");
      manualWindDirectionSelect.setValue("none");
      locationInput.value = "";
      dateInput.value = "";
      timeInput.value = "";
      temperatureInput.value = "";
      windInput.value = "";
      summaryInput.value = "";
      forecastInput.value = "";
      manualIntensitySlider.setValue(30);
      return;
    }

    manualConditionSelect.setValue(state.condition);
    manualPaletteSelect.setValue(state.palette);
    manualSeasonSelect.setValue(state.seasonOverride ?? "");
    manualExposureSelect.setValue(state.exposure ?? "outdoor");
    manualPhenomenonSelect.setValue(state.phenomenon ?? "none");
    manualWindDirectionSelect.setValue(state.windDirection ?? "none");
    if (document.activeElement !== locationInput) locationInput.value = state.location;
    if (document.activeElement !== dateInput) dateInput.value = state.date;
    if (document.activeElement !== timeInput) timeInput.value = state.time;
    if (document.activeElement !== temperatureInput) temperatureInput.value = state.temperature;
    if (document.activeElement !== windInput) windInput.value = state.wind;
    if (document.activeElement !== summaryInput) summaryInput.value = state.summary;
    if (document.activeElement !== forecastInput) forecastInput.value = encodeForecastText(state.forecast);
    manualIntensitySlider.setValue(Math.round(state.intensity * 100));
  };

  const renderLiveScene = (
    prefs: WeatherPrefs,
    state: WeatherState | null,
    chatAvailable: boolean,
    worldConfig: WeatherWorldConfig,
    almanac: WeatherAlmanac | undefined,
  ) => {
    const isSidecar = (prefs.trackingMode ?? "sidecar") === "sidecar";
    const displayTemp = state ? formatTemperatureForUnit(state.temperature, prefs.temperatureUnit) : "--";
    const phase = state ? resolveHudTimePhase(state.palette, hourFromStoryTime(state.time)) : "day";

    sceneIconWrap.innerHTML = conditionIcon(state?.condition ?? "clear", phase);
    sceneTempEl.textContent = displayTemp;

    if (!state) {
      sceneLocationEl.textContent = chatAvailable ? "No scene tracked yet" : "No active chat";
      sceneConditionLine.textContent = isSidecar ? "Background sidecar ready" : "Waiting for weather-state tag";
      sceneSummaryEl.textContent = !chatAvailable
        ? "Open a chat to view or customize its weather scene."
        : isSidecar
          ? "The sidecar will analyze the story after the next reply, or click Analyze scene below."
          : "Add {{weather_tracker}} to your active prompt so the model emits <weather-state> tags.";
      sceneMetaChips.innerHTML = "";
      sceneForecastStrip.hidden = true;
      sceneStatusBadge.set(chatAvailable ? "Waiting" : "No chat", "neutral");
      sceneSyncHint.textContent = "";
    } else {
      const displayDate = formatWorldDate(state.date, worldConfig, almanac?.firstDate);
      const lunar = resolveLunarPhase(state.date, state.time, worldConfig.lunarCycleDays);
      const solar = resolveSolarArc(state.date, state.time, worldConfig.latitude);

      sceneLocationEl.textContent = state.location || "Current scene";
      const condParts = [
        formatLabelWords(state.condition),
        state.phenomenon && state.phenomenon !== "none" ? formatLabelWords(state.phenomenon) : null,
        state.exposure && state.exposure !== "outdoor" ? formatLabelWords(state.exposure) : null,
      ].filter(Boolean);
      sceneConditionLine.textContent = condParts.join(" · ");
      sceneSummaryEl.textContent = state.summary || "Ambient weather synced with the story.";

      sceneMetaChips.innerHTML = "";
      const addChip = (text: string, accent = false) => {
        const chip = el("span", `lws-meta-chip${accent ? " lws-meta-chip--accent" : ""}`, text);
        sceneMetaChips.appendChild(chip);
      };
      addChip(`${displayDate} · ${state.time}`);
      if (state.wind) {
        addChip(state.windDirection && state.windDirection !== "none" ? `${state.wind} (${state.windDirection})` : state.wind);
      }
      addChip(formatLabelWords(state.exposure ?? "outdoor"));
      if (state.phenomenon && state.phenomenon !== "none") {
        addChip(formatLabelWords(state.phenomenon), true);
      }
      if (lunar) addChip(lunar.label);
      if (solar) addChip(`☀ ${formatSolarHour(solar.sunriseHour, solar.polar)}–${formatSolarHour(solar.sunsetHour, solar.polar)}`);

      if (state.forecast.length > 0) {
        sceneForecastStrip.innerHTML = "";
        for (const entry of state.forecast.slice(0, MAX_FORECAST_DAYS)) {
          const btn = el("button", "lws-forecast-chip");
          btn.type = "button";
          btn.title = `Jump scene to ${entry.date}: ${entry.summary}`;
          const icon = el("span", "lws-forecast-chip-icon");
          icon.innerHTML = conditionIcon(entry.condition, "day");
          const dateEl = el("span", "lws-forecast-chip-date", entry.date.slice(5));
          const tempEl = el("span", "lws-forecast-chip-temp", formatTemperatureForUnit(entry.temperature, prefs.temperatureUnit));
          btn.append(icon, dateEl, tempEl);
          btn.disabled = !chatAvailable;
          btn.addEventListener("click", () => {
            explicitError = null;
            syncNotice();
            manualDraftDirty = false;
            sendToBackend({ type: "apply_forecast_day", entry });
          });
          sceneForecastStrip.appendChild(btn);
        }
        sceneForecastStrip.hidden = false;
      } else {
        sceneForecastStrip.hidden = true;
      }

      if (state.source === "manual") {
        sceneStatusBadge.set("Manual lock", "warning");
      } else {
        sceneStatusBadge.set("Story sync", "success");
      }
      sceneSyncHint.textContent = `Synced ${formatRelativeTime(state.updatedAt)}`;
    }

    sceneAnalyzeBtn.hidden = !isSidecar;
    sceneAnalyzeBtn.disabled = !chatAvailable;
    sceneSyncToggleBtn.textContent = state?.source === "manual" ? "Resume story sync" : "Lock current scene";
    sceneSyncToggleBtn.disabled = !chatAvailable || !state;
    for (const btn of stepperButtons) btn.disabled = !chatAvailable;

    if (fallbackHeaderStatus) {
      fallbackHeaderStatus.textContent = state
        ? `${formatLabelWords(state.condition)} ${displayTemp}`
        : chatAvailable
          ? "Waiting"
          : "No chat";
    }
  };

  return {
    root,
    sync(prefs, state, statusOverride, chatId = null, syncOpts) {
      const chatChanged = chatId !== currentChatId;
      currentChatId = chatId;
      currentPrefs = prefs;
      currentState = state;
      currentStatusOverride = statusOverride;

      if (chatChanged) {
        manualDraftDirty = false;
        worldDraftDirty = false;
        explicitError = null;
      }

      const chatAvailable = Boolean(chatId);
      const isSidecar = (prefs.trackingMode ?? "sidecar") === "sidecar";
      const worldConfig = syncOpts?.worldConfig ?? currentWorldConfig;
      currentWorldConfig = worldConfig;
      const locationMemory = syncOpts?.locationMemory ?? [];
      const almanac = syncOpts?.almanac;
      const customTrack = syncOpts?.customTrack ?? null;
      const soundProfile = syncOpts?.soundProfile ?? null;

      syncNotice();

      // Update tab indicator dots
      const sceneDot = tabDots.get("scene");
      if (sceneDot) {
        sceneDot.hidden = state?.source !== "manual";
        sceneDot.dataset.tone = "warning";
      }
      const atmoDot = tabDots.get("atmosphere");
      if (atmoDot) {
        atmoDot.hidden = !prefs.soundEnabled;
        atmoDot.dataset.tone = "success";
      }
      const trackingDot = tabDots.get("tracking");
      if (trackingDot) {
        const st = syncOpts?.extractionStatus;
        trackingDot.hidden = st !== "running" && st !== "error";
        trackingDot.dataset.tone = st === "error" ? "error" : "primary";
      }

      // --- Tab 1: Scene ---
      renderLiveScene(prefs, state, chatAvailable, worldConfig, almanac);

      const matchedPresetId = matchWeatherScenePreset(state);
      const matchedPreset = matchedPresetId
        ? WEATHER_SCENE_PRESETS.find((preset) => preset.id === matchedPresetId) ?? null
        : null;
      presetsBadge.set(
        matchedPreset ? matchedPreset.label : `${WEATHER_SCENE_PRESETS.length} presets`,
        matchedPreset ? "primary" : "neutral",
      );
      for (const [presetId, btn] of presetButtons) {
        btn.dataset.active = String(matchedPresetId === presetId);
        btn.disabled = !chatAvailable;
      }

      const isManual = state?.source === "manual";
      manualBadge.set(isManual ? "Manual lock" : "Story sync", isManual ? "warning" : "neutral");
      manualOverrideSwitch.setValue(isManual);
      manualOverrideSwitch.setDisabled(!chatAvailable);
      applyManualBtn.disabled = !chatAvailable;
      resumeSyncBtn.disabled = !chatAvailable || !isManual;
      manualConditionSelect.setDisabled(!chatAvailable);
      manualPaletteSelect.setDisabled(!chatAvailable);
      manualSeasonSelect.setDisabled(!chatAvailable);
      manualExposureSelect.setDisabled(!chatAvailable);
      manualPhenomenonSelect.setDisabled(!chatAvailable);
      manualWindDirectionSelect.setDisabled(!chatAvailable);
      manualIntensitySlider.setDisabled(!chatAvailable);
      locationInput.disabled = !chatAvailable;
      dateInput.disabled = !chatAvailable;
      timeInput.disabled = !chatAvailable;
      temperatureInput.disabled = !chatAvailable;
      windInput.disabled = !chatAvailable;
      summaryInput.disabled = !chatAvailable;
      forecastInput.disabled = !chatAvailable;

      if (!manualDraftDirty) {
        applyStateToManualEditor(state);
      }

      // --- Tab 2: FX & Audio ---
      effectsMasterSwitch.setValue(prefs.effectsEnabled);
      efficiencyBadge.el.hidden = !syncOpts?.efficiencyMode;
      lightningSwitch.setValue(prefs.lightningFlashEnabled);
      indoorWarmthSwitch.setValue(prefs.indoorWarmthEnabled !== false);
      parallaxSwitch.setValue(prefs.parallaxEnabled !== false);
      transitionsSwitch.setValue(prefs.transitionsEnabled);
      pauseSwitch.setValue(prefs.pauseEffects);
      forecastSwitch.setValue(prefs.showForecast);
      layerModeSelect.setValue(prefs.layerMode);
      unitSelect.setValue(prefs.temperatureUnit);
      reducedMotionSelect.setValue(prefs.reducedMotion);
      clockModeSelect.setValue(prefs.clockMode);
      if (pendingIntensity === null) {
        intensitySlider.setValue(Math.round(prefs.intensity * 100));
      }

      const soundOn = Boolean(prefs.soundEnabled);
      soundEnabledSwitch.setValue(soundOn);
      soundMixPresetSelect.setValue(prefs.soundMixPreset ?? "balanced");
      soundBiomeSelect.setValue(prefs.soundBiomeOverride ?? "auto");
      soundHearthSelect.setValue(prefs.soundHearthMode ?? "auto");
      soundWarmthSwitch.setValue(prefs.soundWarmthEnabled !== false);
      soundDuckSwitch.setValue(prefs.soundDuckOnTts !== false);
      soundBackgroundSwitch.setValue(Boolean(prefs.soundPlayInBackground));
      waterSwitch.setValue(prefs.waterEnabled !== false);
      wildlifeSwitch.setValue(prefs.wildlifeEnabled !== false);
      airBedSwitch.setValue(prefs.airBedEnabled !== false);
      phenomenaAudioSwitch.setValue(prefs.phenomenaAudioEnabled !== false);

      if (!volumeSaveTimers.has("soundVolume")) masterVolSlider.setValue(Math.round((prefs.soundVolume ?? 0.55) * 100));
      if (!volumeSaveTimers.has("rainVolume")) rainVolSlider.setValue(Math.round((prefs.rainVolume ?? 1) * 100));
      if (!volumeSaveTimers.has("windVolume")) windVolSlider.setValue(Math.round((prefs.windVolume ?? 1) * 100));
      if (!volumeSaveTimers.has("thunderVolume")) thunderVolSlider.setValue(Math.round((prefs.thunderVolume ?? 1) * 100));
      if (!volumeSaveTimers.has("ambienceVolume")) ambienceVolSlider.setValue(Math.round((prefs.ambienceVolume ?? 1) * 100));

      const activeSoundSummary = describeActiveSoundscapeLayers(soundProfile, customTrack);
      activeLayerChips.innerHTML = "";
      if (!soundOn) {
        soundAcousticsBadge.set("Off", "neutral");
        activeLayersAcoustics.textContent = "Muted";
        activeLayerChips.appendChild(el("span", "lws-hint", "Enable Ambient soundscape to hear live weather & biome audio."));
      } else {
        const expLabel = formatLabelWords(state?.exposure ?? "outdoor");
        const mixLabel = formatLabelWords(prefs.soundMixPreset ?? "balanced");
        soundAcousticsBadge.set("Live", "success");
        activeLayersAcoustics.textContent = activeSoundSummary.acoustics || `${expLabel} · ${mixLabel}`;
        if (activeSoundSummary.layers.length === 0) {
          activeLayerChips.appendChild(el("span", "lws-hint", "Quiet scene — waiting for weather or biome ambience."));
        } else {
          for (const layer of activeSoundSummary.layers) {
            const chip = el("span", "lws-layer-chip", layer.label);
            chip.dataset.kind = layer.kind;
            activeLayerChips.appendChild(chip);
          }
        }
      }

      customTrackUploadBtn.disabled = !chatAvailable;
      if (customTrack) {
        const kb = Math.max(1, Math.round(customTrack.sizeBytes / 1024));
        customTrackBadge.set(customTrack.enabled ? "Active" : "Paused", customTrack.enabled ? "primary" : "neutral");
        customTrackHint.textContent = `${customTrack.name} (${kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`})`;
        customTrackClearBtn.hidden = false;
        customTrackClearBtn.disabled = !chatAvailable;
        customTrackControls.hidden = false;
        customTrackEnabledSwitch.setValue(customTrack.enabled);
        customTrackEnabledSwitch.setDisabled(!chatAvailable);
        customTrackRoutingSelect.setValue(customTrack.routing);
        customTrackRoutingSelect.setDisabled(!chatAvailable);
        if (customTrackVolumeTimer === null) {
          customTrackVolumeSlider.setValue(Math.round(customTrack.volume * 100));
        }
        customTrackVolumeSlider.setDisabled(!chatAvailable);
      } else {
        customTrackBadge.set("None", "neutral");
        customTrackHint.textContent = "Attach a personal MP3, OGG, or WAV loop (up to 6 MB) for this chat.";
        customTrackClearBtn.hidden = true;
        customTrackControls.hidden = true;
      }

      // --- Tab 3: Tracking ---
      trackingModeSelect.setValue(isSidecar ? "sidecar" : "tags");
      sensoryCuesSwitch.setValue(prefs.includeSensoryCues !== false);
      sidecarCard.hidden = !isSidecar;
      legacyPromptCard.hidden = isSidecar;

      if (syncOpts?.connections) currentConnections = syncOpts.connections;
      if (syncOpts && "connectionOrganization" in syncOpts) {
        currentConnectionOrg = syncOpts.connectionOrganization ?? null;
      }

      const selectedConnId = prefs.sidecarConnectionId ?? "";
      sidecarConnectionSelect.setOptions(
        buildOrganizedConnectionOptions(currentConnections, currentConnectionOrg, {
          selectedId: selectedConnId || null,
        }),
      );
      sidecarConnectionSelect.setValue(selectedConnId);

      const desiredModel = prefs.sidecarModel ?? "";
      if (pendingModelValue === null) {
        sidecarModelControl.setValue(desiredModel);
        clearModelBtn.hidden = !desiredModel;
      }
      sidecarModelControl.setConnectionId(selectedConnId || null);

      const triggerMode = prefs.sidecarTriggerMode ?? "every-turn";
      sidecarTriggerSelect.setValue(triggerMode);
      sidecarIntervalField.hidden = triggerMode !== "every-n-turns";
      sidecarIntervalStepper.setValue(prefs.sidecarIntervalTurns ?? 2);

      const extractionStatus = syncOpts?.extractionStatus ?? "idle";
      if (extractionStatus === "running") {
        sidecarStatusBadge.set("Analyzing…", "primary");
      } else if (extractionStatus === "error") {
        sidecarStatusBadge.set("Error", "error");
      } else {
        sidecarStatusBadge.set("Ready", "success");
      }
      extractNowBtn.disabled = !chatAvailable || extractionStatus === "running";
      extractNowBtn.textContent = extractionStatus === "running" ? "Analyzing…" : "Analyze scene now";
      sceneAnalyzeBtn.disabled = !chatAvailable || extractionStatus === "running";
      sceneAnalyzeBtn.textContent = extractionStatus === "running" ? "Analyzing…" : "Analyze scene";

      const migrationStatus = syncOpts?.migrationStatus ?? "idle";
      migrateTagsBtn.disabled = !chatAvailable || migrationStatus === "running";
      migrateTagsBtn.textContent = migrationStatus === "running" ? "Migrating…" : "Migrate chat";
      if (syncOpts?.migrationDetail) {
        migrationStatusText.textContent = syncOpts.migrationDetail;
        migrationStatusText.hidden = false;
      } else if (syncOpts?.extractionDetail && extractionStatus === "error") {
        migrationStatusText.textContent = syncOpts.extractionDetail;
        migrationStatusText.hidden = false;
      } else {
        migrationStatusText.hidden = true;
      }

      // --- Tab 4: World & Almanac ---
      if (!worldDraftDirty) {
        worldSaveBadge.set("Saved", "neutral");
        latitudeStepper.setValue(worldConfig.latitude);
        syncLatitudePresetFromValue();
        calendarModeSelect.setValue(worldConfig.calendarMode);
        if (document.activeElement !== eraLabelInput) eraLabelInput.value = worldConfig.calendarEraLabel;
        if (document.activeElement !== lunarCycleInput) {
          lunarCycleInput.value = String(Math.round(worldConfig.lunarCycleDays * 10) / 10);
        }
        secondMoonSwitch.setValue(worldConfig.secondMoonEnabled);
        secondMoonField.hidden = !worldConfig.secondMoonEnabled;
        if (document.activeElement !== secondMoonInput) {
          secondMoonInput.value = String(Math.round(worldConfig.secondMoonCycleDays * 10) / 10);
        }
        if (document.activeElement !== climateRuleInput) climateRuleInput.value = worldConfig.climateRule;
      }

      latitudePresetSelect.setDisabled(!chatAvailable);
      latitudeStepper.setDisabled(!chatAvailable);
      calendarModeSelect.setDisabled(!chatAvailable);
      eraLabelInput.disabled = !chatAvailable;
      lunarCycleInput.disabled = !chatAvailable;
      secondMoonSwitch.setDisabled(!chatAvailable);
      secondMoonInput.disabled = !chatAvailable;
      climateRuleInput.disabled = !chatAvailable;
      saveWorldBtn.disabled = !chatAvailable;

      // Remembered locations
      locationCountBadge.set(`${locationMemory.length} saved`, locationMemory.length > 0 ? "primary" : "neutral");
      clearLocationsBtn.hidden = locationMemory.length === 0;
      clearLocationsBtn.disabled = !chatAvailable;
      locationMemoryList.innerHTML = "";
      if (locationMemory.length === 0) {
        locationMemoryList.appendChild(el("span", "lws-hint", "No locations remembered yet for this chat."));
      } else {
        for (const entry of locationMemory) {
          const chip = el("span", "lws-chip");
          const temp = formatTemperatureForUnit(entry.temperature, prefs.temperatureUnit);
          chip.appendChild(el("span", undefined, `${entry.location} · ${formatLabelWords(entry.condition)} ${temp}`));
          const removeBtn = el("button", undefined, "×");
          removeBtn.type = "button";
          removeBtn.title = `Forget ${entry.location}`;
          removeBtn.setAttribute("aria-label", `Forget ${entry.location}`);
          removeBtn.disabled = !chatAvailable;
          removeBtn.addEventListener("click", () => {
            sendToBackend({ type: "clear_location_memory", location: entry.location });
          });
          chip.appendChild(removeBtn);
          locationMemoryList.appendChild(chip);
        }
      }

      // Weather Chronicle / Almanac
      almanacRefreshBtn.disabled = !chatAvailable;
      const entries = almanac?.entries ?? [];
      const daysElapsed = almanac?.daysElapsed ?? 0;
      almanacStatsBadge.set(
        entries.length === 0 ? "0 scenes" : `${daysElapsed}d · ${entries.length}`,
        entries.length > 0 ? "primary" : "neutral",
      );
      almanacMetaText.textContent =
        entries.length === 0
          ? "No weather milestones logged in this chat yet."
          : `${daysElapsed} story day${daysElapsed === 1 ? "" : "s"} elapsed across ${entries.length} tracked scene${entries.length === 1 ? "" : "s"}.`;
      almanacList.innerHTML = "";
      if (entries.length === 0) {
        almanacList.appendChild(el("span", "lws-hint", "Milestones appear automatically as your story's weather shifts."));
      } else {
        for (const entry of [...entries].reverse()) {
          const row = el("div", "lws-almanac-row");
          const icon = el("span", "lws-almanac-icon");
          icon.innerHTML = conditionIcon(entry.condition, "day");
          const main = el("div", "lws-almanac-main");
          const top = el("div", "lws-almanac-top", `${entry.displayDate} · ${entry.time} · ${entry.location}`);
          const temp = formatTemperatureForUnit(entry.temperature, prefs.temperatureUnit);
          const sub = el(
            "div",
            "lws-almanac-sub",
            `${formatLabelWords(entry.condition)} ${temp}${entry.deltaSummary ? ` · ${entry.deltaSummary}` : ` · ${entry.summary}`}`,
          );
          main.append(top, sub);

          const lockBtn = el("button", "lws-btn lws-btn-sm", "Lock");
          lockBtn.type = "button";
          lockBtn.title = "Lock this chat to this historical scene";
          lockBtn.disabled = !chatAvailable;
          lockBtn.addEventListener("click", () => {
            explicitError = null;
            syncNotice();
            manualDraftDirty = false;
            sendToBackend({ type: "set_manual_state", state: { ...entry.state, source: "manual" } });
          });

          row.append(icon, main, lockBtn);
          almanacList.appendChild(row);
        }
      }
    },
    reportError(message) {
      explicitError = message;
      syncNotice();
    },
    clearError() {
      explicitError = null;
      syncNotice();
    },
    destroy() {
      if (intensitySaveTimer !== null) window.clearTimeout(intensitySaveTimer);
      if (pendingIntensity !== null) {
        savePrefs({ intensity: pendingIntensity });
        pendingIntensity = null;
      }
      if (modelSaveTimer !== null) {
        window.clearTimeout(modelSaveTimer);
        modelSaveTimer = null;
      }
      if (pendingModelValue !== null) {
        savePrefs({ sidecarModel: pendingModelValue || null });
        pendingModelValue = null;
      }
      if (customTrackVolumeTimer !== null) {
        window.clearTimeout(customTrackVolumeTimer);
        customTrackVolumeTimer = null;
      }
      for (const timer of volumeSaveTimers.values()) window.clearTimeout(timer);
      volumeSaveTimers.clear();
      for (const control of destroyables) {
        try {
          control.destroy();
        } catch {
          // Best-effort cleanup
        }
      }
      destroyables.length = 0;
      root.remove();
    },
  };
}
