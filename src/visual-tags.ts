import { resolveHudTimePhase, resolveLunarPhase } from "./time-utils";
import { parseHourFromTimeString } from "./shared";
import type { WeatherState } from "./types";

const CONDITION_VISUAL_TAGS: Record<WeatherState["condition"], (intensity: number) => string> = {
  clear: (intensity) => (intensity > 0.65 ? "crisp clear sky, vibrant atmospheric light" : "clear sky"),
  cloudy: (intensity) => (intensity > 0.65 ? "heavy overcast sky, dense cloud cover, diffused light" : "partly cloudy sky, soft clouds"),
  rain: (intensity) =>
    intensity > 0.72
      ? "heavy rain, streaking raindrops, wet reflective surfaces, rain mist"
      : intensity < 0.35
        ? "light drizzle, damp atmosphere, subtle raindrops"
        : "steady rain, falling raindrops, wet surfaces",
  storm: (intensity) =>
    intensity > 0.75
      ? "violent thunderstorm, dark cumulonimbus clouds, forked lightning flashes, torrential rain, dramatic storm lighting"
      : "thunderstorm, dark storm clouds, distant lightning, driving rain",
  snow: (intensity) =>
    intensity > 0.72
      ? "heavy snowfall, swirling blizzard flurries, frost-covered surfaces, wintry haze"
      : "falling snow, soft snowflakes, wintry atmosphere",
  fog: (intensity) =>
    intensity > 0.7
      ? "dense volumetric fog, thick low mist, shrouded silhouettes"
      : "atmospheric fog, low-lying mist, soft haze",
};

const PALETTE_VISUAL_TAGS: Record<WeatherState["palette"], string> = {
  dawn: "golden dawn lighting, warm sunrise horizon, soft morning glow",
  day: "natural daylight, balanced sky illumination",
  dusk: "warm dusk twilight, amber and violet sunset glow, long shadows",
  night: "night scene, deep nocturnal shadows",
  storm: "brooding slate-blue storm palette, high-contrast tempest lighting",
  mist: "muted pearl-grey mist palette, soft diffused contrast",
  snow: "crisp glacial blue-white palette, luminous wintry reflection",
};

const EXPOSURE_VISUAL_TAGS: Record<NonNullable<WeatherState["exposure"]>, string> = {
  outdoor: "outdoor setting, open sky",
  sheltered: "sheltered under cover, semi-open overhang, weather visible beyond shelter",
  indoor: "indoor interior setting, weather visible through windowpane, condensation on glass",
  underground: "underground subterranean setting, cavern haze, floating dust motes",
  underwater: "underwater submerged setting, shimmering ocean caustics, rising air bubbles, deep aquatic light",
  vehicle: "inside moving vehicle cabin, weather streaking across side windowpane, motion blur outside",
};

const PHENOMENON_VISUAL_TAGS: Record<NonNullable<WeatherState["phenomenon"]>, string> = {
  none: "",
  aurora: "aurora borealis, shimmering emerald and violet polar light ribbons in sky",
  blossoms: "drifting cherry blossom petals, floating pink sakura petals in the air",
  embers: "floating glowing embers, rising fiery cinders and warm sparks",
  ashfall: "falling volcanic ash, drifting grey soot flakes, hazy ash sky",
  fireflies: "glowing bioluminescent fireflies, soft drifting golden light motes",
  sandstorm: "swirling sandstorm, blowing ochre dust haze, airborne desert grit",
  "autumn-leaves": "drifting autumn maple leaves, tumbling crimson and golden foliage in the wind",
  "meteor-shower": "meteor shower, bright shooting stars streaking across the night sky",
  rainbow: "luminous prismatic rainbow arching through atmospheric mist",
  eclipse: "total solar eclipse, dark occulted sun ringed by blazing corona light, eerie twilight",
  "blood-moon": "crimson blood moon, scarlet lunar eclipse glow, moody red nocturnal light",
  "heat-haze": "shimmering heat haze, warm refractive horizon mirage, scorching atmospheric glare",
  hail: "driving hailstorm, icy translucent hail pellets bouncing on wet surfaces",
};

/**
 * Synthesizes comma-separated visual art descriptors from a `WeatherState`
 * for image-generation prompts (`{{weather_visual_tags}}`) and LumiState consumers.
 */
export function buildWeatherVisualTags(state: WeatherState | null): string {
  if (!state) return "";

  const exposure = state.exposure ?? "outdoor";
  const phenomenon = state.phenomenon ?? "none";
  const hour = parseHourFromTimeString(state.time);
  const phase = resolveHudTimePhase(state.palette, hour);
  const lunar = resolveLunarPhase(state.date, state.time);

  const segments: string[] = [];

  segments.push(EXPOSURE_VISUAL_TAGS[exposure]);

  if (exposure !== "underground" && exposure !== "underwater") {
    segments.push(PALETTE_VISUAL_TAGS[state.palette]);

    if (phase === "night" && (state.condition === "clear" || state.condition === "cloudy")) {
      if (phenomenon === "blood-moon") {
        segments.push("blood moon, crimson lunar glow");
      } else if (lunar.illumination >= 0.85) {
        segments.push("full moon, bright silver moonlight");
      } else if (lunar.illumination <= 0.12) {
        segments.push("new moon, dark starlit sky");
      } else {
        segments.push(`${lunar.label.toLowerCase()}, soft moonlight`);
      }
    }

    segments.push(CONDITION_VISUAL_TAGS[state.condition](state.intensity));
  }

  if (phenomenon !== "none") {
    segments.push(PHENOMENON_VISUAL_TAGS[phenomenon]);
  }

  if (exposure !== "underground" && exposure !== "indoor" && exposure !== "underwater" && exposure !== "vehicle") {
    const windText = state.wind.trim().toLowerCase();
    if (/hurricane|violent|gale|hard|strong|gust/.test(windText)) {
      segments.push("strong wind, windswept motion");
    } else if (/breezy|windy|steady/.test(windText)) {
      segments.push("gentle wind drift");
    }
  }

  if (state.season && exposure !== "underground" && exposure !== "underwater") {
    segments.push(`${state.season} season`);
  }

  return segments.filter(Boolean).join(", ");
}
