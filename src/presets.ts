import { formatDate, getActivePhenomena, makeDefaultWeatherState } from "./shared";
import { isRealCalendarDate } from "./forecast-utils";
import { isTimePhasePalette, timeForDiurnalPhase, type SolarPhase } from "./time-utils";
import type { WeatherPresetCategory, WeatherState } from "./types";

export interface WeatherScenePreset {
  id: string;
  category: WeatherPresetCategory;
  label: string;
  shortLabel: string;
  description: string;
  state: Pick<
    WeatherState,
    "time" | "condition" | "summary" | "temperature" | "wind" | "palette" | "intensity"
  > & {
    exposure?: WeatherState["exposure"];
    phenomenon?: WeatherState["phenomenon"];
    phenomena?: WeatherState["phenomena"];
    biome?: WeatherState["biome"];
  };
}

export const WEATHER_PRESET_CATEGORIES: { id: WeatherPresetCategory; label: string }[] = [
  { id: "festivals", label: "Festivals & Districts" },
  { id: "weather", label: "Weather" },
  { id: "interiors", label: "Cozy Interiors" },
  { id: "fantasy", label: "Fantasy & Arcane" },
  { id: "scifi", label: "Sci-Fi & Cyberpunk" },
];

export const WEATHER_SCENE_PRESETS: WeatherScenePreset[] = [
  // ---- Classic Weather ----
  {
    id: "clear-day",
    category: "weather",
    label: "Clear day",
    shortLabel: "Day",
    description: "Bright open skies with a soft daylight bloom.",
    state: {
      time: "1:18 PM",
      condition: "clear",
      summary: "Bright open skies",
      temperature: "72F",
      wind: "light breeze",
      palette: "day",
      intensity: 0.34,
    },
  },
  {
    id: "overcast",
    category: "weather",
    label: "Overcast",
    shortLabel: "Overcast",
    description: "Muted daylight under a heavy cloud ceiling.",
    state: {
      time: "11:26 AM",
      condition: "cloudy",
      summary: "Heavy overcast",
      temperature: "63F",
      wind: "cool drift",
      palette: "day",
      intensity: 0.58,
    },
  },
  {
    id: "rain",
    category: "weather",
    label: "Rain",
    shortLabel: "Rain",
    description: "Steady angled rain with a low mist at the base of the scene.",
    state: {
      time: "5:42 PM",
      condition: "rain",
      summary: "Rain sweeping through",
      temperature: "61F",
      wind: "steady rainwind",
      palette: "dusk",
      intensity: 0.74,
    },
  },
  {
    id: "storm",
    category: "weather",
    label: "Storm",
    shortLabel: "Storm",
    description: "Dark thunderheads, hard rain, and intermittent flashes.",
    state: {
      time: "8:18 PM",
      condition: "storm",
      summary: "Thunderheads building",
      temperature: "58F",
      wind: "hard gusts",
      palette: "storm",
      intensity: 0.94,
    },
  },
  {
    id: "snow",
    category: "weather",
    label: "Snow",
    shortLabel: "Snow",
    description: "Layered snowfall with a cold, luminous atmosphere.",
    state: {
      time: "6:48 AM",
      condition: "snow",
      summary: "Quiet snowfall",
      temperature: "29F",
      wind: "hushed air",
      palette: "snow",
      intensity: 0.68,
    },
  },
  {
    id: "fog",
    category: "weather",
    label: "Fog",
    shortLabel: "Fog",
    description: "Low fog pooling through the lower scene.",
    state: {
      time: "6:12 AM",
      condition: "fog",
      summary: "Fog pooling low",
      temperature: "54F",
      wind: "still",
      palette: "mist",
      intensity: 0.64,
    },
  },
  {
    id: "clear-night",
    category: "weather",
    label: "Clear night",
    shortLabel: "Night",
    description: "Clean night air with a cool moonlit palette.",
    state: {
      time: "10:18 PM",
      condition: "clear",
      summary: "Clear night air",
      temperature: "57F",
      wind: "light night wind",
      palette: "night",
      intensity: 0.24,
    },
  },
  {
    id: "autumn-leaves",
    category: "weather",
    label: "Autumn drift",
    shortLabel: "Autumn",
    description: "Crisp crimson and gold maple leaves tumbling in an afternoon breeze.",
    state: {
      time: "4:15 PM",
      condition: "clear",
      summary: "Autumn leaves drifting on cool wind",
      temperature: "56F",
      wind: "brisk autumn breeze",
      palette: "dusk",
      intensity: 0.68,
      exposure: "outdoor",
      phenomenon: "autumn-leaves",
    },
  },
  {
    id: "meteor-night",
    category: "weather",
    label: "Meteor shower",
    shortLabel: "Meteors",
    description: "Shooting stars streaking brightly across a clear midnight sky.",
    state: {
      time: "11:45 PM",
      condition: "clear",
      summary: "Meteor shower overhead",
      temperature: "51F",
      wind: "calm night air",
      palette: "night",
      intensity: 0.72,
      exposure: "outdoor",
      phenomenon: "meteor-shower",
    },
  },
  {
    id: "underwater-reef",
    category: "weather",
    label: "Underwater",
    shortLabel: "Underwater",
    description: "Sunlit turquoise caustics by day; deep bioluminescent plankton at night.",
    state: {
      time: "12:30 PM",
      condition: "clear",
      summary: "Sunlit underwater currents",
      temperature: "64F",
      wind: "gentle current",
      palette: "day",
      intensity: 0.66,
      exposure: "underwater",
      phenomenon: "none",
    },
  },
  {
    id: "diamond-winter",
    category: "weather",
    label: "Diamond dust",
    shortLabel: "Ice Glint",
    description: "Freezing air filled with sparkling prismatic ice crystals.",
    state: {
      time: "8:10 AM",
      condition: "clear",
      summary: "Sparkling diamond dust in crisp winter air",
      temperature: "14F",
      wind: "still",
      palette: "snow",
      intensity: 0.74,
      exposure: "outdoor",
      phenomenon: "diamond-dust",
      phenomena: ["diamond-dust", "god-rays"],
      biome: "alpine",
    },
  },
  {
    id: "wildfire-dusk",
    category: "weather",
    label: "Wildfire haze",
    shortLabel: "Wildfire",
    description: "Heavy amber smoke veil, smoldering horizon glow, and drifting cinders.",
    state: {
      time: "7:20 PM",
      condition: "fog",
      summary: "Amber wildfire smoke drifting overhead",
      temperature: "84F",
      wind: "warm dry gusts",
      palette: "dusk",
      intensity: 0.82,
      exposure: "outdoor",
      phenomenon: "wildfire-haze",
      phenomena: ["wildfire-haze", "embers"],
    },
  },

  // ---- Festivals & Entertainment Districts ----
  {
    id: "lantern-festival",
    category: "festivals",
    label: "Lantern festival",
    shortLabel: "Lanterns",
    description: "Candlelit paper lanterns rising at night (or painted festival balloons by day) with warm garlands.",
    state: {
      time: "8:45 PM",
      condition: "clear",
      summary: "Paper lanterns rising above the festival plaza",
      temperature: "66F",
      wind: "light evening breeze",
      palette: "festival",
      intensity: 0.82,
      exposure: "outdoor",
      phenomenon: "sky-lanterns",
      phenomena: ["sky-lanterns", "festival-lights"],
      biome: "festival",
    },
  },
  {
    id: "fireworks-finale",
    category: "festivals",
    label: "Fireworks finale",
    shortLabel: "Fireworks",
    description: "Synchronized starburst fireworks illuminating the sky with stereo booms and warm festival lights.",
    state: {
      time: "9:30 PM",
      condition: "clear",
      summary: "Fireworks blooming across the festival sky",
      temperature: "68F",
      wind: "light breeze",
      palette: "festival",
      intensity: 0.88,
      exposure: "outdoor",
      phenomenon: "fireworks",
      phenomena: ["fireworks", "festival-lights"],
      biome: "festival",
    },
  },
  {
    id: "summer-matsuri",
    category: "festivals",
    label: "Summer matsuri",
    shortLabel: "Matsuri",
    description: "Festive string-light garlands, drifting lanterns, and distant fireworks over a lively night fair.",
    state: {
      time: "8:15 PM",
      condition: "clear",
      summary: "Warm lantern garlands over the summer matsuri",
      temperature: "74F",
      wind: "warm evening breeze",
      palette: "festival",
      intensity: 0.78,
      exposure: "outdoor",
      phenomenon: "festival-lights",
      phenomena: ["festival-lights", "sky-lanterns", "fireworks"],
      biome: "festival",
    },
  },
  {
    id: "entertainment-district",
    category: "festivals",
    label: "Entertainment district",
    shortLabel: "Ent. Dist.",
    description: "Era-neutral lively quarter: warm lamplight & lantern bokeh at dusk/night, breezy bustling promenade by day.",
    state: {
      time: "9:40 PM",
      condition: "clear",
      summary: "Warm lanterns and lively chatter along the entertainment district",
      temperature: "64F",
      wind: "light evening breeze",
      palette: "festival",
      intensity: 0.78,
      exposure: "outdoor",
      phenomenon: "festival-lights",
      phenomena: ["festival-lights"],
      biome: "entertainment",
    },
  },
  {
    id: "rainy-entertainment-district",
    category: "festivals",
    label: "Rainy lantern quarter",
    shortLabel: "Rain Quarter",
    description: "Warm hanging lanterns glowing through evening rain over wet cobblestones in a bustling district.",
    state: {
      time: "10:15 PM",
      condition: "rain",
      summary: "Lantern glow shimmering on rain-slicked district streets",
      temperature: "58F",
      wind: "steady breeze",
      palette: "festival",
      intensity: 0.8,
      exposure: "outdoor",
      phenomenon: "festival-lights",
      phenomena: ["festival-lights"],
      biome: "entertainment",
    },
  },
  {
    id: "carnival-parade",
    category: "festivals",
    label: "Carnival parade",
    shortLabel: "Parade",
    description: "Tumbling sunlit confetti, drifting festival balloons, and festive plaza buzz.",
    state: {
      time: "2:30 PM",
      condition: "clear",
      summary: "Confetti and streamers swirling over the daytime parade",
      temperature: "75F",
      wind: "breezy",
      palette: "festival",
      intensity: 0.76,
      exposure: "outdoor",
      phenomenon: "confetti",
      phenomena: ["confetti", "sky-lanterns"],
      biome: "festival",
    },
  },
  {
    id: "night-market",
    category: "festivals",
    label: "Night market",
    shortLabel: "Market",
    description: "Warm lantern-lit stalls, bustling bazaar chatter, and rising steam/bokeh glow.",
    state: {
      time: "7:50 PM",
      condition: "clear",
      summary: "Lantern garlands glowing over the bustling night market",
      temperature: "67F",
      wind: "light breeze",
      palette: "festival",
      intensity: 0.72,
      exposure: "sheltered",
      phenomenon: "festival-lights",
      phenomena: ["festival-lights"],
      biome: "market",
    },
  },

  // ---- Cozy Interiors ----
  {
    id: "cozy-indoors",
    category: "interiors",
    label: "Indoor rain",
    shortLabel: "Indoors",
    description: "Warm interior shelter with rain streaking down the windowpane.",
    state: {
      time: "9:24 PM",
      condition: "rain",
      summary: "Rain against the windowpane",
      temperature: "59F",
      wind: "muffled gusts",
      palette: "night",
      intensity: 0.76,
      exposure: "indoor",
      phenomenon: "none",
    },
  },
  {
    id: "evening-tavern",
    category: "interiors",
    label: "Evening tavern",
    shortLabel: "Tavern",
    description: "Crackling hearth, warm indoor chatter, and muffled rain tapping the tavern glass.",
    state: {
      time: "9:05 PM",
      condition: "rain",
      summary: "Warm tavern hearth while rain taps the panes",
      temperature: "52F",
      wind: "muffled gusts",
      palette: "night",
      intensity: 0.68,
      exposure: "indoor",
      phenomenon: "none",
      biome: "tavern",
    },
  },
  {
    id: "morning-cafe",
    category: "interiors",
    label: "Sunlit cafe",
    shortLabel: "Cafe",
    description: "Golden morning sunbeams, floating window dust motes, and gentle daytime cafe murmur.",
    state: {
      time: "9:15 AM",
      condition: "clear",
      summary: "Morning sunlight streaming across the quiet cafe",
      temperature: "68F",
      wind: "light breeze",
      palette: "golden-hour",
      intensity: 0.56,
      exposure: "indoor",
      phenomenon: "god-rays",
      phenomena: ["god-rays"],
      biome: "tavern",
    },
  },
  {
    id: "frosted-cabin",
    category: "interiors",
    label: "Frosted cabin",
    shortLabel: "Frost Cabin",
    description: "Crystalline frost edging the windowpanes while snow falls outside a warm hearth.",
    state: {
      time: "8:30 PM",
      condition: "snow",
      summary: "Frost rimming the cabin windows beside a crackling hearth",
      temperature: "22F",
      wind: "cold mountain wind",
      palette: "night",
      intensity: 0.78,
      exposure: "indoor",
      phenomenon: "none",
      biome: "cozy-interior",
    },
  },
  {
    id: "rainy-train",
    category: "interiors",
    label: "Rainy train",
    shortLabel: "Vehicle",
    description: "Rain and passing night-time streetlamp bokeh streaking horizontally across a moving cabin window.",
    state: {
      time: "6:40 PM",
      condition: "rain",
      summary: "Rain streaking past the cabin window",
      temperature: "55F",
      wind: "rushing crosswind",
      palette: "dusk",
      intensity: 0.78,
      exposure: "vehicle",
      phenomenon: "none",
    },
  },

  // ---- Fantasy & Arcane ----
  {
    id: "aurora-night",
    category: "fantasy",
    label: "Aurora night",
    shortLabel: "Aurora",
    description: "Polar ribbons dancing across a crisp starlit sky (shifts to nacreous pearl in polar day).",
    state: {
      time: "11:12 PM",
      condition: "clear",
      summary: "Aurora ribbons overhead",
      temperature: "26F",
      wind: "still polar air",
      palette: "night",
      intensity: 0.72,
      exposure: "outdoor",
      phenomenon: "aurora",
    },
  },
  {
    id: "sakura-breeze",
    category: "fantasy",
    label: "Blossom drift",
    shortLabel: "Blossoms",
    description: "Spring petals riding a warm afternoon breeze.",
    state: {
      time: "3:40 PM",
      condition: "clear",
      summary: "Petals drifting on the breeze",
      temperature: "69F",
      wind: "breezy",
      palette: "day",
      intensity: 0.62,
      exposure: "outdoor",
      phenomenon: "blossoms",
    },
  },
  {
    id: "ember-dusk",
    category: "fantasy",
    label: "Ember dusk",
    shortLabel: "Embers",
    description: "Glowing cinders rising into a dramatic twilight sky.",
    state: {
      time: "7:35 PM",
      condition: "cloudy",
      summary: "Cinders rising through dusk",
      temperature: "66F",
      wind: "warm updraft",
      palette: "dusk",
      intensity: 0.78,
      exposure: "outdoor",
      phenomenon: "embers",
    },
  },
  {
    id: "blood-moon",
    category: "fantasy",
    label: "Blood moon",
    shortLabel: "Blood Moon",
    description: "An eerie crimson lunar eclipse bathing the night in scarlet mist.",
    state: {
      time: "10:50 PM",
      condition: "clear",
      summary: "Crimson blood moon rising",
      temperature: "53F",
      wind: "hushed chill",
      palette: "night",
      intensity: 0.78,
      exposure: "outdoor",
      phenomenon: "blood-moon",
    },
  },
  {
    id: "arcane-sanctum",
    category: "fantasy",
    label: "Arcane aether",
    shortLabel: "Arcane",
    description: "Luminous rising runic motes and ethereal prismatic light inside an echoing sanctum.",
    state: {
      time: "10:20 PM",
      condition: "clear",
      summary: "Arcane aether motes rising through ethereal twilight",
      temperature: "58F",
      wind: "still",
      palette: "ethereal",
      intensity: 0.78,
      exposure: "outdoor",
      phenomenon: "arcane-aether",
      phenomena: ["arcane-aether", "god-rays"],
      biome: "cathedral",
    },
  },
  {
    id: "enchanted-spores",
    category: "fantasy",
    label: "Glowing spores",
    shortLabel: "Spores",
    description: "Bioluminescent fungal spores drifting through an enchanted woodland canopy.",
    state: {
      time: "9:40 PM",
      condition: "fog",
      summary: "Bioluminescent spores floating beneath the canopy",
      temperature: "60F",
      wind: "still",
      palette: "ethereal",
      intensity: 0.76,
      exposure: "canopy",
      phenomenon: "spores",
      phenomena: ["spores", "fireflies"],
      biome: "forest",
    },
  },
  {
    id: "will-o-wisp-marsh",
    category: "fantasy",
    label: "Will-o'-wisp marsh",
    shortLabel: "Wisps",
    description: "Spectral teal and violet wisps drifting over misty nocturnal wetlands.",
    state: {
      time: "11:05 PM",
      condition: "fog",
      summary: "Ghostly wisps hovering above the misty marsh",
      temperature: "57F",
      wind: "still",
      palette: "twilight",
      intensity: 0.78,
      exposure: "outdoor",
      phenomenon: "will-o-wisps",
      phenomena: ["will-o-wisps"],
      biome: "swamp",
    },
  },
  {
    id: "sunlit-canopy",
    category: "fantasy",
    label: "Sunlit canopy",
    shortLabel: "Canopy",
    description: "Dappled komorebi sunlight shafts, swaying leaf bokeh, and drifting golden pollen.",
    state: {
      time: "2:15 PM",
      condition: "clear",
      summary: "Dappled sunlight filtering through the forest canopy",
      temperature: "73F",
      wind: "gentle breeze",
      palette: "golden-hour",
      intensity: 0.68,
      exposure: "canopy",
      phenomenon: "leaf-canopy",
      phenomena: ["leaf-canopy", "pollen", "god-rays"],
      biome: "forest",
    },
  },

  // ---- Sci-Fi & Cosmic ----
  {
    id: "orbital-starship",
    category: "scifi",
    label: "Orbital starship",
    shortLabel: "Starship",
    description: "Starfield parallax and deep nebula through the viewport over a soothing warp-core hull hum.",
    state: {
      time: "11:00 PM",
      condition: "clear",
      summary: "Deep space and nebula drifting past the starship viewport",
      temperature: "68F",
      wind: "still",
      palette: "night",
      intensity: 0.76,
      exposure: "space",
      phenomenon: "cosmic-nebula",
      phenomena: ["cosmic-nebula"],
      biome: "starship",
    },
  },
  {
    id: "cosmic-nebula",
    category: "scifi",
    label: "Cosmic nebula",
    shortLabel: "Nebula",
    description: "Open alien sky painted with glowing magenta-teal nebula bands and shooting stars.",
    state: {
      time: "10:45 PM",
      condition: "clear",
      summary: "Luminous cosmic nebula stretching across the night sky",
      temperature: "52F",
      wind: "light night wind",
      palette: "twilight",
      intensity: 0.84,
      exposure: "outdoor",
      phenomenon: "cosmic-nebula",
      phenomena: ["cosmic-nebula", "meteor-shower"],
    },
  },
  {
    id: "neon-district",
    category: "scifi",
    label: "Neon cityscape",
    shortLabel: "Neon City",
    description: "Sweeping spotlights and electric magenta-cyan neon haze over a bustling futuristic metropolis.",
    state: {
      time: "10:40 PM",
      condition: "clear",
      summary: "Neon spotlights and electric haze over the night city",
      temperature: "64F",
      wind: "light city drift",
      palette: "neon",
      intensity: 0.82,
      exposure: "outdoor",
      phenomenon: "neon-haze",
      phenomena: ["neon-haze"],
      biome: "urban",
    },
  },
  {
    id: "rainy-neon-alley",
    category: "scifi",
    label: "Rainy neon street",
    shortLabel: "Neon Rain",
    description: "Steady rain reflecting cyan & magenta neon haze across slick urban pavement.",
    state: {
      time: "11:15 PM",
      condition: "rain",
      summary: "Rain shimmering in magenta and cyan neon glow",
      temperature: "58F",
      wind: "steady breeze",
      palette: "neon",
      intensity: 0.84,
      exposure: "outdoor",
      phenomenon: "neon-haze",
      phenomena: ["neon-haze"],
      biome: "urban",
    },
  },
  {
    id: "acid-rain-city",
    category: "scifi",
    label: "Cyberpunk drizzle",
    shortLabel: "Cyber Rain",
    description: "Iridescent emerald-cyan acid drizzle, neon haze, and brooding industrial hum.",
    state: {
      time: "11:30 PM",
      condition: "rain",
      summary: "Iridescent acid drizzle falling through neon industrial smog",
      temperature: "61F",
      wind: "steady gusts",
      palette: "neon",
      intensity: 0.84,
      exposure: "outdoor",
      phenomenon: "acid-rain",
      phenomena: ["acid-rain", "neon-haze"],
      biome: "industrial",
    },
  },
];

export function getWeatherScenePreset(presetId: string): WeatherScenePreset | null {
  return WEATHER_SCENE_PRESETS.find((preset) => preset.id === presetId) ?? null;
}

export function buildPresetWeatherState(
  presetId: string,
  currentState?: WeatherState | null,
  diurnalOverride?: SolarPhase | null,
  latitude?: number,
): Partial<WeatherState> | null {
  const preset = getWeatherScenePreset(presetId);
  if (!preset) return null;

  const baseState = currentState ?? makeDefaultWeatherState();
  const fallbackDate = isRealCalendarDate(baseState.date)
    ? baseState.date
    : formatDate(new Date());

  const resolvedPhenomena =
    preset.state.phenomena ??
    (preset.state.phenomenon && preset.state.phenomenon !== "none" ? [preset.state.phenomenon] : []);

  let time = preset.state.time;
  let palette = preset.state.palette;
  if (diurnalOverride) {
    time = timeForDiurnalPhase(diurnalOverride, fallbackDate, latitude);
    if (isTimePhasePalette(palette)) {
      palette = diurnalOverride;
    }
  }

  return {
    location: baseState.location,
    date: fallbackDate,
    exposure: preset.state.exposure ?? "outdoor",
    phenomenon: resolvedPhenomena[0] ?? "none",
    phenomena: resolvedPhenomena,
    biome: preset.state.biome ?? "auto",
    ...preset.state,
    time,
    palette,
    source: "manual",
  };
}

export function matchWeatherScenePreset(state?: WeatherState | null): string | null {
  if (!state) return null;

  const statePhenomena = getActivePhenomena(state);
  const match = WEATHER_SCENE_PRESETS.find((preset) => {
    const presetPhenomena =
      preset.state.phenomena ??
      (preset.state.phenomenon && preset.state.phenomenon !== "none" ? [preset.state.phenomenon] : []);
    return (
      preset.state.condition === state.condition &&
      preset.state.palette === state.palette &&
      preset.state.time === state.time &&
      preset.state.summary === state.summary &&
      preset.state.temperature === state.temperature &&
      preset.state.wind === state.wind &&
      (preset.state.exposure ?? "outdoor") === (state.exposure ?? "outdoor") &&
      presetPhenomena.join(",") === statePhenomena.join(",") &&
      Math.abs(preset.state.intensity - state.intensity) < 0.001
    );
  });

  return match?.id ?? null;
}
