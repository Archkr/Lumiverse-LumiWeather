import { isRealCalendarDate } from "./forecast-utils";
import { normalizeWeatherTag } from "./shared";
import {
  extractMessageWeatherMetadata,
  resolveMessageTimestamp,
  type StoryHistoryMessage,
} from "./story-history";
import { extractLastWeatherTag } from "./tag-utils";
import type {
  AlmanacEntry,
  WeatherAlmanac,
  WeatherState,
  WeatherWorldConfig,
} from "./types";
import {
  DEFAULT_WORLD_CONFIG,
  diffCalendarDays,
  formatWorldDate,
  normalizeLocationKey,
} from "./world-config";

function describeTransitionDelta(previous: WeatherState | null, current: WeatherState): string {
  if (!previous) return "Initial scene";
  const changes: string[] = [];

  if (normalizeLocationKey(previous.location) !== normalizeLocationKey(current.location)) {
    changes.push(`Moved to ${current.location}`);
  }
  if (previous.date !== current.date) {
    const days = diffCalendarDays(previous.date, current.date);
    if (days && days > 0) changes.push(`+${days}d`);
    else changes.push(`Date → ${current.date}`);
  } else if (previous.time !== current.time) {
    changes.push(`Time → ${current.time}`);
  }
  if (previous.condition !== current.condition) {
    changes.push(`${previous.condition} → ${current.condition}`);
  }
  if ((previous.exposure ?? "outdoor") !== (current.exposure ?? "outdoor")) {
    changes.push(`${previous.exposure ?? "outdoor"} → ${current.exposure ?? "outdoor"}`);
  }
  if ((previous.phenomenon ?? "none") !== (current.phenomenon ?? "none")) {
    const nextPhen = current.phenomenon ?? "none";
    changes.push(nextPhen === "none" ? "Phenomenon cleared" : `Phenomenon: ${nextPhen}`);
  }
  if (previous.palette !== current.palette && previous.condition === current.condition) {
    changes.push(`${previous.palette} → ${current.palette}`);
  }

  return changes.length > 0 ? changes.join(" · ") : "Scene update";
}

function isMeaningfullyDifferentForAlmanac(previous: WeatherState | null, current: WeatherState): boolean {
  if (!previous) return true;
  return (
    normalizeLocationKey(previous.location) !== normalizeLocationKey(current.location) ||
    previous.date !== current.date ||
    previous.time !== current.time ||
    previous.condition !== current.condition ||
    previous.palette !== current.palette ||
    (previous.exposure ?? "outdoor") !== (current.exposure ?? "outdoor") ||
    (previous.phenomenon ?? "none") !== (current.phenomenon ?? "none") ||
    previous.temperature !== current.temperature
  );
}

/**
 * Reconstructs a chronological Weather Almanac / Chronicle from chat history.
 * Collapses consecutive identical states so the timeline stays focused on actual
 * scene transitions, travel, time jumps, and weather shifts.
 */
export function buildWeatherAlmanac(
  messages: StoryHistoryMessage[],
  worldConfig: WeatherWorldConfig = DEFAULT_WORLD_CONFIG,
  maxEntries = 60,
): WeatherAlmanac {
  const ordered = messages
    .map((message, originalIndex) => ({ message, originalIndex }))
    .sort((left, right) => {
      const leftIndex = Number.isFinite(left.message.index_in_chat) ? left.message.index_in_chat : left.originalIndex;
      const rightIndex = Number.isFinite(right.message.index_in_chat) ? right.message.index_in_chat : right.originalIndex;
      return leftIndex - rightIndex || left.originalIndex - right.originalIndex;
    });

  const rawEntries: { messageId: string | null; messageIndex: number; state: WeatherState }[] = [];
  let running: WeatherState | null = null;

  for (const { message, originalIndex } of ordered) {
    const role = message.role ?? (message.is_user ? "user" : "assistant");
    if (role !== "assistant") continue;

    let nextState: WeatherState | null = null;
    const fromMetadata = extractMessageWeatherMetadata(message);
    if (fromMetadata) {
      const updatedAt = resolveMessageTimestamp(message) ?? fromMetadata.updatedAt;
      nextState = { ...fromMetadata, updatedAt, source: "story" };
    } else if (typeof message.content === "string") {
      const tag = extractLastWeatherTag(message.content);
      if (tag) {
        const updatedAt = resolveMessageTimestamp(message) ?? Date.now();
        nextState = { ...normalizeWeatherTag(tag.attrs, running), updatedAt };
      }
    }

    if (!nextState) continue;
    running = nextState;
    rawEntries.push({
      messageId: message.id ?? null,
      messageIndex: Number.isFinite(message.index_in_chat) ? message.index_in_chat : originalIndex,
      state: nextState,
    });
  }

  const firstDate = rawEntries.find((e) => isRealCalendarDate(e.state.date))?.state.date ?? null;
  const lastDate = [...rawEntries].reverse().find((e) => isRealCalendarDate(e.state.date))?.state.date ?? null;
  const daysElapsed =
    firstDate && lastDate ? Math.max(0, diffCalendarDays(firstDate, lastDate) ?? 0) : 0;

  const locationsSet = new Map<string, string>();
  const collapsed: AlmanacEntry[] = [];
  let prevKept: WeatherState | null = null;

  for (const item of rawEntries) {
    const locKey = normalizeLocationKey(item.state.location);
    if (locKey && locKey !== "story setting" && !locationsSet.has(locKey)) {
      locationsSet.set(locKey, item.state.location);
    }

    if (!isMeaningfullyDifferentForAlmanac(prevKept, item.state)) continue;

    collapsed.push({
      messageId: item.messageId,
      messageIndex: item.messageIndex,
      date: item.state.date,
      displayDate: formatWorldDate(item.state.date, worldConfig, firstDate),
      time: item.state.time,
      location: item.state.location,
      condition: item.state.condition,
      summary: item.state.summary,
      temperature: item.state.temperature,
      palette: item.state.palette,
      exposure: item.state.exposure ?? "outdoor",
      phenomenon: item.state.phenomenon ?? "none",
      deltaSummary: describeTransitionDelta(prevKept, item.state),
      state: item.state,
    });
    prevKept = item.state;
  }

  return {
    entries: collapsed.slice(-Math.max(1, maxEntries)),
    daysElapsed,
    firstDate,
    locationsVisited: [...locationsSet.values()],
  };
}
