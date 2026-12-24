import { describe, expect, test } from "bun:test";
import { resolveAtmosphereUniformTarget } from "./atmosphere-engine";
import { bakeParticleAtlasPixels, SPRITE_ATLAS_GRID } from "./atmosphere-atlases";
import { SPRITE_CELL } from "./atmosphere-shaders";
import { buildPresetWeatherState, getWeatherScenePreset, WEATHER_PRESET_CATEGORIES, WEATHER_SCENE_PRESETS } from "./presets";
import { resolveSceneTokens } from "./scene-tokens";
import {
  DEFAULT_PREFS,
  WEATHER_EXPOSURES,
  WEATHER_PALETTES,
  WEATHER_PHENOMENA,
  getActivePhenomena,
  hasPhenomenon,
  makeDefaultWeatherState,
  normalizeCustomAmbientTracks,
  normalizePhenomena,
  normalizeWeatherState,
  normalizeWeatherTag,
} from "./shared";
import { parseSidecarExtractionResponse, shouldRunSidecarExtraction } from "./sidecar-extractor";
import { describeActiveSoundscapeLayers, resolveSoundscapeBiome, resolveSoundscapeProfile } from "./soundscape";
import { resolveDiurnalState, timeForDiurnalPhase } from "./time-utils";
import { STUDIO_DRAWER_CSS } from "./ui/studio-styles";
import { WEATHER_HUD_CSS } from "./ui/styles";
import { buildWeatherVisualTags } from "./visual-tags";
import { buildSensoryCues } from "./weather-prompt";

describe("LumiWeather 2.0", () => {
  test("supports stacked phenomena (up to 3) while keeping legacy phenomenon synchronized", () => {
    const stacked = normalizeWeatherState({
      location: "Lantern Festival Plaza",
      date: "2026-08-15",
      time: "9:15 PM",
      condition: "clear",
      palette: "festival",
      phenomena: ["sky-lanterns", "fireworks", "festival-lights", "confetti"],
      biome: "festival",
    });

    expect(stacked.phenomena).toEqual(["sky-lanterns", "fireworks", "festival-lights"]);
    expect(stacked.phenomenon).toBe("sky-lanterns");
    expect(getActivePhenomena(stacked)).toEqual(["sky-lanterns", "fireworks", "festival-lights"]);
    expect(hasPhenomenon(stacked, "fireworks")).toBe(true);
    expect(hasPhenomenon(stacked, "confetti")).toBe(false);
    expect(stacked.biome).toBe("festival");

    // Inline comma-separated tag format
    const tagged = normalizeWeatherTag({
      location: "Neon Strip",
      condition: "rain",
      palette: "neon",
      phenomenon: "neon-haze, acid-rain",
      biome: "entertainment",
    });
    expect(tagged.phenomena).toEqual(["neon-haze", "acid-rain"]);
    expect(tagged.phenomenon).toBe("neon-haze");
    expect(tagged.biome).toBe("entertainment");

    // Explicit clear resets stack
    expect(normalizePhenomena("none", ["fireworks"])).toEqual([]);
  });

  test("resolves continuous diurnal states across dawn, day, dusk, and night for mood palettes", () => {
    const dawn = resolveDiurnalState("festival", "2026-06-21", timeForDiurnalPhase("dawn", "2026-06-21"));
    const day = resolveDiurnalState("festival", "2026-06-21", timeForDiurnalPhase("day", "2026-06-21"));
    const dusk = resolveDiurnalState("festival", "2026-06-21", timeForDiurnalPhase("dusk", "2026-06-21"));
    const night = resolveDiurnalState("festival", "2026-06-21", timeForDiurnalPhase("night", "2026-06-21"));

    expect(dawn.phase).toBe("dawn");
    expect(dawn.twilight).toBeGreaterThan(0.5);
    expect(day.phase).toBe("day");
    expect(day.daylight).toBeGreaterThan(0.85);
    expect(dusk.phase).toBe("dusk");
    expect(dusk.twilight).toBeGreaterThan(0.5);
    expect(night.phase).toBe("night");
    expect(night.night).toBeGreaterThan(0.85);
  });

  test("transforms festival and entertainment district visuals and soundscapes across day vs night", () => {
    const prefs = { ...DEFAULT_PREFS, soundEnabled: true, soundVolume: 0.7 };

    const festDay = normalizeWeatherState({
      location: "Summer Festival Square",
      date: "2026-07-18",
      time: "1:30 PM",
      condition: "clear",
      palette: "festival",
      phenomena: ["sky-lanterns", "confetti"],
      biome: "festival",
      intensity: 0.8,
    });
    const festNight = normalizeWeatherState({
      ...festDay,
      time: "9:45 PM",
      phenomena: ["sky-lanterns", "fireworks", "festival-lights"],
    });

    const dayTokens = resolveSceneTokens(festDay, 0.8);
    const nightTokens = resolveSceneTokens(festNight, 0.8);
    expect(dayTokens.bgStart).not.toBe(nightTokens.bgStart);

    const festDayAudio = resolveSoundscapeProfile(festDay, prefs, true);
    const festNightAudio = resolveSoundscapeProfile(festNight, prefs, true);
    expect(festDayAudio.biome).toBe("festival");
    expect(festNightAudio.biome).toBe("festival");
    expect(festNightAudio.festivalCrowdGain).toBeGreaterThan(festDayAudio.festivalCrowdGain);
    expect(festNightAudio.acousticSpace).toBe("alley-plaza");

    // Era-neutral entertainment district: gentle daytime promenade -> rich bustling evening district, zero musical chimes/pads
    const entDay = normalizeWeatherState({
      location: "Lantern Entertainment District",
      date: "2026-07-18",
      time: "1:00 PM",
      condition: "clear",
      palette: "festival",
      phenomena: ["festival-lights"],
      biome: "entertainment",
      intensity: 0.8,
    });
    const entNight = normalizeWeatherState({ ...entDay, time: "11:15 PM" });
    const entDayAudio = resolveSoundscapeProfile(entDay, prefs, true);
    const entNightAudio = resolveSoundscapeProfile(entNight, prefs, true);
    expect(entDayAudio.biome).toBe("entertainment");
    expect(entNightAudio.nightlifePulseGain).toBeGreaterThan(entDayAudio.nightlifePulseGain * 2);
    expect(entNightAudio.shimmerDroneGain).toBe(0);
    expect(entNightAudio.windChimeGain).toBe(0);
    expect(festNightAudio.shimmerDroneGain).toBe(0);
    expect(festNightAudio.windChimeGain).toBe(0);

    // Preset is era-neutral (no modern neon forced on Entertainment District)
    const entPreset = getWeatherScenePreset("entertainment-district");
    expect(entPreset?.state.palette).toBe("festival");
    expect(entPreset?.state.phenomenon).toBe("festival-lights");
    expect(resolveSoundscapeBiome("Edo Pleasure Quarter")).toBe("entertainment");
    expect(resolveSoundscapeBiome("Victorian Theater District")).toBe("entertainment");

    // Cyberpunk neon preset still renders neon-haze shader cleanly
    const neonCity = normalizeWeatherState({
      location: "Neon Metropolis",
      date: "2026-07-18",
      time: "11:15 PM",
      condition: "clear",
      palette: "neon",
      phenomena: ["neon-haze"],
      intensity: 0.8,
    });
    const neonUniforms = resolveAtmosphereUniformTarget(
      neonCity,
      resolveSceneTokens(neonCity, 0.8),
      DEFAULT_PREFS,
      "back",
    );
    expect(neonUniforms.neonHaze).toBeGreaterThan(0.5);
    expect(neonUniforms.night).toBeGreaterThan(0.8);
  });

  test("resolves all 8 new 2.0 biomes, 6 spatial acoustic spaces, and new exposures (space & canopy)", () => {
    expect(resolveSoundscapeBiome("Lantern Festival Plaza")).toBe("festival");
    expect(resolveSoundscapeBiome("Neon Entertainment District")).toBe("entertainment");
    expect(resolveSoundscapeBiome("Grand Bazaar Market")).toBe("market");
    expect(resolveSoundscapeBiome("The Rusty Mug Tavern")).toBe("tavern");
    expect(resolveSoundscapeBiome("Sunken Cathedral Ruins")).toBe("cathedral");
    expect(resolveSoundscapeBiome("Misty Bayou Swamp")).toBe("swamp");
    expect(resolveSoundscapeBiome("Iron Foundry Factory")).toBe("industrial");
    expect(resolveSoundscapeBiome("Starship Bridge Deck")).toBe("starship");

    const prefs = { ...DEFAULT_PREFS, soundEnabled: true, soundVolume: 0.7 };
    const spaceScene = normalizeWeatherState({
      location: "Orbital Deck",
      date: "2026-07-18",
      time: "11:00 PM",
      condition: "clear",
      exposure: "space",
      phenomena: ["cosmic-nebula"],
    });
    const spaceAudio = resolveSoundscapeProfile(spaceScene, prefs, true);
    expect(spaceAudio.biome).toBe("starship");
    expect(spaceAudio.starshipHullGain).toBeGreaterThan(0.2);
    expect(spaceAudio.acousticSpace).toBe("metal-hull");

    const spaceUniforms = resolveAtmosphereUniformTarget(
      spaceScene,
      resolveSceneTokens(spaceScene, 0.8),
      DEFAULT_PREFS,
      "back",
    );
    expect(spaceUniforms.isSpace).toBe(1);
    expect(spaceUniforms.cosmicNebula).toBeGreaterThan(0.5);

    const cathedralScene = normalizeWeatherState({
      location: "Ancient Cathedral",
      date: "2026-07-18",
      time: "10:00 PM",
      condition: "clear",
      biome: "cathedral",
    });
    const cathedralAudio = resolveSoundscapeProfile(cathedralScene, prefs, true);
    expect(cathedralAudio.acousticSpace).toBe("hall-cathedral");
    expect(cathedralAudio.cathedralDraftGain).toBeGreaterThan(0.1);

    // Freezing indoor cabin triggers frostGlass shader uniform
    const frostedCabin = normalizeWeatherState({
      location: "Mountain Cabin",
      date: "2026-01-12",
      time: "9:00 PM",
      condition: "snow",
      temperature: "20F",
      exposure: "indoor",
    });
    const frostUniforms = resolveAtmosphereUniformTarget(
      frostedCabin,
      resolveSceneTokens(frostedCabin, 0.8),
      DEFAULT_PREFS,
      "back",
    );
    expect(frostUniforms.frostGlass).toBeGreaterThan(0.5);
  });

  test("bakes all 32 particle sprite atlas cells cleanly inside the 8x8 atlas", () => {
    expect(Object.keys(SPRITE_CELL).length).toBe(32);
    const pixels = bakeParticleAtlasPixels(512);
    const cellSize = 512 / SPRITE_ATLAS_GRID;
    for (const [name, cell] of Object.entries(SPRITE_CELL)) {
      const col = cell % SPRITE_ATLAS_GRID;
      const row = Math.floor(cell / SPRITE_ATLAS_GRID);
      let nonZeroAlpha = 0;
      for (let y = row * cellSize; y < (row + 1) * cellSize; y += 1) {
        for (let x = col * cellSize; x < (col + 1) * cellSize; x += 1) {
          if (pixels[(y * 512 + x) * 4 + 3]! > 10) nonZeroAlpha += 1;
        }
      }
      expect(nonZeroAlpha, `sprite cell ${name} (${cell}) should contain non-empty alpha`).toBeGreaterThan(20);
    }
  });

  test("supports categorized presets with diurnal overrides, 3-slot custom soundboard, and Sidecar 2.0", () => {
    expect(WEATHER_PRESET_CATEGORIES.length).toBe(5);
    expect(WEATHER_SCENE_PRESETS.length).toBeGreaterThanOrEqual(30);

    const daytimeLanterns = buildPresetWeatherState("lantern-festival", makeDefaultWeatherState(0), "day");
    expect(daytimeLanterns?.time).toContain("PM");
    expect(daytimeLanterns?.phenomena).toEqual(["sky-lanterns", "festival-lights"]);

    const tracks = normalizeCustomAmbientTracks([
      { slot: 0, name: "lofi_rain.mp3", enabled: true, volume: 0.7, routing: "room", sizeBytes: 102400 },
      { slot: 1, name: "festival_bgm.mp3", enabled: true, volume: 0.5, routing: "exterior", sizeBytes: 204800 },
      null,
    ]);
    expect(tracks[0]?.name).toBe("lofi_rain.mp3");
    expect(tracks[1]?.name).toBe("festival_bgm.mp3");
    expect(tracks[2]).toBeNull();

    const activeSummary = describeActiveSoundscapeLayers(
      resolveSoundscapeProfile(makeDefaultWeatherState(0), { ...DEFAULT_PREFS, soundEnabled: true }, true),
      tracks,
    );
    expect(activeSummary.layers.some((l) => l.label === "Custom: lofi_rain.mp3")).toBe(true);
    expect(activeSummary.layers.some((l) => l.label === "Custom: festival_bgm.mp3")).toBe(true);

    // Sidecar 2.0 extraction with stacked phenomena & biome
    expect(
      shouldRunSidecarExtraction({
        mode: "smart",
        intervalTurns: 2,
        force: false,
        hasExistingState: true,
        assistantTurnsSinceLastSnapshot: 1,
        latestAssistantContent: "We stepped into the neon lantern festival as fireworks erupted!",
      }),
    ).toBe(true);

    const extracted = parseSidecarExtractionResponse(
      JSON.stringify({
        location: "Matsuri Square",
        palette: "festival",
        biome: "festival",
        phenomena: ["fireworks", "sky-lanterns"],
      }),
      makeDefaultWeatherState(0),
    );
    expect(extracted?.biome).toBe("festival");
    expect(extracted?.phenomena).toEqual(["fireworks", "sky-lanterns"]);

    // Diurnal visual tags & sensory cues
    const nightTags = buildWeatherVisualTags(extracted);
    expect(nightTags).toContain("fireworks");
    const cues = buildSensoryCues(extracted);
    expect(cues).toContain("fireworks");
  });

  test("ships dedicated HUD and Studio themes for every phenomenon, mood palette, and exposure", () => {
    const hudOnlyCss = WEATHER_HUD_CSS.slice(STUDIO_DRAWER_CSS.length);
    for (const phen of WEATHER_PHENOMENA) {
      if (phen === "none") continue;
      expect(hudOnlyCss, `HUD theme missing for phenomenon "${phen}"`).toContain(`[data-phenomenon="${phen}"]`);
      expect(STUDIO_DRAWER_CSS, `Studio stage theme missing for phenomenon "${phen}"`).toContain(`[data-phenomenon="${phen}"]`);
    }
    for (const pal of WEATHER_PALETTES) {
      expect(STUDIO_DRAWER_CSS, `Studio stage theme missing for palette "${pal}"`).toContain(`[data-palette="${pal}"]`);
    }
    for (const exp of ["underwater", "space", "canopy", "underground"] as const) {
      expect(hudOnlyCss, `HUD theme missing for exposure "${exp}"`).toContain(`[data-exposure="${exp}"]`);
      expect(STUDIO_DRAWER_CSS, `Studio stage theme missing for exposure "${exp}"`).toContain(`[data-exposure="${exp}"]`);
    }
    expect(WEATHER_EXPOSURES).toContain("space");
    expect(WEATHER_EXPOSURES).toContain("canopy");
  });
});
