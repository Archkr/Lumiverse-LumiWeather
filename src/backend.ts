declare const spindle: import("lumiverse-spindle-types").SpindleAPI;

import type {
  BackendToFrontend,
  ConnectionProfileSummary,
  CustomAmbientTrackConfig,
  CustomAmbientTrackSlot,
  FrontendToBackend,
  LocationClimateMemoryEntry,
  SoundscapeSampleKey,
  WeatherPrefs,
  WeatherState,
  WeatherWorldConfig,
} from "./types";
import { buildWeatherAlmanac } from "./almanac";
import { formatForecastEntry } from "./forecast-utils";
import {
  DEFAULT_PREFS,
  WEATHER_CUSTOM_TRACKS_VAR,
  WEATHER_CUSTOM_TRACK_VAR,
  WEATHER_LOCATION_MEMORY_VAR,
  WEATHER_MANUAL_STATE_VAR,
  WEATHER_STATE_VAR,
  WEATHER_WORLD_CONFIG_VAR,
  clamp,
  formatTemperatureForUnit,
  getActivePhenomena,
  makeDefaultWeatherState,
  normalizeCustomAmbientTrackConfig,
  normalizeCustomAmbientTracks,
  normalizePrefs,
  normalizeStoredWeatherState,
  applyManualWeatherState,
  applyStoryWeatherState,
  normalizeWeatherTag,
} from "./shared";
import { selectEffectiveWeatherState } from "./state-utils";
import { makeWeatherLumiStateSnapshot } from "./lumi-state";
import { injectWeatherInstruction, injectWeatherSceneState } from "./prompt-injection";
import {
  buildSidecarExtractionMessages,
  parseSidecarExtractionResponse,
  shouldRunSidecarExtraction,
  type SidecarTurn,
} from "./sidecar-extractor";
import {
  buildMessageWeatherMetadata,
  extractMessageWeatherMetadata,
  hasSameStoryScene,
  planWeatherTagMigration,
  rebuildStoryWeatherState,
  resolveMessageTimestamp,
} from "./story-history";
import { buildTagDedupeKey } from "./tag-dedupe";
import { extractLastWeatherTag } from "./tag-utils";
import { advanceWeatherStateByStep, applyForecastDayToState } from "./time-stepper";
import { formatSolarHour, resolveDiurnalState, resolveLunarPhase, resolveSolarArc } from "./time-utils";
import { EXTENSION_VERSION, LUMI_STATE_CAPABILITIES } from "./version";
import { buildWeatherVisualTags } from "./visual-tags";
import {
  buildPromptInstruction,
  buildStaticStateMacro,
  buildTrackerMacro,
  buildWeatherTagExample,
} from "./weather-prompt";
import {
  DEFAULT_WORLD_CONFIG,
  formatWorldDate,
  normalizeLocationKey,
  normalizeLocationMemory,
  normalizeWorldConfig,
  recordLocationClimate,
} from "./world-config";

const PREFS_FILE = "weather_prefs.json";
const WEATHER_REVISION_VAR = "lumi_weather_state_revision_v1";
const WEATHER_FORMAT_MACROS = ["story_weather_format", "weather_format"] as const;
const WEATHER_TRACKER_MACROS = ["story_weather_tracker", "weather_tracker", "story_weather"] as const;
const WEATHER_STATE_MACROS = ["story_weather_state", "weather_state"] as const;
const WEATHER_VISUAL_TAGS_MACROS = ["story_weather_visual_tags", "weather_visual_tags"] as const;
const GRANULAR_WEATHER_MACROS = [
  { name: "weather_location", description: "Current LumiWeather scene location" },
  { name: "weather_date", description: "Current LumiWeather story date (formatted in active calendar)" },
  { name: "weather_time", description: "Current LumiWeather story time" },
  { name: "weather_condition", description: "Current LumiWeather weather condition" },
  { name: "weather_summary", description: "Current LumiWeather scene summary phrase" },
  { name: "weather_temp", description: "Current LumiWeather temperature in preferred unit" },
  { name: "weather_season", description: "Current LumiWeather story season" },
  { name: "weather_exposure", description: "Current LumiWeather spatial exposure (outdoor, indoor, etc.)" },
  { name: "weather_phenomenon", description: "Current LumiWeather primary atmospheric phenomenon" },
  { name: "weather_phenomena", description: "All stacked LumiWeather atmospheric phenomena (comma-separated)" },
  { name: "weather_biome", description: "Current LumiWeather venue/world biome" },
  { name: "weather_phase", description: "Current LumiWeather diurnal phase (dawn, day, dusk, night)" },
  { name: "weather_moon", description: "Current LumiWeather lunar phase and illumination" },
  { name: "weather_forecast", description: "Current LumiWeather multi-day forecast strip" },
  { name: "weather_sunrise", description: "Computed sunrise time for the story date and latitude" },
  { name: "weather_sunset", description: "Computed sunset time for the story date and latitude" },
  { name: "weather_days_elapsed", description: "Story days elapsed since the first tracked weather scene" },
] as const;
const TAG_DEDUPE_TTL_MS = 10 * 60 * 1000;
const HISTORY_RECONCILE_DELAY_MS = 150;

type BackendSession = {
  activeChatId: string | null;
  activeChatRequest: number;
};

const sessions = new Map<string, BackendSession>();
const processedTags = new Map<string, { attrs: string; timestamp: number; chatId: string }>();
const historyReconcileTimers = new Map<string, ReturnType<typeof setTimeout>>();
const operationQueues = new Map<string, Promise<unknown>>();
const activeExtractions = new Map<string, AbortController>();
const suppressedMetadataEdits = new Map<string, number>();
const previousStatesByChat = new Map<string, WeatherState>();
const almanacMetaByChat = new Map<string, { firstDate: string | null; daysElapsed: number }>();

const METADATA_EDIT_SUPPRESS_MS = 2500;
const SIDECAR_TIMEOUT_MS = 25000;

const AUDIO_SAMPLE_PATHS: Record<SoundscapeSampleKey, string> = {
  coastal_surf: "audio/coastal_surf.mp3",
  brook: "audio/brook.mp3",
  hearth: "audio/hearth.mp3",
  gulls: "audio/gulls.mp3",
  foghorn: "audio/foghorn.mp3",
  rain_light: "audio/rain_light.mp3",
  rain_heavy: "audio/rain_heavy.mp3",
  rain_window: "audio/rain_window.mp3",
  wind_gale: "audio/wind_gale.mp3",
  night_meadow: "audio/night_meadow.mp3",
  underwater_current: "audio/underwater_current.mp3",
  train_cabin: "audio/train_cabin.mp3",
  thunder_distant: "audio/thunder_distant.mp3",
  festival_crowd: "audio/festival_crowd.mp3",
  nightlife_pulse: "audio/nightlife_pulse.mp3",
  tavern_ambience: "audio/tavern_ambience.mp3",
  market_plaza: "audio/market_plaza.mp3",
  starship_hull: "audio/starship_hull.mp3",
  swamp_night: "audio/swamp_night.mp3",
  cathedral_draft: "audio/cathedral_draft.mp3",
  industrial_hum: "audio/industrial_hum.mp3",
};

const MAX_CUSTOM_TRACK_BYTES = 6 * 1024 * 1024;
const BASE64_PAYLOAD_RE = /^[A-Za-z0-9+/]+={0,2}$/;

function resolveTrackSlot(slot?: unknown): CustomAmbientTrackSlot {
  return slot === 1 ? 1 : slot === 2 ? 2 : 0;
}

function customTrackStoragePath(chatId: string, slot: CustomAmbientTrackSlot = 0): string {
  const safe = chatId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80);
  return slot === 0 ? `custom_tracks/${safe}.b64` : `custom_tracks/${safe}_slot${slot}.b64`;
}

function estimateBase64ByteLength(cleaned: string): number {
  if (!cleaned || cleaned.length % 4 !== 0 || !BASE64_PAYLOAD_RE.test(cleaned)) return 0;
  const padding = cleaned.endsWith("==") ? 2 : cleaned.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((cleaned.length * 3) / 4) - padding);
}

async function loadCustomTracksConfig(chatId: string): Promise<(CustomAmbientTrackConfig | null)[]> {
  const rawMulti = await spindle.variables.local.get(chatId, WEATHER_CUSTOM_TRACKS_VAR);
  if (rawMulti) {
    try {
      return normalizeCustomAmbientTracks(JSON.parse(rawMulti));
    } catch {
      // Fall through to legacy single-track lookup
    }
  }
  const rawLegacy = await spindle.variables.local.get(chatId, WEATHER_CUSTOM_TRACK_VAR);
  if (!rawLegacy) return [null, null, null];
  try {
    return normalizeCustomAmbientTracks(JSON.parse(rawLegacy));
  } catch {
    return [null, null, null];
  }
}

async function saveCustomTracksConfig(chatId: string, tracks: (CustomAmbientTrackConfig | null)[]): Promise<void> {
  await spindle.variables.local.set(chatId, WEATHER_CUSTOM_TRACKS_VAR, JSON.stringify(tracks));
  if (tracks[0]) {
    await spindle.variables.local.set(chatId, WEATHER_CUSTOM_TRACK_VAR, JSON.stringify(tracks[0]));
  } else {
    await spindle.variables.local.delete(chatId, WEATHER_CUSTOM_TRACK_VAR);
  }
}

async function loadCustomTrackAudioBase64(chatId: string, slot: CustomAmbientTrackSlot = 0): Promise<string | null> {
  if (typeof spindle.storage?.read !== "function") return null;
  try {
    const encoded = await spindle.storage.read(customTrackStoragePath(chatId, slot));
    const trimmed = typeof encoded === "string" ? encoded.trim() : "";
    return trimmed.length > 0 ? trimmed : null;
  } catch {
    return null;
  }
}

async function loadAudioSampleBase64(key: SoundscapeSampleKey): Promise<string | null> {
  const storagePath = AUDIO_SAMPLE_PATHS[key];
  if (!storagePath || typeof spindle.storage?.readBinary !== "function") return null;
  try {
    const bytes = await spindle.storage.readBinary(storagePath);
    if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0) return null;
    return Buffer.from(bytes).toString("base64");
  } catch {
    return null;
  }
}

function extractUserId(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const value = payload as Record<string, unknown>;
  const candidates = [value.userId, value.user_id];
  const found = candidates.find((candidate) => typeof candidate === "string" && candidate.trim());
  return typeof found === "string" ? found : null;
}

function resolveUsersForChat(chatId: string, explicitUserId?: string): string[] {
  if (explicitUserId) return [explicitUserId];
  const matched = [...sessions.entries()]
    .filter(([, session]) => session.activeChatId === chatId)
    .map(([userId]) => userId);
  if (matched.length > 0) return matched;
  return sessions.size === 1 ? [...sessions.keys()] : [];
}

function cancelActiveExtraction(chatId: string): void {
  const controller = activeExtractions.get(chatId);
  if (!controller) return;
  activeExtractions.delete(chatId);
  try {
    controller.abort();
  } catch {
    // Ignore abort errors on already-settled controllers
  }
}

function isSuppressedMetadataEdit(chatId: string, messageId?: string | null): boolean {
  if (!messageId) return false;
  const key = `${chatId}:${messageId}`;
  const expiresAt = suppressedMetadataEdits.get(key);
  if (!expiresAt) return false;
  if (Date.now() > expiresAt) {
    suppressedMetadataEdits.delete(key);
    return false;
  }
  suppressedMetadataEdits.delete(key);
  return true;
}

async function listConnectionProfiles(userId?: string): Promise<ConnectionProfileSummary[]> {
  if (typeof spindle.connections?.list !== "function") return [];
  try {
    const rawProfiles = await spindle.connections.list(userId);
    if (!Array.isArray(rawProfiles)) return [];
    return rawProfiles.map((profile) => ({
      id: profile.id,
      name: profile.name || profile.model || profile.id,
      provider: profile.provider || "",
      model: profile.model || "",
      isDefault: Boolean(profile.is_default),
    }));
  } catch (error: unknown) {
    spindle.log.warn(`LumiWeather could not list connection profiles: ${error instanceof Error ? error.message : String(error)}`);
    return [];
  }
}

async function pushConnections(userId: string): Promise<void> {
  const profiles = await listConnectionProfiles(userId);
  send(userId, { type: "connections", profiles });
}

/** Keep read/modify/write operations from overwriting another pending edit. */
async function runSerialized<T>(key: string, operation: () => Promise<T>): Promise<T> {
  const previous = operationQueues.get(key) ?? Promise.resolve();
  const next = previous.catch(() => {}).then(operation);
  operationQueues.set(key, next);
  try {
    return await next;
  } finally {
    if (operationQueues.get(key) === next) operationQueues.delete(key);
  }
}

function getSession(userId: string): BackendSession {
  const existing = sessions.get(userId);
  if (existing) return existing;
  const next = { activeChatId: null, activeChatRequest: 0 };
  sessions.set(userId, next);
  return next;
}

function pruneProcessedTags(now = Date.now()): void {
  for (const [key, tag] of processedTags) {
    if (now - tag.timestamp > TAG_DEDUPE_TTL_MS) processedTags.delete(key);
  }
}

function clearProcessedChatTags(chatId: string): void {
  for (const [key, tag] of processedTags) {
    if (tag.chatId === chatId) processedTags.delete(key);
  }
}

function rememberHistoryTags(
  userId: string,
  chatId: string,
  messages: Parameters<typeof rebuildStoryWeatherState>[0],
): void {
  pruneProcessedTags();
  for (const message of messages) {
    const role = message.role ?? (message.is_user ? "user" : "assistant");
    if (role !== "assistant" || !message.id || typeof message.content !== "string") continue;
    const tag = extractLastWeatherTag(message.content);
    if (!tag) continue;
    processedTags.set(JSON.stringify([userId, chatId, message.id]), {
      attrs: buildTagDedupeKey(tag.attrs), timestamp: Date.now(), chatId,
    });
  }
}

function pushMacroValues(): void {
  const formatValue = buildWeatherTagExample();
  const trackerValue = buildTrackerMacro();
  const stateValue = buildStaticStateMacro();

  for (const macroName of WEATHER_FORMAT_MACROS) spindle.updateMacroValue(macroName, formatValue);
  for (const macroName of WEATHER_TRACKER_MACROS) spindle.updateMacroValue(macroName, trackerValue);
  for (const macroName of WEATHER_STATE_MACROS) spindle.updateMacroValue(macroName, stateValue);
  for (const macroName of WEATHER_VISUAL_TAGS_MACROS) spindle.updateMacroValue(macroName, "");
  for (const { name } of GRANULAR_WEATHER_MACROS) spindle.updateMacroValue(name, "");
}

function updateGranularMacros(
  state: WeatherState | null,
  worldConfig: WeatherWorldConfig,
  daysElapsed: number,
  firstStoryDate: string | null,
  tempUnit: WeatherPrefs["temperatureUnit"] = "fahrenheit",
): void {
  if (!state) {
    for (const { name } of GRANULAR_WEATHER_MACROS) spindle.updateMacroValue(name, "");
    return;
  }
  const lunar = resolveLunarPhase(state.date, state.time, worldConfig.lunarCycleDays);
  const arc = resolveSolarArc(state.date, state.time, worldConfig.latitude);
  const displayDate = formatWorldDate(state.date, worldConfig, firstStoryDate);
  const values: Record<(typeof GRANULAR_WEATHER_MACROS)[number]["name"], string> = {
    weather_location: state.location,
    weather_date: displayDate,
    weather_time: state.time,
    weather_condition: state.condition,
    weather_summary: state.summary,
    weather_temp: formatTemperatureForUnit(state.temperature, tempUnit),
    weather_season: state.season,
    weather_exposure: state.exposure ?? "outdoor",
    weather_phenomenon: state.phenomenon ?? "none",
    weather_phenomena: getActivePhenomena(state).join(", ") || "none",
    weather_biome: state.biome ?? "auto",
    weather_phase: resolveDiurnalState(state.palette, state.date, state.time, worldConfig.latitude).phase,
    weather_moon: `${lunar.label} (${Math.round(lunar.illumination * 100)}%)`,
    weather_forecast: state.forecast.map(formatForecastEntry).join(" | "),
    weather_sunrise: formatSolarHour(arc.sunriseHour, arc.polar),
    weather_sunset: formatSolarHour(arc.sunsetHour, arc.polar),
    weather_days_elapsed: String(daysElapsed),
  };
  for (const [name, value] of Object.entries(values)) {
    spindle.updateMacroValue(name, value);
  }
}

function extractChatId(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const value = payload as Record<string, unknown>;
  const nestedChat = value.chat && typeof value.chat === "object" ? (value.chat as Record<string, unknown>) : null;
  const candidates = [value.chatId, value.chat_id, nestedChat?.id];
  const chatId = candidates.find((candidate) => typeof candidate === "string" && candidate.trim());
  return typeof chatId === "string" ? chatId : null;
}

function send(userId: string, message: BackendToFrontend): void {
  spindle.sendToFrontend(message, userId);
}

async function loadPrefs(userId: string): Promise<WeatherPrefs> {
  try {
    const stored = await spindle.userStorage.getJson<WeatherPrefs>(PREFS_FILE, {
      userId,
      fallback: DEFAULT_PREFS,
    });
    return normalizePrefs(stored);
  } catch {
    return normalizePrefs(DEFAULT_PREFS);
  }
}

async function savePrefs(userId: string, prefs: WeatherPrefs): Promise<void> {
  await spindle.userStorage.setJson(PREFS_FILE, prefs, { userId });
}

async function loadStoryWeatherState(chatId: string): Promise<WeatherState | null> {
  const raw = await spindle.variables.local.get(chatId, WEATHER_STATE_VAR);
  if (!raw) return null;
  try {
    return normalizeStoredWeatherState(JSON.parse(raw));
  } catch {
    return null;
  }
}

async function saveStoryWeatherState(chatId: string, state: WeatherState): Promise<void> {
  await spindle.variables.local.set(chatId, WEATHER_STATE_VAR, JSON.stringify(state));
}

async function clearStoryWeatherState(chatId: string): Promise<void> {
  await spindle.variables.local.delete(chatId, WEATHER_STATE_VAR);
}

async function loadManualWeatherState(chatId: string): Promise<WeatherState | null> {
  const raw = await spindle.variables.local.get(chatId, WEATHER_MANUAL_STATE_VAR);
  if (!raw) return null;
  try {
    return normalizeStoredWeatherState(JSON.parse(raw));
  } catch {
    return null;
  }
}

async function saveManualWeatherState(chatId: string, state: WeatherState): Promise<void> {
  await spindle.variables.local.set(chatId, WEATHER_MANUAL_STATE_VAR, JSON.stringify(state));
}

async function clearManualWeatherState(chatId: string): Promise<void> {
  await spindle.variables.local.delete(chatId, WEATHER_MANUAL_STATE_VAR);
}

async function loadEffectiveWeatherState(chatId: string): Promise<WeatherState | null> {
  const storyState = await loadStoryWeatherState(chatId);
  const manualState = await loadManualWeatherState(chatId);
  return selectEffectiveWeatherState(storyState, manualState);
}

async function loadWorldConfig(chatId: string): Promise<WeatherWorldConfig> {
  const raw = await spindle.variables.local.get(chatId, WEATHER_WORLD_CONFIG_VAR);
  if (!raw) return { ...DEFAULT_WORLD_CONFIG, fantasyMonths: [...DEFAULT_WORLD_CONFIG.fantasyMonths] };
  try {
    return normalizeWorldConfig(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_WORLD_CONFIG, fantasyMonths: [...DEFAULT_WORLD_CONFIG.fantasyMonths] };
  }
}

async function saveWorldConfig(chatId: string, config: WeatherWorldConfig): Promise<void> {
  await spindle.variables.local.set(chatId, WEATHER_WORLD_CONFIG_VAR, JSON.stringify(config));
}

async function loadLocationMemory(chatId: string): Promise<LocationClimateMemoryEntry[]> {
  const raw = await spindle.variables.local.get(chatId, WEATHER_LOCATION_MEMORY_VAR);
  if (!raw) return [];
  try {
    return normalizeLocationMemory(JSON.parse(raw));
  } catch {
    return [];
  }
}

async function saveLocationMemory(chatId: string, memory: LocationClimateMemoryEntry[]): Promise<void> {
  await spindle.variables.local.set(chatId, WEATHER_LOCATION_MEMORY_VAR, JSON.stringify(memory));
}

async function recordLocationForChat(chatId: string, state: WeatherState | null): Promise<LocationClimateMemoryEntry[]> {
  const existing = await loadLocationMemory(chatId);
  const next = recordLocationClimate(existing, state);
  if (JSON.stringify(next) !== JSON.stringify(existing)) {
    await saveLocationMemory(chatId, next);
  }
  return next;
}

async function loadWeatherRevision(chatId: string): Promise<number> {
  const raw = await spindle.variables.local.get(chatId, WEATHER_REVISION_VAR);
  if (!raw) return 0;
  try {
    const parsed = JSON.parse(raw) as { revision?: unknown };
    const revision = Number(parsed?.revision);
    return Number.isFinite(revision) ? Math.max(0, Math.round(revision)) : 0;
  } catch {
    return 0;
  }
}

async function bumpWeatherRevision(chatId: string): Promise<number> {
  const current = await loadWeatherRevision(chatId);
  const revision = Math.max(Date.now(), current + 1);
  await spindle.variables.local.set(chatId, WEATHER_REVISION_VAR, JSON.stringify({ schemaVersion: 1, revision }));
  return revision;
}

async function publishWeatherState(
  chatId: string | null,
  state?: WeatherState | null,
  revision?: number,
  userId?: string,
  activeChatRequest?: number,
): Promise<void> {
  const resolvedState = chatId ? state === undefined ? await loadEffectiveWeatherState(chatId) : state : null;
  const storedRevision = chatId ? revision ?? await loadWeatherRevision(chatId) : 0;
  const resolvedRevision = storedRevision || resolvedState?.updatedAt || 0;
  const worldConfig = chatId ? await loadWorldConfig(chatId) : DEFAULT_WORLD_CONFIG;
  const almanacMeta = chatId ? almanacMetaByChat.get(chatId) : undefined;
  const daysElapsed = almanacMeta?.daysElapsed ?? 0;
  const firstStoryDate = almanacMeta?.firstDate ?? null;
  let tempUnit: WeatherPrefs["temperatureUnit"] = "fahrenheit";
  if (userId !== undefined) {
    const session = getSession(userId);
    if (session.activeChatId !== chatId) return;
    if (activeChatRequest !== undefined && session.activeChatRequest !== activeChatRequest) return;
    try {
      tempUnit = (await loadPrefs(userId)).temperatureUnit;
    } catch {
      // Fallback to default unit
    }
  }
  const visualTags = buildWeatherVisualTags(resolvedState);
  for (const macroName of WEATHER_VISUAL_TAGS_MACROS) {
    spindle.updateMacroValue(macroName, visualTags);
  }
  updateGranularMacros(resolvedState, worldConfig, daysElapsed, firstStoryDate, tempUnit);
  spindle.rpcPool.sync(
    "state.current",
    makeWeatherLumiStateSnapshot(
      chatId,
      resolvedState,
      resolvedRevision,
      EXTENSION_VERSION,
      Date.now(),
      worldConfig,
      daysElapsed,
      firstStoryDate,
    ),
    { requires: [] },
  );
}

async function reconcileStoryWeatherState(
  userId: string,
  chatId: string,
  notifyFrontend = true,
  history?: Parameters<typeof rebuildStoryWeatherState>[0],
): Promise<WeatherState | null> {
  const previousStory = await loadStoryWeatherState(chatId);
  const messages = history ?? await spindle.chat.getMessages(chatId);
  const worldConfig = await loadWorldConfig(chatId);
  const almanac = buildWeatherAlmanac(messages, worldConfig);
  almanacMetaByChat.set(chatId, { firstDate: almanac.firstDate, daysElapsed: almanac.daysElapsed });

  // Missing timestamps have no new observation time; avoid revision churn on replay.
  const rebuiltStory = rebuildStoryWeatherState(messages, previousStory?.updatedAt);
  const unchanged = hasSameStoryScene(previousStory, rebuiltStory)
    && previousStory?.updatedAt === rebuiltStory?.updatedAt;
  const nextStory = unchanged ? previousStory : rebuiltStory;
  const changed = nextStory !== previousStory;

  if (changed) {
    if (previousStory) previousStatesByChat.set(chatId, previousStory);
    if (nextStory) await saveStoryWeatherState(chatId, nextStory);
    else await clearStoryWeatherState(chatId);
    clearProcessedChatTags(chatId);
  }

  const effective = (await loadManualWeatherState(chatId)) ?? nextStory;
  const revision = changed ? await bumpWeatherRevision(chatId) : await loadWeatherRevision(chatId);
  rememberHistoryTags(userId, chatId, messages);
  if (notifyFrontend) {
    await publishWeatherState(chatId, effective, revision, userId);
    if (getSession(userId).activeChatId === chatId) {
      send(userId, { type: "almanac", chatId, almanac });
      send(userId, { type: "active_chat_state", chatId, state: effective });
    }
  }
  return effective;
}

function scheduleStoryWeatherReconcile(userId: string, chatId: string): void {
  const key = `${userId}:${chatId}`;
  const existing = historyReconcileTimers.get(key);
  if (existing) clearTimeout(existing);
  historyReconcileTimers.set(key, setTimeout(() => {
    historyReconcileTimers.delete(key);
    void runSerialized(`chat:${chatId}`, () => reconcileStoryWeatherState(userId, chatId)).catch((error: unknown) => {
      spindle.log.warn(`LumiWeather history reconciliation failed: ${error instanceof Error ? error.message : String(error)}`);
    });
  }, HISTORY_RECONCILE_DELAY_MS));
}

async function resolveActiveChatId(userId: string, candidate?: string | null): Promise<string | null> {
  const session = getSession(userId);
  if (typeof candidate === "string" && candidate.trim()) {
    session.activeChatId = candidate;
    return candidate;
  }
  if (candidate === null) {
    session.activeChatId = null;
    return null;
  }
  if (session.activeChatId) return session.activeChatId;

  try {
    const activeChatRequest = session.activeChatRequest;
    const active = await spindle.chats.getActive(userId);
    if (session.activeChatRequest !== activeChatRequest) return session.activeChatId;
    session.activeChatId = active?.id ?? null;
    return session.activeChatId;
  } catch {
    return null;
  }
}

/** A scene edit may finish after a switch; its target must not change selection. */
async function resolveWeatherEditChatId(userId: string, candidate?: string | null): Promise<string | null> {
  if (typeof candidate === "string" && candidate.trim()) return candidate;
  if (candidate === null) return null;
  return resolveActiveChatId(userId);
}

async function pushActiveChatState(userId: string, explicitChatId?: string | null, requestId?: number): Promise<void> {
  const session = getSession(userId);
  const activeChatRequest = ++session.activeChatRequest;
  const chatId = await resolveActiveChatId(userId, explicitChatId);
  if (session.activeChatRequest !== activeChatRequest) return;
  if (!chatId) {
    await publishWeatherState(null, null, 0, userId, activeChatRequest);
    send(userId, {
      type: "world_config",
      chatId: null,
      config: { ...DEFAULT_WORLD_CONFIG, fantasyMonths: [...DEFAULT_WORLD_CONFIG.fantasyMonths] },
      locationMemory: [],
    });
    send(userId, {
      type: "almanac",
      chatId: null,
      almanac: { entries: [], daysElapsed: 0, firstDate: null, locationsVisited: [] },
    });
    send(userId, { type: "custom_track_config", chatId: null, track: null });
    send(userId, { type: "active_chat_state", chatId: null, state: null, requestId });
    return;
  }

  await runSerialized(`chat:${chatId}`, async () => {
    let state: WeatherState | null;
    let messages: Awaited<ReturnType<typeof spindle.chat.getMessages>> = [];
    try {
      messages = await spindle.chat.getMessages(chatId);
      state = await reconcileStoryWeatherState(userId, chatId, false, messages);
    } catch (error: unknown) {
      spindle.log.warn(`LumiWeather could not verify chat history: ${error instanceof Error ? error.message : String(error)}`);
      state = await loadEffectiveWeatherState(chatId);
    }
    const worldConfig = await loadWorldConfig(chatId);
    const locationMemory = await loadLocationMemory(chatId);
    const customTracks = await loadCustomTracksConfig(chatId);
    const almanac = buildWeatherAlmanac(messages, worldConfig);
    almanacMetaByChat.set(chatId, { firstDate: almanac.firstDate, daysElapsed: almanac.daysElapsed });
    await publishWeatherState(chatId, state, undefined, userId, activeChatRequest);
    if (session.activeChatRequest !== activeChatRequest || session.activeChatId !== chatId) return;
    send(userId, { type: "world_config", chatId, config: worldConfig, locationMemory });
    send(userId, { type: "almanac", chatId, almanac });
    send(userId, { type: "custom_track_config", chatId, track: customTracks[0] ?? null, tracks: customTracks });
    send(userId, {
      type: "active_chat_state",
      chatId,
      state,
      requestId,
    });
  });
}

spindle.frontendCapabilities?.declare("message_tag_interceptor");

spindle.rpcPool.sync("contract.v1", {
  schemaVersion: 1,
  protocol: "lumi_state.v1",
  extension: "lumi_weather",
  extensionVersion: EXTENSION_VERSION,
  capabilities: [...LUMI_STATE_CAPABILITIES],
  endpoints: { public: "lumi_weather.state.current" },
  channels: [{
    endpoint: "lumi_weather.state.current",
    schema: "lumi_state.snapshot.v1",
    visibility: "public",
    requires: [],
    mode: "sync",
  }],
}, { requires: [] });

void publishWeatherState(null);

for (const name of WEATHER_FORMAT_MACROS) {
  spindle.registerMacro({
    name,
    category: "extension:lumiweather",
    description: "Example weather-state tag format",
    returnType: "string",
    handler: "",
  });
}

for (const name of WEATHER_TRACKER_MACROS) {
  spindle.registerMacro({
    name,
    category: "extension:lumiweather",
    description: "Weather HUD scene tracking instructions",
    returnType: "string",
    handler: "",
  });
}

for (const name of WEATHER_STATE_MACROS) {
  spindle.registerMacro({
    name,
    category: "extension:lumiweather",
    description: "Current LumiWeather scene state summary",
    returnType: "string",
    handler: "",
  });
}

for (const name of WEATHER_VISUAL_TAGS_MACROS) {
  spindle.registerMacro({
    name,
    category: "extension:lumiweather",
    description: "Comma-separated visual art descriptors for the active weather scene",
    returnType: "string",
    handler: "",
  });
}

for (const { name, description } of GRANULAR_WEATHER_MACROS) {
  spindle.registerMacro({
    name,
    category: "extension:lumiweather",
    description,
    returnType: "string",
    handler: "",
  });
}

pushMacroValues();

function notifyExtractionStatus(
  chatId: string,
  status: "idle" | "running" | "error",
  userIds: string[],
  detail?: string,
): void {
  for (const uid of userIds) {
    if (getSession(uid).activeChatId === chatId) {
      send(uid, { type: "extraction_status", chatId, status, detail });
    }
  }
}

async function extractWeatherForChat(options: {
  chatId: string;
  userId?: string;
  targetMessageId?: string;
  fallbackContent?: string;
  generationType?: string;
  force?: boolean;
}): Promise<WeatherState | null> {
  const { chatId, targetMessageId, fallbackContent, generationType, force = false } = options;
  if (typeof spindle.generate?.quiet !== "function") return null;

  const userIds = resolveUsersForChat(chatId, options.userId);
  const primaryUserId = options.userId ?? userIds[0];
  const prefs = await loadPrefs(primaryUserId ?? "");
  if (!force && (prefs.trackingMode ?? "sidecar") !== "sidecar") return null;

  // Cancel any stale extraction for this chat before starting a fresh one.
  cancelActiveExtraction(chatId);
  const controller = new AbortController();
  activeExtractions.set(chatId, controller);
  const timeout = setTimeout(() => {
    try {
      controller.abort();
    } catch {
      // Ignore abort errors
    }
  }, SIDECAR_TIMEOUT_MS);

  try {
    const rawMessages = await spindle.chat.getMessages(chatId);
    if (controller.signal.aborted || activeExtractions.get(chatId) !== controller) return null;

    const ordered = rawMessages
      .map((entry, originalIndex) => ({ entry, originalIndex }))
      .sort((left, right) => {
        const leftIndex = Number.isFinite(left.entry.index_in_chat) ? left.entry.index_in_chat : left.originalIndex;
        const rightIndex = Number.isFinite(right.entry.index_in_chat) ? right.entry.index_in_chat : right.originalIndex;
        return leftIndex - rightIndex || left.originalIndex - right.originalIndex;
      })
      .map(({ entry }) => entry);

    let targetIndex = -1;
    if (targetMessageId) {
      targetIndex = ordered.findIndex((entry) => entry.id === targetMessageId);
    }
    if (targetIndex < 0) {
      for (let i = ordered.length - 1; i >= 0; i -= 1) {
        const entry = ordered[i]!;
        const role = entry.role ?? (entry.is_user ? "user" : "assistant");
        if (role === "assistant") {
          targetIndex = i;
          break;
        }
      }
    }
    if (targetIndex < 0) return null;

    const targetMessage = ordered[targetIndex]!;
    const targetContent =
      typeof targetMessage.content === "string" && targetMessage.content.trim()
        ? targetMessage.content
        : fallbackContent ?? "";

    // If the assistant message already carried an explicit legacy weather tag and
    // this wasn't a manual re-analyze request, avoid redundant extraction.
    if (!force && targetContent && extractLastWeatherTag(targetContent)) {
      return null;
    }

    const messagesBeforeTarget = ordered.slice(0, targetIndex);
    const priorFromHistory = rebuildStoryWeatherState(messagesBeforeTarget);
    const isRewrite = generationType === "swipe" || generationType === "regenerate";
    const previousState = priorFromHistory ?? (!isRewrite ? await loadStoryWeatherState(chatId) : null);

    // Count how many assistant replies have elapsed since the last stored weather snapshot
    let assistantTurnsSinceLastSnapshot = 1;
    for (let i = targetIndex - 1; i >= 0; i -= 1) {
      const entry = ordered[i]!;
      const role = entry.role ?? (entry.is_user ? "user" : "assistant");
      if (role !== "assistant") continue;
      if (extractMessageWeatherMetadata(entry) || (typeof entry.content === "string" && extractLastWeatherTag(entry.content))) {
        break;
      }
      assistantTurnsSinceLastSnapshot += 1;
    }

    let latestUserContent = "";
    for (let i = targetIndex - 1; i >= 0; i -= 1) {
      const entry = ordered[i]!;
      const role = entry.role ?? (entry.is_user ? "user" : "assistant");
      if (role === "user" && typeof entry.content === "string") {
        latestUserContent = entry.content;
        break;
      }
    }

    const shouldRun = shouldRunSidecarExtraction({
      mode: prefs.sidecarTriggerMode ?? "every-turn",
      intervalTurns: prefs.sidecarIntervalTurns ?? 2,
      force,
      hasExistingState: previousState !== null,
      assistantTurnsSinceLastSnapshot,
      latestAssistantContent: targetContent,
      latestUserContent,
    });
    if (!shouldRun) {
      return null;
    }

    // Collect up to 3 recent non-system turns ending at the target assistant message.
    const recentTurns: SidecarTurn[] = [];
    for (let i = Math.max(0, targetIndex - 2); i <= targetIndex; i += 1) {
      const entry = ordered[i]!;
      const role = entry.role ?? (entry.is_user ? "user" : "assistant");
      if (role !== "user" && role !== "assistant") continue;
      const content = i === targetIndex ? targetContent : (typeof entry.content === "string" ? entry.content : "");
      if (!content.trim()) continue;
      recentTurns.push({ role, name: entry.name, content });
    }
    if (recentTurns.length === 0) return null;

    const worldConfig = await loadWorldConfig(chatId);
    const locationMemory = await loadLocationMemory(chatId);

    notifyExtractionStatus(chatId, "running", userIds);

    const parameters: Record<string, unknown> = { temperature: 0.1, max_tokens: 450 };
    if (prefs.sidecarModel) {
      parameters.model = prefs.sidecarModel;
    }

    const rawResult = await spindle.generate.quiet({
      type: "quiet",
      messages: buildSidecarExtractionMessages(previousState, recentTurns, {
        worldConfig,
        locationMemory,
      }),
      connection_id: prefs.sidecarConnectionId || undefined,
      reasoning: { source: "off" },
      parameters,
      userId: primaryUserId || undefined,
      signal: controller.signal,
    });

    if (controller.signal.aborted || activeExtractions.get(chatId) !== controller) return null;

    const messageTimestamp = resolveMessageTimestamp(targetMessage) ?? Date.now();
    const extracted = parseSidecarExtractionResponse(
      rawResult,
      previousState,
      messageTimestamp,
      worldConfig.latitude,
    );
    if (!extracted) {
      spindle.log.warn("LumiWeather sidecar returned an unparseable response; keeping previous scene state.");
      notifyExtractionStatus(chatId, "error", userIds, "Could not parse sidecar response");
      return null;
    }

    let finalEffective: WeatherState | null = null;
    await runSerialized(`chat:${chatId}`, async () => {
      if (controller.signal.aborted || activeExtractions.get(chatId) !== controller) return;

      // Persist per-message metadata so edit/delete/swipe/fork rewind cleanly without tags in prose.
      if (targetMessage.id && typeof spindle.chat?.updateMessage === "function") {
        try {
          const nextMetadata = buildMessageWeatherMetadata(targetMessage.metadata, targetMessage.swipe_id, extracted);
          suppressedMetadataEdits.set(`${chatId}:${targetMessage.id}`, Date.now() + METADATA_EDIT_SUPPRESS_MS);
          await spindle.chat.updateMessage(chatId, targetMessage.id, {
            metadata: nextMetadata,
            skipChunkRebuild: true,
          });
          targetMessage.metadata = nextMetadata;
        } catch (error: unknown) {
          suppressedMetadataEdits.delete(`${chatId}:${targetMessage.id}`);
          spindle.log.warn(`LumiWeather could not save per-message metadata: ${error instanceof Error ? error.message : String(error)}`);
        }
      }

      const previousStored = await loadStoryWeatherState(chatId);
      const changed =
        !hasSameStoryScene(previousStored, extracted) || previousStored?.updatedAt !== extracted.updatedAt;
      if (changed) {
        if (previousStored) previousStatesByChat.set(chatId, previousStored);
        await saveStoryWeatherState(chatId, extracted);
      }
      const nextLocationMemory = await recordLocationForChat(chatId, extracted);
      const almanac = buildWeatherAlmanac(ordered, worldConfig);
      almanacMetaByChat.set(chatId, { firstDate: almanac.firstDate, daysElapsed: almanac.daysElapsed });

      const revision = changed ? await bumpWeatherRevision(chatId) : await loadWeatherRevision(chatId);
      const effective = (await loadManualWeatherState(chatId)) ?? extracted;
      finalEffective = effective;

      if (userIds.length > 0) {
        for (const uid of userIds) {
          await publishWeatherState(chatId, effective, revision, uid);
          if (getSession(uid).activeChatId === chatId) {
            send(uid, { type: "world_config", chatId, config: worldConfig, locationMemory: nextLocationMemory });
            send(uid, { type: "almanac", chatId, almanac });
            send(uid, { type: "weather_state", chatId, state: effective });
          }
        }
      } else {
        await publishWeatherState(chatId, effective, revision);
      }
      notifyExtractionStatus(chatId, "idle", userIds);
    });

    return finalEffective;
  } catch (error: unknown) {
    if (controller.signal.aborted || (error instanceof Error && error.name === "AbortError")) {
      notifyExtractionStatus(chatId, "idle", userIds);
      return null;
    }
    const reason = error instanceof Error ? error.message : String(error);
    spindle.log.warn(`LumiWeather sidecar extraction failed: ${reason}`);
    notifyExtractionStatus(chatId, "error", userIds, reason);
    return null;
  } finally {
    clearTimeout(timeout);
    if (activeExtractions.get(chatId) === controller) {
      activeExtractions.delete(chatId);
    }
  }
}

async function migrateChatTags(userId: string, chatId: string): Promise<void> {
  if (typeof spindle.chat?.updateMessage !== "function") {
    send(userId, {
      type: "migration_result",
      chatId,
      status: "error",
      detail: "Enable the Chat Mutation permission to migrate legacy weather tags.",
    });
    return;
  }

  cancelActiveExtraction(chatId);
  send(userId, { type: "migration_result", chatId, status: "running" });

  try {
    await runSerialized(`chat:${chatId}`, async () => {
      const messages = await spindle.chat.getMessages(chatId);
      const plan = planWeatherTagMigration(messages);

      if (plan.patches.length === 0) {
        send(userId, {
          type: "migration_result",
          chatId,
          status: "done",
          migratedMessages: 0,
          tagsRemoved: 0,
        });
        return;
      }

      for (const patch of plan.patches) {
        const suppressKey = `${chatId}:${patch.messageId}`;
        suppressedMetadataEdits.set(suppressKey, Date.now() + METADATA_EDIT_SUPPRESS_MS);
        try {
          await spindle.chat.updateMessage(chatId, patch.messageId, {
            content: patch.content,
            ...(patch.swipes ? { swipes: patch.swipes } : {}),
            metadata: patch.metadata,
            skipChunkRebuild: true,
          });
        } catch (error) {
          suppressedMetadataEdits.delete(suppressKey);
          throw error;
        }
      }

      clearProcessedChatTags(chatId);
      const previousStored = await loadStoryWeatherState(chatId);
      if (plan.finalState) {
        const changed =
          !hasSameStoryScene(previousStored, plan.finalState) ||
          previousStored?.updatedAt !== plan.finalState.updatedAt;
        if (changed) {
          await saveStoryWeatherState(chatId, plan.finalState);
        }
        const revision = changed ? await bumpWeatherRevision(chatId) : await loadWeatherRevision(chatId);
        const effective = (await loadManualWeatherState(chatId)) ?? plan.finalState;
        await publishWeatherState(chatId, effective, revision, userId);
        if (getSession(userId).activeChatId === chatId) {
          send(userId, { type: "weather_state", chatId, state: effective });
        }
      }

      send(userId, {
        type: "migration_result",
        chatId,
        status: "done",
        migratedMessages: plan.migratedMessages,
        tagsRemoved: plan.tagsRemoved,
      });
    });
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    spindle.log.warn(`LumiWeather tag migration failed: ${detail}`);
    send(userId, { type: "migration_result", chatId, status: "error", detail });
  }
}

// Run after LumiBooks (90) so fallback detection sees the final surviving history.
spindle.registerInterceptor(async (messages, context) => {
  const chatId = extractChatId(context);
  const state = chatId ? await loadEffectiveWeatherState(chatId) : null;
  const userId = extractUserId(context) ?? (chatId ? resolveUsersForChat(chatId)[0] : undefined);
  const prefs = await loadPrefs(userId ?? "");
  const worldConfig = chatId ? await loadWorldConfig(chatId) : DEFAULT_WORLD_CONFIG;
  const previousState = chatId ? previousStatesByChat.get(chatId) ?? null : null;
  const firstStoryDate = chatId ? almanacMetaByChat.get(chatId)?.firstDate ?? null : null;
  const promptOptions = {
    previousState,
    includeSensoryCues: prefs.includeSensoryCues !== false,
    worldConfig,
    firstStoryDate,
  };
  if ((prefs.trackingMode ?? "sidecar") === "sidecar") {
    return injectWeatherSceneState(messages, state, promptOptions);
  }
  const instruction = buildPromptInstruction(worldConfig);
  return injectWeatherInstruction(messages, instruction, state, promptOptions);
}, 100);

const onEvent = spindle.on as unknown as (
  event: string,
  handler: (payload: unknown, userId?: string) => void,
) => () => void;

onEvent("GENERATION_ENDED", (payload, eventUserId) => {
  if (!payload || typeof payload !== "object") return;
  const event = payload as {
    chatId?: string;
    messageId?: string;
    content?: string;
    error?: string;
    generationType?: string;
  };
  if (event.error || event.generationType === "impersonate") return;
  const chatId = typeof event.chatId === "string" && event.chatId.trim() ? event.chatId : null;
  if (!chatId) return;

  void extractWeatherForChat({
    chatId,
    userId: eventUserId,
    targetMessageId: event.messageId,
    fallbackContent: event.content,
    generationType: event.generationType,
  });
});

for (const event of ["MESSAGE_EDITED", "MESSAGE_DELETED", "MESSAGE_SWIPED", "SWIPE_EDITED"] as const) {
  onEvent(event, (payload, eventUserId) => {
    const value = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
    const chatId = extractChatId(payload) ?? extractChatId(value.message);
    if (!chatId) return;

    const msgObj = value.message && typeof value.message === "object" ? (value.message as Record<string, unknown>) : null;
    const messageId =
      typeof value.messageId === "string"
        ? value.messageId
        : typeof value.message_id === "string"
          ? value.message_id
          : typeof msgObj?.id === "string"
            ? msgObj.id
            : null;
    if ((event === "MESSAGE_EDITED" || event === "SWIPE_EDITED") && isSuppressedMetadataEdit(chatId, messageId)) {
      return;
    }

    const userIds = resolveUsersForChat(chatId, eventUserId);
    for (const userId of userIds) {
      if (getSession(userId).activeChatId === chatId) scheduleStoryWeatherReconcile(userId, chatId);
    }
  });
}

onEvent("CHAT_FORKED", (payload, eventUserId) => {
  if (!payload || typeof payload !== "object") return;
  const obj = payload as Record<string, unknown>;
  const sourceChatId =
    typeof obj.sourceChatId === "string" && obj.sourceChatId.trim()
      ? obj.sourceChatId.trim()
      : typeof obj.source_chat_id === "string" && obj.source_chat_id.trim()
        ? obj.source_chat_id.trim()
        : null;
  const forkedChatId =
    typeof obj.forkedChatId === "string" && obj.forkedChatId.trim()
      ? obj.forkedChatId.trim()
      : typeof obj.forked_chat_id === "string" && obj.forked_chat_id.trim()
        ? obj.forked_chat_id.trim()
        : null;
  if (!sourceChatId || !forkedChatId || sourceChatId === forkedChatId) return;

  const userId = extractUserId(payload) ?? eventUserId ?? resolveUsersForChat(sourceChatId)[0] ?? "";
  void runSerialized(`chat:${forkedChatId}`, async () => {
    const [sourceWorldConfig, sourceLocationMemory, sourceManualState] = await Promise.all([
      loadWorldConfig(sourceChatId),
      loadLocationMemory(sourceChatId),
      loadManualWeatherState(sourceChatId),
    ]);
    await saveWorldConfig(forkedChatId, sourceWorldConfig);
    if (sourceLocationMemory.length > 0) {
      await saveLocationMemory(forkedChatId, sourceLocationMemory);
    }
    if (sourceManualState) {
      await saveManualWeatherState(forkedChatId, sourceManualState);
    }
    try {
      const forkedMessages = await spindle.chat.getMessages(forkedChatId);
      await reconcileStoryWeatherState(userId, forkedChatId, false, forkedMessages);
    } catch {
      const sourceStoryState = await loadStoryWeatherState(sourceChatId);
      if (sourceStoryState) await saveStoryWeatherState(forkedChatId, sourceStoryState);
    }
  }).catch((error: unknown) => {
    spindle.log.warn(`LumiWeather could not copy forked chat state: ${error instanceof Error ? error.message : String(error)}`);
  });
});

onEvent("USER_LOGGED_OUT", (payload, eventUserId) => {
  const loggedOutUserId = extractUserId(payload)
    ?? (typeof eventUserId === "string" && eventUserId.trim() ? eventUserId.trim() : null);
  if (!loggedOutUserId) return;

  sessions.delete(loggedOutUserId);
  for (const [timerKey, timer] of historyReconcileTimers) {
    if (timerKey.startsWith(`${loggedOutUserId}:`)) {
      clearTimeout(timer);
      historyReconcileTimers.delete(timerKey);
    }
  }
  const tagPrefix = JSON.stringify([loggedOutUserId]).slice(0, -1) + ",";
  for (const tagKey of processedTags.keys()) {
    if (tagKey.startsWith(tagPrefix)) processedTags.delete(tagKey);
  }
});

function registerCommands(): void {
  const commands = spindle.commands;
  if (!commands || typeof commands.register !== "function") return;

  try {
    commands.register([
      {
        id: "lumi_weather.open_studio",
        label: "LumiWeather: Open drawer",
        description: "Open the LumiWeather drawer tab.",
        keywords: ["weather", "lumiweather", "studio", "soundscape", "atmosphere", "open"],
        scope: "global",
      },
      {
        id: "lumi_weather.analyze_scene",
        label: "LumiWeather: Analyze scene now",
        description: "Run background sidecar extraction immediately for the active chat.",
        keywords: ["weather", "lumiweather", "analyze", "sidecar", "extract", "sync"],
        scope: "chat",
      },
      {
        id: "lumi_weather.step_hour",
        label: "LumiWeather: Advance story time (+1h)",
        description: "Step the active chat's weather clock forward by one hour.",
        keywords: ["weather", "lumiweather", "time", "advance", "hour", "clock"],
        scope: "chat",
      },
      {
        id: "lumi_weather.step_dawn",
        label: "LumiWeather: Jump to next dawn",
        description: "Advance the active chat's weather scene to the next sunrise.",
        keywords: ["weather", "lumiweather", "time", "dawn", "morning", "sunrise"],
        scope: "chat",
      },
      {
        id: "lumi_weather.resume_sync",
        label: "LumiWeather: Resume story sync",
        description: "Unlock manual override so the active chat follows the story again.",
        keywords: ["weather", "lumiweather", "resume", "unlock", "story", "sync"],
        scope: "chat",
      },
      {
        id: "lumi_weather.toggle_effects",
        label: "LumiWeather: Toggle atmospheric effects",
        description: "Enable or disable LumiWeather's animated chat weather effects.",
        keywords: ["weather", "lumiweather", "effects", "particles", "toggle"],
        scope: "global",
      },
      {
        id: "lumi_weather.toggle_soundscape",
        label: "LumiWeather: Toggle ambient soundscape",
        description: "Enable or disable LumiWeather's layered ambient soundscape.",
        keywords: ["weather", "lumiweather", "sound", "audio", "soundscape", "mute", "toggle"],
        scope: "global",
      },
    ]);

    commands.onInvoked?.(async (commandId, context, origin) => {
      const userId = origin?.userId ?? extractUserId(context) ?? resolveUsersForChat(extractChatId(context) ?? "")[0] ?? "";
      const chatId = await resolveWeatherEditChatId(userId, extractChatId(context));

      if (commandId === "lumi_weather.open_studio") {
        await spindle.ui?.openDrawerTab?.("lumiweather-studio", userId ? { userId } : undefined);
        return;
      }

      if (commandId === "lumi_weather.toggle_effects" || commandId === "lumi_weather.toggle_soundscape") {
        await runSerialized(`prefs:${userId}`, async () => {
          const currentPrefs = await loadPrefs(userId);
          const patch: Partial<WeatherPrefs> =
            commandId === "lumi_weather.toggle_effects"
              ? { effectsEnabled: !currentPrefs.effectsEnabled }
              : { soundEnabled: !currentPrefs.soundEnabled };
          const nextPrefs = normalizePrefs({ ...currentPrefs, ...patch });
          await savePrefs(userId, nextPrefs);
          send(userId, { type: "prefs", prefs: nextPrefs });
          const label =
            commandId === "lumi_weather.toggle_effects"
              ? `Atmospheric effects ${nextPrefs.effectsEnabled ? "enabled" : "disabled"}.`
              : `Ambient soundscape ${nextPrefs.soundEnabled ? "enabled" : "disabled"}.`;
          spindle.toast?.info?.(label, { title: "LumiWeather", userId: userId || undefined });
        });
        return;
      }

      if (!chatId) {
        spindle.toast?.warning?.("Open a chat first to use this LumiWeather command.", {
          title: "LumiWeather",
          userId: userId || undefined,
        });
        return;
      }

      if (commandId === "lumi_weather.analyze_scene") {
        await extractWeatherForChat({ chatId, userId, force: true });
        return;
      }

      if (commandId === "lumi_weather.step_hour" || commandId === "lumi_weather.step_dawn") {
        const step = commandId === "lumi_weather.step_dawn" ? "next-dawn" : "+1h";
        await runSerialized(`chat:${chatId}`, async () => {
          const previous =
            (await loadManualWeatherState(chatId)) ??
            (await loadStoryWeatherState(chatId)) ??
            makeDefaultWeatherState();
          const worldConfig = await loadWorldConfig(chatId);
          const nextState = advanceWeatherStateByStep(previous, step, worldConfig);
          previousStatesByChat.set(chatId, previous);
          await saveManualWeatherState(chatId, nextState);
          const revision = await bumpWeatherRevision(chatId);
          await publishWeatherState(chatId, nextState, revision, userId);
          send(userId, { type: "weather_state", chatId, state: nextState });
        });
        spindle.toast?.info?.(
          commandId === "lumi_weather.step_dawn" ? "Advanced scene to next dawn." : "Advanced scene time by +1 hour.",
          { title: "LumiWeather", userId: userId || undefined },
        );
        return;
      }

      if (commandId === "lumi_weather.resume_sync") {
        await runSerialized(`chat:${chatId}`, async () => {
          await clearManualWeatherState(chatId);
          const revision = await bumpWeatherRevision(chatId);
          const storyState = await loadStoryWeatherState(chatId);
          await publishWeatherState(chatId, storyState, revision, userId);
          send(userId, { type: "active_chat_state", chatId, state: storyState });
        });
        spindle.toast?.info?.("Resumed story weather sync for this chat.", {
          title: "LumiWeather",
          userId: userId || undefined,
        });
      }
    });
  } catch (error: unknown) {
    spindle.log.warn(`LumiWeather could not register Command Palette actions: ${error instanceof Error ? error.message : String(error)}`);
  }
}

registerCommands();

spindle.onFrontendMessage(async (raw, userId) => {
  const message = raw as FrontendToBackend;

  try {
    switch (message.type) {
      case "frontend_ready":
        await pushActiveChatState(userId);
        await runSerialized(`prefs:${userId}`, async () => {
          send(userId, { type: "prefs", prefs: await loadPrefs(userId) });
        });
        await pushConnections(userId);
        break;

      case "refresh_connections":
        await pushConnections(userId);
        break;

      case "extract_now": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId) {
          send(userId, { type: "error", message: "Open a chat before analyzing its weather scene." });
          break;
        }
        await extractWeatherForChat({ chatId, userId, force: true });
        break;
      }

      case "migrate_chat_tags": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId) {
          send(userId, { type: "error", message: "Open a chat before migrating legacy weather tags." });
          break;
        }
        await migrateChatTags(userId, chatId);
        break;
      }

      case "load_audio_sample": {
        const base64 = await loadAudioSampleBase64(message.key);
        send(userId, { type: "audio_sample", key: message.key, base64 });
        break;
      }

      case "upload_custom_track": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId) {
          send(userId, { type: "error", message: "Open a chat before attaching a custom ambient track." });
          break;
        }
        if (typeof spindle.storage?.write !== "function") {
          send(userId, { type: "error", message: "This Lumiverse host does not support extension storage for custom audio." });
          break;
        }
        const slot = resolveTrackSlot(message.slot);
        await runSerialized(`chat:${chatId}`, async () => {
          const cleaned = typeof message.base64 === "string" ? message.base64.replace(/\s+/g, "") : "";
          const byteLength = estimateBase64ByteLength(cleaned);
          if (byteLength === 0) {
            send(userId, { type: "error", message: "Selected audio file is empty or invalid." });
            return;
          }
          if (byteLength > MAX_CUSTOM_TRACK_BYTES) {
            send(userId, { type: "error", message: "Custom ambient track must be 6 MB or smaller." });
            return;
          }
          await spindle.storage.write(customTrackStoragePath(chatId, slot), cleaned);
          const tracks = await loadCustomTracksConfig(chatId);
          const existing = tracks[slot] ?? null;
          const nextTrack = normalizeCustomAmbientTrackConfig({
            slot,
            name: message.name,
            enabled: true,
            volume: existing?.volume ?? 0.65,
            routing: message.routing ?? existing?.routing ?? "room",
            sizeBytes: byteLength,
          });
          if (!nextTrack) return;
          tracks[slot] = nextTrack;
          await saveCustomTracksConfig(chatId, tracks);
          send(userId, { type: "custom_track_config", chatId, track: tracks[0] ?? null, tracks });
          send(userId, { type: "custom_track_audio", chatId, slot, name: nextTrack.name, base64: cleaned });
        });
        break;
      }

      case "update_custom_track": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId) break;
        const slot = resolveTrackSlot(message.slot);
        await runSerialized(`chat:${chatId}`, async () => {
          const tracks = await loadCustomTracksConfig(chatId);
          const existing = tracks[slot] ?? null;
          if (!existing) return;
          const nextTrack: CustomAmbientTrackConfig = {
            ...existing,
            slot,
            enabled: typeof message.enabled === "boolean" ? message.enabled : existing.enabled,
            volume: typeof message.volume === "number" ? clamp(message.volume, 0, 1) : existing.volume,
            routing: message.routing === "exterior" || message.routing === "room" ? message.routing : existing.routing,
          };
          tracks[slot] = nextTrack;
          await saveCustomTracksConfig(chatId, tracks);
          send(userId, { type: "custom_track_config", chatId, track: tracks[0] ?? null, tracks });
        });
        break;
      }

      case "clear_custom_track": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId) break;
        const slot = resolveTrackSlot(message.slot);
        await runSerialized(`chat:${chatId}`, async () => {
          const tracks = await loadCustomTracksConfig(chatId);
          tracks[slot] = null;
          await saveCustomTracksConfig(chatId, tracks);
          if (typeof spindle.storage?.delete === "function") {
            try {
              await spindle.storage.delete(customTrackStoragePath(chatId, slot));
            } catch {
              // Ignore missing file on cleanup
            }
          }
          send(userId, { type: "custom_track_config", chatId, track: tracks[0] ?? null, tracks });
          send(userId, { type: "custom_track_audio", chatId, slot, name: "", base64: null });
        });
        break;
      }

      case "load_custom_track": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId) break;
        const slot = resolveTrackSlot(message.slot);
        const tracks = await loadCustomTracksConfig(chatId);
        const config = tracks[slot] ?? null;
        if (!config) {
          send(userId, { type: "custom_track_audio", chatId, slot, name: "", base64: null });
          break;
        }
        const base64 = await loadCustomTrackAudioBase64(chatId, slot);
        send(userId, { type: "custom_track_audio", chatId, slot, name: config.name, base64 });
        break;
      }

      case "chat_changed":
        await pushActiveChatState(userId, message.chatId, message.requestId);
        break;

      case "weather_tag_intercepted": {
        if (message.isStreaming) break;
        const chatId =
          typeof message.chatId === "string" && message.chatId.trim()
            ? message.chatId
            : await resolveActiveChatId(userId);
        if (!chatId) {
          send(userId, { type: "error", message: "Weather tag ignored because no active chat could be resolved." });
          spindle.toast.warning("A weather tag was ignored because no active chat could be resolved.", {
            title: "LumiWeather",
            userId,
          });
          break;
        }

        await runSerialized(`chat:${chatId}`, async () => {
          pruneProcessedTags();
          const messageId = typeof message.messageId === "string" && message.messageId.trim()
            ? message.messageId : null;
          const tagKey = messageId ? JSON.stringify([userId, chatId, messageId]) : null;
          const attrs = buildTagDedupeKey(message.attrs);
          if (tagKey && processedTags.get(tagKey)?.attrs === attrs) return;

          // Interceptors also fire when historical bubbles render. A known
          // stored message must rebuild from history, rather than make an old
          // tag the latest scene merely because the user scrolled to it.
          let history: Awaited<ReturnType<typeof spindle.chat.getMessages>> | null = null;
          if (messageId) {
            try {
              const messages = await spindle.chat.getMessages(chatId);
              if (messages.some((entry) => entry.id === messageId)) history = messages;
            } catch (error: unknown) {
              spindle.log.warn(`LumiWeather could not verify intercepted message history: ${error instanceof Error ? error.message : String(error)}`);
            }
          }
          if (history) {
            const effective = await reconcileStoryWeatherState(userId, chatId, false, history);
            await publishWeatherState(chatId, effective, undefined, userId);
            send(userId, effective
              ? { type: "weather_state", chatId, state: effective }
              : { type: "active_chat_state", chatId, state: null });
            return;
          }

          const previousStory = await loadStoryWeatherState(chatId);
          const nextStory = normalizeWeatherTag(message.attrs, previousStory);
          if (previousStory) previousStatesByChat.set(chatId, previousStory);
          await saveStoryWeatherState(chatId, nextStory);
          const nextLocationMemory = await recordLocationForChat(chatId, nextStory);
          const revision = await bumpWeatherRevision(chatId);
          const effective = (await loadManualWeatherState(chatId)) ?? nextStory;
          await publishWeatherState(chatId, effective, revision, userId);
          // Remember only the current variant after a successful save, so an
          // edit/swipe back to an earlier tag and retries after failure work.
          if (tagKey) processedTags.set(tagKey, { attrs, timestamp: Date.now(), chatId });
          const worldConfig = await loadWorldConfig(chatId);
          send(userId, { type: "world_config", chatId, config: worldConfig, locationMemory: nextLocationMemory });
          send(userId, { type: "weather_state", chatId, state: effective });
        });
        break;
      }

      case "save_world_config": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId) {
          send(userId, { type: "error", message: "Open a chat before saving world calendar or climate settings." });
          break;
        }
        await runSerialized(`chat:${chatId}`, async () => {
          const current = await loadWorldConfig(chatId);
          const next = normalizeWorldConfig({ ...current, ...message.config });
          await saveWorldConfig(chatId, next);
          const locationMemory = await loadLocationMemory(chatId);
          const effective = await loadEffectiveWeatherState(chatId);
          const revision = await bumpWeatherRevision(chatId);
          let messages: Awaited<ReturnType<typeof spindle.chat.getMessages>> = [];
          try {
            messages = await spindle.chat.getMessages(chatId);
          } catch {
            // Ignore history error when refreshing almanac
          }
          const almanac = buildWeatherAlmanac(messages, next);
          almanacMetaByChat.set(chatId, { firstDate: almanac.firstDate, daysElapsed: almanac.daysElapsed });
          await publishWeatherState(chatId, effective, revision, userId);
          send(userId, { type: "world_config", chatId, config: next, locationMemory });
          send(userId, { type: "almanac", chatId, almanac });
        });
        break;
      }

      case "step_time": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId) {
          send(userId, { type: "error", message: "Open a chat before advancing story time." });
          break;
        }
        await runSerialized(`chat:${chatId}`, async () => {
          const previous =
            (await loadManualWeatherState(chatId)) ??
            (await loadStoryWeatherState(chatId)) ??
            makeDefaultWeatherState();
          const worldConfig = await loadWorldConfig(chatId);
          const nextState = advanceWeatherStateByStep(previous, message.step, worldConfig);
          previousStatesByChat.set(chatId, previous);
          await saveManualWeatherState(chatId, nextState);
          const revision = await bumpWeatherRevision(chatId);
          await publishWeatherState(chatId, nextState, revision, userId);
          send(userId, { type: "weather_state", chatId, state: nextState });
        });
        break;
      }

      case "apply_forecast_day": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId) {
          send(userId, { type: "error", message: "Open a chat before applying a forecast day." });
          break;
        }
        await runSerialized(`chat:${chatId}`, async () => {
          const previous =
            (await loadManualWeatherState(chatId)) ??
            (await loadStoryWeatherState(chatId)) ??
            makeDefaultWeatherState();
          const worldConfig = await loadWorldConfig(chatId);
          const nextState = applyForecastDayToState(previous, message.entry, worldConfig);
          previousStatesByChat.set(chatId, previous);
          await saveManualWeatherState(chatId, nextState);
          const revision = await bumpWeatherRevision(chatId);
          await publishWeatherState(chatId, nextState, revision, userId);
          send(userId, { type: "weather_state", chatId, state: nextState });
        });
        break;
      }

      case "request_almanac": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId) {
          send(userId, {
            type: "almanac",
            chatId: null,
            almanac: { entries: [], daysElapsed: 0, firstDate: null, locationsVisited: [] },
          });
          break;
        }
        await runSerialized(`chat:${chatId}`, async () => {
          const worldConfig = await loadWorldConfig(chatId);
          const messages = await spindle.chat.getMessages(chatId);
          const almanac = buildWeatherAlmanac(messages, worldConfig);
          almanacMetaByChat.set(chatId, { firstDate: almanac.firstDate, daysElapsed: almanac.daysElapsed });
          send(userId, { type: "almanac", chatId, almanac });
        });
        break;
      }

      case "clear_location_memory": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId) break;
        await runSerialized(`chat:${chatId}`, async () => {
          const worldConfig = await loadWorldConfig(chatId);
          const existing = await loadLocationMemory(chatId);
          const next = message.location
            ? existing.filter((entry) => normalizeLocationKey(entry.location) !== normalizeLocationKey(message.location!))
            : [];
          await saveLocationMemory(chatId, next);
          send(userId, { type: "world_config", chatId, config: worldConfig, locationMemory: next });
        });
        break;
      }

      case "set_manual_state": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId) {
          send(userId, { type: "error", message: "Manual weather override could not resolve an active chat." });
          spindle.toast.warning("Open a chat before locking a weather scene.", {
            title: "LumiWeather",
            userId,
          });
          break;
        }

        await runSerialized(`chat:${chatId}`, async () => {
          const previous =
            (await loadManualWeatherState(chatId)) ??
            (await loadStoryWeatherState(chatId)) ??
            makeDefaultWeatherState();
          const nextState = applyManualWeatherState(previous, message.state);
          await saveManualWeatherState(chatId, nextState);
          const revision = await bumpWeatherRevision(chatId);
          await publishWeatherState(chatId, nextState, revision, userId);
          send(userId, { type: "weather_state", chatId, state: nextState });
        });
        break;
      }

      case "update_story_state": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId) {
          send(userId, { type: "error", message: "Story weather update could not resolve an active chat." });
          spindle.toast.warning("Open a chat before editing its weather scene.", {
            title: "LumiWeather",
            userId,
          });
          break;
        }

        cancelActiveExtraction(chatId);

        await runSerialized(`chat:${chatId}`, async () => {
          const previousStory = await loadStoryWeatherState(chatId);
          const previousManual = await loadManualWeatherState(chatId);
          const base = previousStory ?? previousManual ?? makeDefaultWeatherState();

          let ordered: Awaited<ReturnType<typeof spindle.chat.getMessages>> = [];
          try {
            const rawMessages = await spindle.chat.getMessages(chatId);
            ordered = rawMessages
              .map((entry, originalIndex) => ({ entry, originalIndex }))
              .sort((left, right) => {
                const leftIndex = Number.isFinite(left.entry.index_in_chat) ? left.entry.index_in_chat : left.originalIndex;
                const rightIndex = Number.isFinite(right.entry.index_in_chat) ? right.entry.index_in_chat : right.originalIndex;
                return leftIndex - rightIndex || left.originalIndex - right.originalIndex;
              })
              .map(({ entry }) => entry);
          } catch (error: unknown) {
            spindle.log.warn(`LumiWeather could not read chat history for story scene edit: ${error instanceof Error ? error.message : String(error)}`);
          }

          let targetMessage: (typeof ordered)[number] | null = null;
          for (let i = ordered.length - 1; i >= 0; i -= 1) {
            const entry = ordered[i]!;
            const role = entry.role ?? (entry.is_user ? "user" : "assistant");
            if (role === "assistant") {
              targetMessage = entry;
              break;
            }
          }

          const timestamp = (targetMessage ? resolveMessageTimestamp(targetMessage) : null) ?? Date.now();
          const nextStory = applyStoryWeatherState(base, message.state, timestamp);

          if (targetMessage?.id && typeof spindle.chat?.updateMessage === "function") {
            try {
              const nextMetadata = buildMessageWeatherMetadata(targetMessage.metadata, targetMessage.swipe_id, nextStory);
              suppressedMetadataEdits.set(`${chatId}:${targetMessage.id}`, Date.now() + METADATA_EDIT_SUPPRESS_MS);
              await spindle.chat.updateMessage(chatId, targetMessage.id, {
                metadata: nextMetadata,
                skipChunkRebuild: true,
              });
              targetMessage.metadata = nextMetadata;
            } catch (error: unknown) {
              suppressedMetadataEdits.delete(`${chatId}:${targetMessage.id}`);
              spindle.log.warn(`LumiWeather could not save edited story metadata: ${error instanceof Error ? error.message : String(error)}`);
            }
          }

          if (previousStory) previousStatesByChat.set(chatId, previousStory);
          if (previousManual) await clearManualWeatherState(chatId);
          await saveStoryWeatherState(chatId, nextStory);
          clearProcessedChatTags(chatId);

          const worldConfig = await loadWorldConfig(chatId);
          const nextLocationMemory = await recordLocationForChat(chatId, nextStory);
          const almanac = buildWeatherAlmanac(ordered, worldConfig);
          almanacMetaByChat.set(chatId, { firstDate: almanac.firstDate, daysElapsed: almanac.daysElapsed });

          const revision = await bumpWeatherRevision(chatId);
          await publishWeatherState(chatId, nextStory, revision, userId);
          if (getSession(userId).activeChatId === chatId) {
            send(userId, { type: "world_config", chatId, config: worldConfig, locationMemory: nextLocationMemory });
            send(userId, { type: "almanac", chatId, almanac });
          }
          send(userId, { type: "weather_state", chatId, state: nextStory });
        });
        break;
      }

      case "clear_manual_override": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId) {
          send(userId, { type: "error", message: "Manual weather override could not be cleared because no chat is active." });
          break;
        }

        await runSerialized(`chat:${chatId}`, async () => {
          await clearManualWeatherState(chatId);
          const revision = await bumpWeatherRevision(chatId);
          const storyState = await loadStoryWeatherState(chatId);
          await publishWeatherState(chatId, storyState, revision, userId);
          send(userId, {
            type: "active_chat_state",
            chatId,
            state: storyState,
          });
        });
        break;
      }

      case "save_prefs": {
        await runSerialized(`prefs:${userId}`, async () => {
          const currentPrefs = await loadPrefs(userId);
          const nextPrefs = normalizePrefs({ ...currentPrefs, ...message.prefs });
          await savePrefs(userId, nextPrefs);
          send(userId, { type: "prefs", prefs: nextPrefs });
        });
        break;
      }

      case "reset_widget_position": {
        await runSerialized(`prefs:${userId}`, async () => {
          const currentPrefs = await loadPrefs(userId);
          const nextPrefs = normalizePrefs({ ...currentPrefs, widgetPosition: null });
          await savePrefs(userId, nextPrefs);
          send(userId, { type: "prefs", prefs: nextPrefs });
        });
        break;
      }
    }
  } catch (error: unknown) {
    const messageText = error instanceof Error ? error.message : String(error);
    spindle.log.error(`Weather HUD error: ${messageText}`);
    send(userId, { type: "error", message: messageText || "Unknown Weather HUD error." });
  }
});
