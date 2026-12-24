import { resolveDiurnalState, resolveLunarPhase } from "./time-utils";
import { getActivePhenomena } from "./shared";
import type { WeatherPhenomenon, WeatherState } from "./types";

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
  festival: "warm vermilion and lantern-gold festival lighting, celebratory ambient glow",
  neon: "cyberpunk neon magenta and electric cyan lighting, vibrant nightlife reflections",
  "golden-hour": "honeyed golden-hour sunlight, long warm amber shadows, glowing horizon",
  twilight: "deep indigo and violet twilight sky, atmospheric dusk glow",
  ethereal: "ethereal teal and lavender arcane illumination, dreamlike luminous haze",
  noir: "moody high-contrast silver-blue noir lighting, dramatic chiaroscuro shadows",
};

const EXPOSURE_VISUAL_TAGS: Record<NonNullable<WeatherState["exposure"]>, (isNight: boolean) => string> = {
  outdoor: () => "outdoor setting, open sky",
  sheltered: () => "sheltered under cover, semi-open overhang, weather visible beyond shelter",
  canopy: (isNight) =>
    isNight
      ? "beneath forest canopy at night, silver moonbeams through overhead leaves"
      : "beneath lush forest canopy, dappled komorebi sunlight filtering through leaves",
  indoor: (isNight) =>
    isNight
      ? "indoor interior setting, cozy warm lamp glow, night weather visible through windowpane"
      : "indoor interior setting, daylight window shafts, weather visible through windowpane, condensation on glass",
  underground: () => "underground subterranean setting, cavern haze, floating dust motes",
  underwater: (isNight) =>
    isNight
      ? "underwater submerged setting, soft nocturnal ocean caustics, drifting bioluminescent plankton, rising air bubbles, deep indigo aquatic light"
      : "underwater submerged setting, shimmering ocean caustics, rising air bubbles, deep aquatic light",
  vehicle: (isNight) =>
    isNight
      ? "inside moving vehicle cabin at night, passing warm streetlamp bokeh, weather streaking across side windowpane"
      : "inside moving vehicle cabin, weather streaking across side windowpane, motion blur outside",
  space: () => "inside starship viewport, deep starfield parallax, glowing cosmic nebula outside glass",
};

const PHENOMENON_VISUAL_TAGS: Record<WeatherPhenomenon, (isNight: boolean) => string> = {
  none: () => "",
  aurora: (isNight) =>
    isNight
      ? "aurora borealis, shimmering emerald and violet polar light ribbons in sky"
      : "iridescent pearlescent nacreous polar sky shimmer",
  blossoms: (isNight) =>
    isNight
      ? "moonlit drifting cherry blossom petals, soft silver-pink sakura petals in night air"
      : "drifting cherry blossom petals, floating pink sakura petals in the air",
  embers: (isNight) =>
    isNight
      ? "floating glowing embers, rising incandescent fiery cinders and warm sparks"
      : "rising smoky cinders and drifting embers in hazy air",
  ashfall: () => "falling volcanic ash, drifting grey soot flakes, hazy ash sky",
  fireflies: (isNight) =>
    isNight
      ? "glowing bioluminescent fireflies, soft drifting golden light motes"
      : "sunlit golden pollen and floating butterflies drifting lazily",
  sandstorm: () => "swirling sandstorm, blowing ochre dust haze, airborne desert grit",
  "autumn-leaves": () => "drifting autumn maple leaves, tumbling crimson and golden foliage in the wind",
  "meteor-shower": (isNight) =>
    isNight
      ? "meteor shower, bright shooting stars streaking across the night sky"
      : "rare blazing daylight bolide streak across high sky",
  rainbow: (isNight) =>
    isNight
      ? "ethereal pale-silver lunar moonbow arching softly through night mist"
      : "luminous prismatic rainbow arching through atmospheric mist",
  eclipse: () => "total solar eclipse, dark occulted sun ringed by blazing corona light, eerie twilight",
  "blood-moon": () => "crimson blood moon, scarlet lunar eclipse glow, moody red nocturnal light",
  "heat-haze": () => "shimmering heat haze, warm refractive horizon mirage, scorching atmospheric glare",
  hail: () => "driving hailstorm, icy translucent hail pellets bouncing on wet surfaces",
  fireworks: (isNight) =>
    isNight
      ? "vibrant festival fireworks bursting across the night sky, colorful starburst trails, illuminated clouds"
      : "daylight festival smoke-shell bursts and vibrant celebratory streamers in the sky",
  "sky-lanterns": (isNight) =>
    isNight
      ? "warm glowing paper sky lanterns floating upward into the night sky, golden candlelight"
      : "colorful painted festival kites and floating paper balloons drifting on sunlit air",
  "festival-lights": (isNight) =>
    isNight
      ? "warm hanging festival lantern garlands, glowing amber and crimson string-light bokeh"
      : "colorful overhead festival bunting and sunlit pennant streamers swaying gently",
  "neon-haze": (isNight) =>
    isNight
      ? "vibrant entertainment district neon haze, sweeping club spotlights, cyan and magenta reflections on wet streets"
      : "lively modern urban district signage and crisp daytime city haze",
  confetti: () => "tumbling colorful metallic confetti and fluttering parade streamers in the air",
  "god-rays": (isNight) =>
    isNight
      ? "silvery volumetric moonbeams piercing through night mist and clouds"
      : "dramatic golden volumetric crepuscular sunbeams piercing through clouds",
  pollen: () => "sunlit golden pollen and delicate dandelion seeds floating gently on warm air",
  "diamond-dust": (isNight) =>
    isNight
      ? "sparkling frozen diamond-dust ice crystals glinting under crisp moonlight"
      : "prismatic rainbow diamond-dust ice crystals sparkling in freezing sunlight",
  "leaf-canopy": (isNight) =>
    isNight
      ? "dappled silver moonlight filtering through swaying overhead canopy leaves"
      : "dappled golden komorebi sunlight filtering through swaying forest leaves",
  monsoon: () => "driving monsoon squall, wind-whipped sheets of torrential rain and heavy spray",
  "wildfire-haze": (isNight) =>
    isNight
      ? "oppressive dark wildfire smoke haze with eerie smoldering orange horizon glow"
      : "thick amber-ochre wildfire smoke veil with hazy orange sun",
  whirlwind: () => "swirling wind vortex, spiraling eddies of dust, leaves, and debris",
  "will-o-wisps": (isNight) =>
    isNight
      ? "eerie glowing teal and violet will-o'-wisps drifting mysteriously through night mist"
      : "faint ethereal mist orbs hovering softly in dim air",
  "arcane-aether": (isNight) =>
    isNight
      ? "luminous rising arcane runes, glowing cyan and violet magical aether motes"
      : "translucent prismatic crystal mana motes refracting daylight",
  spores: (isNight) =>
    isNight
      ? "floating bioluminescent teal and emerald fungal spores glowing in dark air"
      : "drifting dusty sunlit woodland spores floating in hazy light",
  "cosmic-nebula": () => "deep-space cosmic nebula bands in magenta and teal, glittering dense starfield",
  "acid-rain": () => "iridescent emerald-cyan acid drizzle, cyberpunk neon rain haze, slick reflective streets",
};

/**
 * Synthesizes comma-separated visual art descriptors from a `WeatherState`
 * for image-generation prompts (`{{weather_visual_tags}}`) and LumiState consumers.
 */
export function buildWeatherVisualTags(state: WeatherState | null): string {
  if (!state) return "";

  const exposure = state.exposure ?? "outdoor";
  const activePhenomena = getActivePhenomena(state);
  const diurnal = resolveDiurnalState(state.palette, state.date, state.time);
  const isNight = diurnal.phase === "night" || diurnal.night >= 0.55;
  const lunar = resolveLunarPhase(state.date, state.time);

  const segments: string[] = [];

  segments.push(EXPOSURE_VISUAL_TAGS[exposure](isNight));

  if (exposure !== "underground" && exposure !== "underwater" && exposure !== "space") {
    segments.push(PALETTE_VISUAL_TAGS[state.palette]);

    if (diurnal.phase === "night" && (state.condition === "clear" || state.condition === "cloudy")) {
      if (activePhenomena.includes("blood-moon")) {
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

  for (const phen of activePhenomena) {
    const desc = PHENOMENON_VISUAL_TAGS[phen]?.(isNight);
    if (desc) segments.push(desc);
  }

  if (
    exposure !== "underground" &&
    exposure !== "indoor" &&
    exposure !== "underwater" &&
    exposure !== "vehicle" &&
    exposure !== "space"
  ) {
    const windText = state.wind.trim().toLowerCase();
    if (/hurricane|violent|gale|hard|strong|gust/.test(windText)) {
      segments.push("strong wind, windswept motion");
    } else if (/breezy|windy|steady/.test(windText)) {
      segments.push("gentle wind drift");
    }
  }

  if (state.season && exposure !== "underground" && exposure !== "underwater" && exposure !== "space") {
    segments.push(`${state.season} season`);
  }

  return segments.filter(Boolean).join(", ");
}
