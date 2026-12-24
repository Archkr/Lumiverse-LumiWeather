import { clamp, getActivePhenomena, hasPhenomenon } from "./shared";
import { resolveDiurnalState } from "./time-utils";
import type {
  CustomAmbientTrackConfig,
  CustomAmbientTrackSlot,
  SoundscapeMixPreset,
  SoundscapeSampleKey,
  WeatherExposure,
  WeatherPrefs,
  WeatherState,
  WeatherWindDirection,
} from "./types";

export interface WeatherSoundscapeOptions {
  requestSample?: (key: SoundscapeSampleKey) => void;
}

export type ShimmerStyle =
  | "none"
  | "aurora"
  | "fireflies"
  | "blossoms"
  | "eclipse"
  | "blood-moon"
  | "meteor-shower"
  | "rainbow"
  | "will-o-wisps"
  | "arcane-aether"
  | "spores"
  | "cosmic-nebula"
  | "diamond-dust"
  | "sky-lanterns";
export type SoundscapeBiome =
  | "none"
  | "coastal"
  | "forest"
  | "water"
  | "urban"
  | "cozy-interior"
  | "alpine"
  | "desert"
  | "nautical"
  | "festival"
  | "entertainment"
  | "market"
  | "tavern"
  | "cathedral"
  | "swamp"
  | "industrial"
  | "starship";
export type SoundscapeVehicleKind = "none" | "train" | "carriage" | "road" | "vessel";
export type SoundscapeReverbKind = "room" | "wide";
export type SoundscapeAcousticSpace =
  | "open-air"
  | "cozy-room"
  | "hall-cathedral"
  | "alley-plaza"
  | "cavern"
  | "metal-hull";

export interface SoundscapeLayerDescriptor {
  label: string;
  level: number;
  kind: "weather" | "biome" | "phenomenon" | "wildlife" | "custom";
}

export interface ActiveSoundscapeSummary {
  active: boolean;
  summary: string;
  acoustics: string;
  layers: SoundscapeLayerDescriptor[];
}

export interface SoundscapeProfile {
  active: boolean;
  exposure: WeatherExposure;
  biome: SoundscapeBiome;
  mixPreset: SoundscapeMixPreset;
  vehicleKind: SoundscapeVehicleKind;
  reverbKind: SoundscapeReverbKind;
  /** Distinct spatial impulse response shaping the room/hall/plaza/hull acoustics. */
  acousticSpace: SoundscapeAcousticSpace;
  /** Diurnal daylight factor [0..1] carried through for live event tone & micro-events. */
  daylightFactor: number;
  microEventsEnabled: boolean;
  worldChimesEnabled: boolean;
  wildlifeEnabled: boolean;
  warmthEnabled: boolean;
  masterGain: number;
  lowpassHz: number;
  /** Convolution reverb return level (room / shelter / cave size cue). */
  reverbWet: number;
  rainWashGain: number;
  rainPatterGain: number;
  /** Warm hollow wooden/awning rain resonance when sheltered under eaves/porch. */
  shelteredRoofGain: number;
  /** Individual droplet impacts per second (granular layer on top of the wash). */
  dropletRate: number;
  /** 0..1 crossfade between the sparse (light shower) and dense (downpour) ground textures. */
  rainDensity: number;
  windGain: number;
  windCenterHz: number;
  /** -0.5..0.5 stereo pan bias derived from tagged wind direction. */
  windPanBias: number;
  /** 0..1 how much the wind surges and lulls between gusts. */
  gustiness: number;
  windWhistleGain: number;
  sandGritGain: number;
  /** Quiet ever-present air / room tone so calm scenes are never dead silent. */
  airBedGain: number;
  airBedToneHz: number;
  emberCrackleGain: number;
  /** Cozy subtle indoor hearth crackle on freezing/winter indoor scenes. */
  winterHearthGain: number;
  shimmerDroneGain: number;
  shimmerStyle: ShimmerStyle;
  sparkleGain: number;
  /** Sparkle chimes per second. */
  sparkleRate: number;
  /** Wind-driven pentatonic chimes for cherry blossoms. */
  windChimeGain: number;
  /** Coastal rolling ocean surf bed. */
  surfGain: number;
  /** Daytime coastal distant gull calls. */
  gullGain: number;
  /** Rare distant coastal harbor foghorn during fog. */
  foghornGain: number;
  /** River/creek/lake continuous flowing water bed. */
  brookGain: number;
  /** Sharp glassy sleet/ice-pellet taps in windy or heavy snow. */
  sleetGain: number;
  /** Crisp high-impact hailstone clatter during hail phenomenon. */
  hailGain: number;
  /** Dry autumn leaf skittering bursts driven by wind gusts. */
  autumnLeafGain: number;
  /** Slow mellow condensation drips during fog. */
  condensationDripGain: number;
  /** Subtle wood/shutter/branch/hull creaks in indoor storms, nautical decks, or cold winter. */
  creakGain: number;
  /** Deep sub-bass subterranean airflow/draft when underground. */
  cavernRumbleGain: number;
  /** Eerie muted subterranean rumble beneath volcanic ashfall. */
  volcanicRumbleGain: number;
  /** Dedicated hydrophone current bed when submerged underwater. */
  underwaterGain: number;
  /** Clustered rising underwater air bubbles. */
  bubbleGain: number;
  /** Subtle moving cabin motion bed (train rail cadence, road hum, carriage, vessel). */
  vehicleCabinGain: number;
  /** Distant muted city hum / wet street wash for urban biome. */
  urbanHumGain: number;
  /** Warm distant festival plaza murmur & celebration bed (diurnal). */
  festivalCrowdGain: number;
  /** Muffled distant entertainment-district club bass pulse & neon wash (stronger at dusk/night). */
  nightlifePulseGain: number;
  /** Cozy tavern / daytime cafe conversational murmur bed (diurnal). */
  tavernGain: number;
  /** Open-air bazaar / night-market plaza bustle bed (diurnal). */
  marketGain: number;
  /** Starship / orbital warp-core sub-hum & life-support cabin bed. */
  starshipHullGain: number;
  /** Humid swamp / marsh water laps & nocturnal wetland bed. */
  swampGain: number;
  /** Echoing stone cathedral / ruins hall draft bed. */
  cathedralDraftGain: number;
  /** Industrial / cyberpunk transformer hum & ventilation airflow bed. */
  industrialHumGain: number;
  /** Gentle woody grandfather/wall clock tick-tock in quiet study/library/manor interiors. */
  clockTickGain: number;
  /** Eerie low harmonic stillness beneath solar eclipse or blood moon. */
  eclipseDroneGain: number;
  /** Subtle distant rolling thunder swells between visible lightning flashes. */
  stormRumbleGain: number;
  cricketGain: number;
  birdGain: number;
  /** Livelier overlapping birdsong cadence at dawn. */
  dawnChorus: boolean;
  /** Distant nocturnal owl hoots on calm/misty autumn, winter, or forest nights. */
  owlGain: number;
  /** Warm spring/summer nocturnal frogs & peepers (boosted near water or damp air). */
  frogGain: number;
  /** Undulating hot-afternoon summer cicada shimmer. */
  cicadaGain: number;
  caveDripGain: number;
  thunderGainScale: number;
  /** 0..1 bias toward close (sharp crack, short delay) versus distant strikes. */
  thunderProximity: number;
}

const EXPOSURE_LOWPASS_HZ: Record<WeatherExposure, number> = {
  outdoor: 16000,
  sheltered: 4200,
  canopy: 9800,
  indoor: 420,
  underground: 240,
  underwater: 280,
  vehicle: 480,
  space: 260,
};

const EXPOSURE_REVERB_WET: Record<WeatherExposure, number> = {
  outdoor: 0.12,
  sheltered: 0.2,
  canopy: 0.18,
  indoor: 0.24,
  underground: 0.5,
  underwater: 0.45,
  vehicle: 0.18,
  space: 0.28,
};

function byExposure(exposure: WeatherExposure, outdoor: number, sheltered: number, indoor: number, underground: number): number {
  switch (exposure) {
    case "sheltered":
    case "canopy":
      return sheltered;
    case "indoor":
    case "vehicle":
      return indoor;
    case "underground":
    case "underwater":
    case "space":
      return underground;
    default:
      return outdoor;
  }
}

function resolveWindStrengthFactor(wind: string): number {
  const normalized = wind.trim().toLowerCase();
  if (/hurricane|violent|gale|hard|strong|gust|howl/.test(normalized)) return 0.92;
  if (/steady|breezy|windy|crosswind|brisk/.test(normalized)) return 0.54;
  if (/light|soft|cool drift|gentle/.test(normalized)) return 0.26;
  if (/still|calm|hushed|none/.test(normalized)) return 0.06;
  return 0.34;
}

export function resolveSoundscapeBiome(location: string, summary = ""): SoundscapeBiome {
  const text = `${location} ${summary}`.trim();
  if (!text) return "none";
  if (
    /\b(starship|spaceship|orbital|space station|spacecraft|bridge deck|airlock|hyperdrive|warp|nebula|orbit|shuttle bay|cosmos)\b/i.test(
      text,
    )
  ) {
    return "starship";
  }
  if (
    /\b(festival|matsuri|carnival|fairground|county fair|lantern festival|street fair|parade|celebration|fireworks|jubilee|fete|fête|masquerade)\b/i.test(
      text,
    )
  ) {
    return "festival";
  }
  if (
    /\b(entertainment district|nightlife|neon district|nightclub|club district|arcade|casino|theater district|theatre district|red light|jazz club|cabaret|concert hall|karaoke|bar street)\b/i.test(
      text,
    )
  ) {
    return "entertainment";
  }
  if (
    /\b(market|marketplace|bazaar|night market|souk|agora|merchant square|trading post|flea market|stalls|plaza market)\b/i.test(
      text,
    )
  ) {
    return "market";
  }
  if (
    /\b(tavern|pub|alehouse|saloon|bar|cantina|izakaya|bistro|cafe|café|coffeehouse|teahouse|inn common room|taproom|mead hall)\b/i.test(
      text,
    )
  ) {
    return "tavern";
  }
  if (
    /\b(cathedral|church|chapel|abbey|monastery|sanctuary|temple|shrine|basilica|ruins|ancient hall|crypt|cloister|mausoleum)\b/i.test(
      text,
    )
  ) {
    return "cathedral";
  }
  if (/\b(swamp|marsh|bog|bayou|fen|wetlands?|mire|mangrove)\b/i.test(text)) {
    return "swamp";
  }
  if (
    /\b(factory|foundry|industrial|warehouse|refinery|power plant|reactor|underbelly|slums|reactor core|machinery|smelter|dockyard)\b/i.test(
      text,
    )
  ) {
    return "industrial";
  }
  if (
    /\b(galleon|frigate|schooner|brigantine|brig|sloop|caravel|clipper|sailing ship|sailboat|yacht|ship deck|at sea|open sea|pirate ship|vessel|mast|bow deck|stern deck|quarterdeck)\b/i.test(
      text,
    )
  ) {
    return "nautical";
  }
  if (
    /\b(ocean|sea|seaside|coast|coastal|beach|shore|shoreline|harbor|harbour|bay|port|pier|dock|wharf|island|cove|lighthouse|reef|tide|marina|boardwalk|surf|wingull|seagull|gulls?)\b/i.test(
      text,
    ) ||
    /[a-z](cove|port|bay|shore|beach|harbor|harbour)\b/i.test(text)
  ) {
    return "coastal";
  }
  if (/\b(river|creek|stream|brook|waterfall|falls|lake|pond|lagoon|spring|canal|estuary)\b/i.test(text)) {
    return "water";
  }
  if (/\b(forest|woods|woodland|park|grove|glade|jungle|rainforest|meadow|orchard|garden|pine|timber|trail|thicket|canopy)\b/i.test(text)) {
    return "forest";
  }
  if (/\b(desert|dunes?|sahara|wasteland|badlands|mesa|arid|oasis|sand sea|sunbaked)\b/i.test(text)) {
    return "desert";
  }
  if (/\b(mountain|peak|summit|ridge|cliff|glacier|highland|crag|alps|alpine|spire|pass)\b/i.test(text)) {
    return "alpine";
  }
  if (/\b(inn|library|study|manor|parlor|parlour|lounge|bookshop|bookstore|cottage|hearth|fireplace|mansion|dorm|tea room|chalet)\b/i.test(text)) {
    return "cozy-interior";
  }
  if (/\b(city|downtown|metro|metropolis|street|alley|alleyway|neon|plaza|station|skyscraper|rooftop|subway|avenue|district|boulevard|skyline)\b/i.test(text)) {
    return "urban";
  }
  return "none";
}

export function resolveSoundscapeVehicleKind(location: string, summary = ""): SoundscapeVehicleKind {
  const text = `${location} ${summary}`.trim();
  if (!text) return "road";
  if (/\b(train|rail|railcar|express|locomotive|subway|metro|tram|sleeper car|dining car)\b/i.test(text)) {
    return "train";
  }
  if (/\b(carriage|coach|wagon|stagecoach|cart)\b/i.test(text)) {
    return "carriage";
  }
  if (/\b(ship|airship|zeppelin|starship|shuttle|ferry|boat|vessel|cockpit)\b/i.test(text)) {
    return "vessel";
  }
  return "road";
}

export function parseTemperatureFahrenheit(temperature: string): number | null {
  const match = temperature.trim().match(/^(-?\d+(?:\.\d+)?)\s*\u00b0?\s*(F(?:ahrenheit)?|C(?:elsius)?)\b/i);
  if (!match) return null;
  const amount = Number.parseFloat(match[1]!);
  if (!Number.isFinite(amount)) return null;
  const isCelsius = match[2]![0]!.toUpperCase() === "C";
  return isCelsius ? amount * (9 / 5) + 32 : amount;
}

export function resolveWindDirectionPan(windDirection: WeatherWindDirection, wind: string): number {
  if (windDirection === "west" || windDirection === "northwest" || windDirection === "southwest") return -0.35;
  if (windDirection === "east" || windDirection === "northeast" || windDirection === "southeast") return 0.35;
  if (windDirection === "north" || windDirection === "south") return 0;
  const normalized = wind.trim().toLowerCase();
  if (/\b(west|westerly|northwest|southwest|from left)\b/.test(normalized)) return -0.35;
  if (/\b(east|easterly|northeast|southeast|from right)\b/.test(normalized)) return 0.35;
  return 0;
}

function round3(value: number): number {
  return Number(value.toFixed(3));
}

function silentProfile(exposure: WeatherExposure, mixPreset: SoundscapeMixPreset = "balanced"): SoundscapeProfile {
  return {
    active: false,
    exposure,
    biome: "none",
    mixPreset,
    vehicleKind: "none",
    reverbKind: exposure === "indoor" || exposure === "sheltered" || exposure === "vehicle" ? "room" : "wide",
    acousticSpace:
      exposure === "space"
        ? "metal-hull"
        : exposure === "underground"
          ? "cavern"
          : exposure === "indoor" || exposure === "sheltered" || exposure === "vehicle"
            ? "cozy-room"
            : "open-air",
    daylightFactor: 1,
    microEventsEnabled: true,
    worldChimesEnabled: true,
    wildlifeEnabled: false,
    warmthEnabled: true,
    masterGain: 0,
    lowpassHz: EXPOSURE_LOWPASS_HZ[exposure],
    reverbWet: 0,
    rainWashGain: 0,
    rainPatterGain: 0,
    shelteredRoofGain: 0,
    dropletRate: 0,
    rainDensity: 0,
    windGain: 0,
    windCenterHz: 200,
    windPanBias: 0,
    gustiness: 0,
    windWhistleGain: 0,
    sandGritGain: 0,
    airBedGain: 0,
    airBedToneHz: 800,
    emberCrackleGain: 0,
    winterHearthGain: 0,
    shimmerDroneGain: 0,
    shimmerStyle: "none",
    sparkleGain: 0,
    sparkleRate: 0,
    windChimeGain: 0,
    surfGain: 0,
    gullGain: 0,
    foghornGain: 0,
    brookGain: 0,
    sleetGain: 0,
    hailGain: 0,
    autumnLeafGain: 0,
    condensationDripGain: 0,
    creakGain: 0,
    cavernRumbleGain: 0,
    volcanicRumbleGain: 0,
    underwaterGain: 0,
    bubbleGain: 0,
    vehicleCabinGain: 0,
    urbanHumGain: 0,
    festivalCrowdGain: 0,
    nightlifePulseGain: 0,
    tavernGain: 0,
    marketGain: 0,
    starshipHullGain: 0,
    swampGain: 0,
    cathedralDraftGain: 0,
    industrialHumGain: 0,
    clockTickGain: 0,
    eclipseDroneGain: 0,
    stormRumbleGain: 0,
    cricketGain: 0,
    birdGain: 0,
    dawnChorus: false,
    owlGain: 0,
    frogGain: 0,
    cicadaGain: 0,
    caveDripGain: 0,
    thunderGainScale: 0,
    thunderProximity: 0,
  };
}

/**
 * Pure human-readable summary of all currently active soundscape layers and acoustic
 * shaping, used by the Studio live active-layers readout.
 */
export function describeActiveSoundscapeLayers(
  profile: SoundscapeProfile | null,
  customTrack?: CustomAmbientTrackConfig | (CustomAmbientTrackConfig | null)[] | null,
): ActiveSoundscapeSummary {
  if (!profile || !profile.active) {
    return {
      active: false,
      summary: "Soundscape silent",
      acoustics: "Inactive",
      layers: [],
    };
  }

  const layers: SoundscapeLayerDescriptor[] = [];
  const push = (label: string, level: number, kind: SoundscapeLayerDescriptor["kind"]) => {
    if (level > 0.01) layers.push({ label, level: Math.min(1, level), kind });
  };

  if (profile.underwaterGain > 0.01) push("Ocean Current", profile.underwaterGain, "weather");
  if (profile.bubbleGain > 0.01) push("Rising Bubbles", profile.bubbleGain, "weather");
  if (profile.starshipHullGain > 0.01) push("Starship Hull", profile.starshipHullGain, "biome");
  if (profile.vehicleCabinGain > 0.01) {
    const vLabel =
      profile.vehicleKind === "train"
        ? "Train Cabin"
        : profile.vehicleKind === "carriage"
          ? "Carriage Ride"
          : profile.vehicleKind === "vessel"
            ? "Vessel Hum"
            : "Cabin Hum";
    push(vLabel, profile.vehicleCabinGain, "biome");
  }
  if (profile.rainWashGain > 0.01) {
    push(profile.exposure === "indoor" || profile.exposure === "vehicle" ? "Window Rain" : "Rain", profile.rainWashGain, "weather");
  }
  if (profile.shelteredRoofGain > 0.01) push("Roof Rain", profile.shelteredRoofGain, "weather");
  if (profile.hailGain > 0.01) push("Hail Impacts", profile.hailGain, "phenomenon");
  if (profile.sleetGain > 0.01) push("Sleet Taps", profile.sleetGain, "weather");
  if (profile.windGain > 0.05) push("Wind", profile.windGain, "weather");
  if (profile.thunderGainScale > 0.01 || profile.stormRumbleGain > 0.01) {
    push("Thunder", Math.max(profile.thunderGainScale, profile.stormRumbleGain), "weather");
  }
  if (profile.festivalCrowdGain > 0.01) push(profile.daylightFactor > 0.55 ? "Festival Plaza" : "Night Festival", profile.festivalCrowdGain, "biome");
  if (profile.nightlifePulseGain > 0.01) push(profile.daylightFactor > 0.55 ? "Arcade District" : "Nightlife Pulse", profile.nightlifePulseGain, "biome");
  if (profile.marketGain > 0.01) push(profile.daylightFactor > 0.55 ? "Bazaar Plaza" : "Night Market", profile.marketGain, "biome");
  if (profile.tavernGain > 0.01) push(profile.daylightFactor > 0.55 ? "Cafe / Inn" : "Evening Tavern", profile.tavernGain, "biome");
  if (profile.cathedralDraftGain > 0.01) push("Cathedral Hall", profile.cathedralDraftGain, "biome");
  if (profile.swampGain > 0.01) push("Wetland Marsh", profile.swampGain, "biome");
  if (profile.industrialHumGain > 0.01) push("Industrial Hum", profile.industrialHumGain, "biome");
  if (profile.surfGain > 0.01) push("Coastal Surf", profile.surfGain, "biome");
  if (profile.brookGain > 0.01) push("Woodland Brook", profile.brookGain, "biome");
  if (profile.urbanHumGain > 0.01) push("Urban Hum", profile.urbanHumGain, "biome");
  if (profile.clockTickGain > 0.01) push("Clock Tick", profile.clockTickGain, "biome");
  if (profile.foghornGain > 0.01) push("Harbor Foghorn", profile.foghornGain, "biome");
  if (profile.emberCrackleGain > 0.01) push("Embers", profile.emberCrackleGain, "phenomenon");
  else if (profile.winterHearthGain > 0.01) push("Cozy Hearth", profile.winterHearthGain, "biome");
  if (profile.sandGritGain > 0.01) push("Sand / Ash Grit", profile.sandGritGain, "phenomenon");
  if (profile.autumnLeafGain > 0.01) push("Autumn Leaves", profile.autumnLeafGain, "phenomenon");
  if (profile.shimmerDroneGain > 0.01 || profile.sparkleGain > 0.01) {
    const label =
      profile.shimmerStyle === "aurora"
        ? "Aurora Shimmer"
        : profile.shimmerStyle === "fireflies"
          ? "Firefly Chimes"
          : profile.shimmerStyle === "blossoms"
            ? "Blossom Chimes"
            : profile.shimmerStyle === "meteor-shower"
              ? "Meteor Glints"
              : profile.shimmerStyle === "rainbow"
                ? "Rainbow Air"
                : profile.shimmerStyle === "will-o-wisps"
                  ? "Wisp Resonance"
                  : profile.shimmerStyle === "arcane-aether"
                    ? "Arcane Aether"
                    : profile.shimmerStyle === "spores"
                      ? "Fungal Spores"
                      : profile.shimmerStyle === "cosmic-nebula"
                        ? "Cosmic Nebula"
                        : profile.shimmerStyle === "diamond-dust"
                          ? "Ice Crystal Glint"
                          : profile.shimmerStyle === "sky-lanterns"
                            ? "Lantern Chimes"
                            : "Atmospheric Drone";
    push(label, Math.max(profile.shimmerDroneGain, profile.sparkleGain), "phenomenon");
  }
  if (profile.eclipseDroneGain > 0.01) {
    push(profile.shimmerStyle === "blood-moon" ? "Blood Moon Drone" : "Eclipse Hush", profile.eclipseDroneGain, "phenomenon");
  }
  if (profile.cavernRumbleGain > 0.01) push("Cavern Draft", profile.cavernRumbleGain, "biome");
  if (profile.volcanicRumbleGain > 0.01) push("Volcanic Rumble", profile.volcanicRumbleGain, "phenomenon");
  if (profile.caveDripGain > 0.01) push("Cave Drips", profile.caveDripGain, "biome");
  if (profile.creakGain > 0.01) push(profile.biome === "nautical" ? "Hull Creaks" : "Timber Creaks", profile.creakGain, "biome");
  if (profile.birdGain > 0.01) push(profile.dawnChorus ? "Dawn Chorus" : "Birdsong", profile.birdGain, "wildlife");
  if (profile.cricketGain > 0.01) push("Crickets", profile.cricketGain, "wildlife");
  if (profile.cicadaGain > 0.01) push("Cicadas", profile.cicadaGain, "wildlife");
  if (profile.owlGain > 0.01) push("Distant Owl", profile.owlGain, "wildlife");
  if (profile.frogGain > 0.01) push("Frogs", profile.frogGain, "wildlife");
  if (profile.gullGain > 0.01) push("Sea Gulls", profile.gullGain, "wildlife");
  const trackList = Array.isArray(customTrack) ? customTrack : customTrack ? [customTrack] : [];
  for (const track of trackList) {
    if (track?.enabled) push(`Custom: ${track.name}`, track.volume, "custom");
  }

  const lpLabel = profile.lowpassHz >= 15000 ? "Open air" : `Low-pass ${Math.round(profile.lowpassHz)} Hz`;
  const spaceLabels: Record<SoundscapeAcousticSpace, string> = {
    "open-air": "Open-air reverb",
    "cozy-room": "Cozy room",
    "hall-cathedral": "Cathedral hall",
    "alley-plaza": "Plaza slapback",
    cavern: "Cavern reverb",
    "metal-hull": "Metal hull",
  };
  const revLabel = spaceLabels[profile.acousticSpace] ?? (profile.reverbKind === "room" ? "Room reverb" : "Wide reverb");
  const presetLabel =
    profile.mixPreset === "asmr"
      ? "ASMR Sleep"
      : profile.mixPreset === "cinematic"
        ? "Cinematic"
        : profile.mixPreset === "study"
          ? "Study"
          : "Balanced";

  return {
    active: true,
    summary: layers.length > 0 ? layers.slice(0, 6).map((l) => l.label).join(" · ") : "Quiet air bed",
    acoustics: `${lpLabel} · ${revLabel} · ${presetLabel}`,
    layers,
  };
}

/**
 * Pure acoustic profile resolver for the active weather scene.
 * Computes filter cutoffs, layer gains, and event densities deterministically for
 * both unit tests and the live WebAudio synthesizer. All the moment-to-moment
 * variation (gusts, swells, droplets, wildlife) is layered on top by the engine.
 */
export function resolveSoundscapeProfile(
  state: WeatherState | null,
  prefs: WeatherPrefs,
  visible = true,
): SoundscapeProfile {
  const soundEnabled = Boolean(prefs.soundEnabled);
  const mixPreset: SoundscapeMixPreset = prefs.soundMixPreset ?? "balanced";
  const warmthEnabled = mixPreset === "asmr" ? true : prefs.soundWarmthEnabled !== false;
  const waterEnabled = prefs.waterEnabled !== false;
  const wildlifeEnabled = prefs.wildlifeEnabled !== false;
  const airBedEnabled = prefs.airBedEnabled !== false;
  const phenomenaAudioEnabled = prefs.phenomenaAudioEnabled !== false;
  const hearthMode = prefs.soundHearthMode ?? "auto";
  const biomeOverride = prefs.soundBiomeOverride ?? "auto";
  const volume = clamp(Number.isFinite(prefs.soundVolume) ? (prefs.soundVolume as number) : 0.45, 0, 1);
  const rainVolume = clamp(Number.isFinite(prefs.rainVolume) ? (prefs.rainVolume as number) : 1, 0, 1);
  const windVolume = clamp(Number.isFinite(prefs.windVolume) ? (prefs.windVolume as number) : 1, 0, 1);
  const thunderVolume = clamp(Number.isFinite(prefs.thunderVolume) ? (prefs.thunderVolume as number) : 1, 0, 1);
  const ambienceVolume = clamp(
    Number.isFinite(prefs.ambienceVolume) ? (prefs.ambienceVolume as number) : 1,
    0,
    1,
  );
  const exposure: WeatherExposure = state?.exposure ?? "outdoor";
  const baseLowpassHz = EXPOSURE_LOWPASS_HZ[exposure];

  if (!visible || !soundEnabled || prefs.pauseEffects || !state || volume <= 0) {
    return silentProfile(exposure, mixPreset);
  }

  const effectiveIntensity = clamp(state.intensity * prefs.intensity, 0, 1.5);
  const normalizedIntensity = clamp(effectiveIntensity / 1.2, 0, 1);
  const activePhenomena = getActivePhenomena(state);
  const has = (p: Parameters<typeof hasPhenomenon>[1]) => hasPhenomenon(state, p);
  const phenomenon = activePhenomena[0] ?? "none";
  const diurnal = resolveDiurnalState(state.palette, state.date, state.time);
  const microEventsEnabled = prefs.microEventsEnabled !== false;
  const worldChimesEnabled = prefs.worldChimesEnabled !== false;
  const condition = state.condition;
  const rainLike = condition === "rain" || condition === "storm" || has("monsoon") || has("acid-rain");
  const isStorm = condition === "storm";
  const isSnow = condition === "snow";
  const isFog = condition === "fog";
  const isUnderwater = exposure === "underwater";
  const isVehicle = exposure === "vehicle";
  const isSpace = exposure === "space";
  const isCanopy = exposure === "canopy";
  const isSubterranean = exposure === "underground";
  const stateBiome = state.biome && state.biome !== "auto" ? state.biome : null;
  const biome: SoundscapeBiome =
    biomeOverride !== "auto"
      ? biomeOverride
      : isSpace
        ? "starship"
        : stateBiome ??
          (has("neon-haze")
            ? "entertainment"
            : has("fireworks") || has("sky-lanterns") || has("festival-lights") || has("confetti")
              ? "festival"
              : resolveSoundscapeBiome(state.location, state.summary));
  const vehicleKind: SoundscapeVehicleKind = isVehicle
    ? resolveSoundscapeVehicleKind(state.location, state.summary)
    : "none";
  const tempF = parseTemperatureFahrenheit(state.temperature);
  const isFreezing = (tempF !== null && tempF <= 36) || isSnow || has("diamond-dust");
  const isHot = (tempF !== null && tempF >= 78) || has("heat-haze");
  const isHotSpring = (tempF !== null && tempF >= 80) || has("heat-haze");
  const reverbKind: SoundscapeReverbKind =
    exposure === "indoor" || exposure === "sheltered" || isVehicle ? "room" : "wide";
  const acousticSpace: SoundscapeAcousticSpace =
    isSpace || biome === "starship" || biome === "industrial"
      ? "metal-hull"
      : isSubterranean || isUnderwater
        ? "cavern"
        : biome === "cathedral"
          ? "hall-cathedral"
          : biome === "entertainment" || biome === "festival" || biome === "market" || biome === "urban"
            ? exposure === "indoor" || isVehicle
              ? "cozy-room"
              : "alley-plaza"
            : exposure === "indoor" || exposure === "sheltered" || isVehicle
              ? "cozy-room"
              : "open-air";

  // Snow blankets high frequencies outdoors, creating a hushed winter acoustic feel.
  let lowpassHz = isSnow && exposure === "outdoor" ? 9200 : baseLowpassHz;
  if (mixPreset === "asmr") {
    lowpassHz = Math.min(lowpassHz, 6800);
  }

  // --- Underwater hydrophone bed & rising bubbles -----------------------------
  const underwaterGain = isUnderwater ? clamp(0.32 + normalizedIntensity * 0.28, 0.28, 0.62) : 0;
  const bubbleGain = isUnderwater ? clamp(0.24 + normalizedIntensity * 0.24, 0.2, 0.5) : 0;

  // --- Moving vehicle cabin motion bed ----------------------------------------
  const vehicleCabinGain = isVehicle ? clamp(0.26 + normalizedIntensity * 0.14, 0.24, 0.44) : 0;

  // --- Rain & sheltered roof resonance ----------------------------------------
  const rainWashBase =
    rainLike && !isSubterranean && !isUnderwater && !isSpace
      ? clamp(0.2 + normalizedIntensity * 0.52 + (isStorm ? 0.14 : 0) + (has("monsoon") ? 0.16 : 0), 0.15, 0.94)
      : 0;
  const rainPatterBase =
    rainLike && !isSubterranean && !isUnderwater && !isSpace
      ? clamp(0.14 + normalizedIntensity * 0.44 + (isStorm ? 0.08 : 0) + (has("acid-rain") ? 0.14 : 0), 0.1, 0.82)
      : 0;

  const rainExposureScale = byExposure(exposure, 1, isCanopy ? 0.72 : 0.85, 0.62, 0);
  const patterExposureScale = byExposure(exposure, 1, isCanopy ? 0.82 : 0.68, 0.32, 0);
  const shelteredRoofGain =
    rainLike && (exposure === "sheltered" || isCanopy)
      ? clamp(0.22 + normalizedIntensity * 0.38 + (isStorm ? 0.1 : 0), 0.18, 0.72) * (isCanopy ? 0.78 : 1)
      : 0;
  const dropletRate =
    rainLike && !isSubterranean && !isUnderwater && !isSpace && rainVolume > 0
      ? (2 + normalizedIntensity * 9 + (isStorm ? 3 : 0)) * byExposure(exposure, 1, 0.75, 0.6, 0)
      : 0;
  const rainDensity = rainLike && !isUnderwater && !isSpace ? clamp(normalizedIntensity * 0.85 + (isStorm || has("monsoon") ? 0.25 : 0), 0, 1) : 0;

  // --- Wind, sleet, hail & autumn leaves --------------------------------------
  const windFactor = resolveWindStrengthFactor(state.wind);
  const windPanBias = resolveWindDirectionPan(state.windDirection, state.wind);
  const biomeWindBoost = biome === "alpine" ? 0.18 : biome === "nautical" ? 0.14 : biome === "desert" ? (diurnal.night > 0.5 ? 0.02 : 0.1) : 0;
  const conditionWindBoost =
    isStorm || has("monsoon") ? 0.28 : isSnow ? 0.12 : has("sandstorm") || has("whirlwind") ? 0.34 : 0;
  const windExposureScale = isUnderwater || isSpace ? 0 : byExposure(exposure, 1, 0.78, 0.38, 0.22);
  const windGain = clamp(
    (0.04 + windFactor * 0.46 + conditionWindBoost + biomeWindBoost + normalizedIntensity * 0.14) * windExposureScale,
    0,
    0.78,
  );
  const windCenterHz = Math.round(
    150 +
      windFactor * 220 +
      (has("sandstorm") || has("whirlwind") ? 90 : 0) +
      (biome === "alpine" ? 65 : 0) -
      (isSnow ? 30 : 0),
  );
  const gustiness = clamp(
    (0.12 + windFactor * 0.72 + (isStorm ? 0.2 : 0) + (has("sandstorm") || has("whirlwind") ? 0.18 : 0) + (biome === "alpine" ? 0.12 : 0)) *
      (mixPreset === "cinematic" ? 1.15 : 1),
    0.1,
    1,
  );
  const whistleDrive = clamp(
    (windFactor - 0.3) * 0.9 +
      (isStorm ? 0.12 : 0) +
      (has("sandstorm") || has("whirlwind") ? 0.14 : 0) +
      (biome === "alpine" ? 0.18 : biome === "nautical" ? 0.12 : 0),
    0,
    0.62,
  );
  const windWhistleGain = windGain * whistleDrive;
  const sandGritGain = !phenomenaAudioEnabled && biome !== "desert"
    ? 0
    : (has("sandstorm") || has("whirlwind")) && phenomenaAudioEnabled
      ? clamp(0.16 + normalizedIntensity * 0.36, 0, 0.5) * windExposureScale
      : (has("ashfall") || has("wildfire-haze")) && phenomenaAudioEnabled
        ? clamp(0.05 + normalizedIntensity * 0.12, 0, 0.2) * windExposureScale
        : biome === "desert" && !rainLike && !isSnow && windFactor >= 0.24
          ? clamp(0.06 + windFactor * 0.16, 0.05, 0.22) * windExposureScale
          : 0;

  // Snow sleet/ice-pellet micro-taps when snowfall is brisk or heavy.
  const sleetGain =
    isSnow && !isSubterranean && !isUnderwater && !isSpace && (windFactor >= 0.45 || normalizedIntensity >= 0.62)
      ? clamp(0.12 + normalizedIntensity * 0.22 + windFactor * 0.16, 0.1, 0.48) * byExposure(exposure, 1, 0.78, 0.52, 0)
      : 0;

  // Crisp icy hailstone impacts when the hail phenomenon is active.
  const hailGain =
    phenomenaAudioEnabled && has("hail") && !isSubterranean && !isUnderwater && !isSpace
      ? clamp(0.22 + normalizedIntensity * 0.38, 0.18, 0.65) * byExposure(exposure, 1, 0.85, 0.6, 0)
      : 0;

  // Dry autumn leaves skittering on wind gusts.
  const autumnLeafMatch =
    (phenomenaAudioEnabled && (has("autumn-leaves") || has("whirlwind"))) ||
    (state.season === "autumn" && !rainLike && !isSnow && windFactor >= 0.22);
  const autumnLeafGain =
    autumnLeafMatch && !isSubterranean && !isUnderwater && !isSpace && exposure !== "indoor" && !isVehicle
      ? clamp(0.1 + windFactor * 0.34 + (has("autumn-leaves") ? 0.16 : 0), 0.1, 0.48) *
        byExposure(exposure, 1, 0.7, 0, 0)
      : 0;

  // Subtle wood/shutter/branch/hull creaks.
  const indoorStormCreak =
    (exposure === "indoor" || isVehicle) && (isStorm || windFactor >= 0.52)
      ? clamp(0.14 + windFactor * 0.24 + (isStorm ? 0.1 : 0), 0.12, 0.44)
      : 0;
  const winterBranchCreak =
    (exposure === "outdoor" || exposure === "sheltered" || isCanopy) &&
    (isSnow || (state.season === "winter" && isFreezing)) &&
    windFactor >= 0.3
      ? clamp(0.1 + windFactor * 0.22, 0.08, 0.34) * (biome === "forest" || isCanopy ? 1.25 : 1)
      : 0;
  const nauticalHullCreak =
    biome === "nautical" && !isUnderwater ? clamp(0.16 + windFactor * 0.22 + (isStorm ? 0.12 : 0), 0.14, 0.46) : 0;
  const cozySettleCreak =
    (biome === "cozy-interior" || biome === "tavern") && exposure === "indoor" ? 0.09 : 0;
  const carriageCreak = vehicleKind === "carriage" ? 0.2 : 0;
  const creakGain = Math.max(indoorStormCreak, winterBranchCreak, nauticalHullCreak, cozySettleCreak, carriageCreak);

  // --- Biome beds with continuous Day/Dawn/Dusk/Night diurnal adaptation ------
  const diurnalNightScale = clamp(0.35 + diurnal.night * 0.65 + diurnal.twilight * 0.4, 0.35, 1.15);
  const diurnalDayScale = clamp(0.45 + diurnal.daylight * 0.55 + diurnal.twilight * 0.25, 0.4, 1.05);

  const surfGain =
    waterEnabled && (biome === "coastal" || biome === "nautical") && !isSubterranean && !isUnderwater && !isSpace
      ? clamp(0.18 + windFactor * 0.22 + (isStorm ? 0.16 : 0) + normalizedIntensity * 0.08, 0.16, 0.62) *
        byExposure(exposure, 1, 0.76, 0.34, 0)
      : 0;
  const foghornGain =
    waterEnabled && (biome === "coastal" || biome === "nautical") && (isFog || diurnal.night > 0.75) && !isSubterranean && !isUnderwater && !isSpace
      ? clamp((isFog ? 0.2 + normalizedIntensity * 0.16 : 0.14), 0.12, 0.38) * byExposure(exposure, 1, 0.85, 0.55, 0)
      : 0;
  const brookGain =
    waterEnabled && biome === "water" && !isSubterranean && !isUnderwater && !isSpace
      ? clamp(0.16 + normalizedIntensity * 0.12 + (rainLike ? 0.08 : 0), 0.14, 0.38) *
        byExposure(exposure, 1, 0.75, 0.26, 0)
      : 0;
  const urbanHumGain =
    (biome === "urban" || (biome === "entertainment" && diurnal.daylight > 0.55)) && !isSubterranean && !isUnderwater && !isSpace
      ? clamp(0.14 + (rainLike ? 0.08 : 0) + (diurnal.daylight * 0.07) - (diurnal.isLateNight ? 0.05 : 0), 0.08, 0.32) *
        byExposure(exposure, 1, 0.78, 0.36, 0)
      : 0;

  // Festival plaza: quiet setup at dawn, lively fair by day, swelling evening celebration at dusk/night!
  const festivalDiurnal =
    diurnal.phase === "dawn"
      ? 0.42
      : diurnal.isLateNight
        ? 0.55
        : diurnal.phase === "dusk" || diurnal.phase === "night"
          ? 1.08
          : 0.88;
  const festivalCrowdGain =
    biome === "festival" && !isSubterranean && !isUnderwater && !isSpace
      ? clamp((0.24 + normalizedIntensity * 0.16) * festivalDiurnal, 0.1, 0.46) *
        byExposure(exposure, 1, 0.82, 0.42, 0)
      : 0;

  // Entertainment / nightlife district: subtle daytime arcade hum -> iconic muffled club bass pulse at dusk/night!
  const nightlifeDiurnal =
    diurnal.phase === "dawn"
      ? 0.22
      : diurnal.daylight > 0.65
        ? 0.32
        : diurnal.phase === "dusk"
          ? 0.82
          : 1.08;
  const nightlifePulseGain =
    (biome === "entertainment" || (phenomenaAudioEnabled && has("neon-haze"))) && !isSubterranean && !isUnderwater && !isSpace
      ? clamp((0.26 + normalizedIntensity * 0.18) * nightlifeDiurnal, 0.08, 0.48) *
        byExposure(exposure, 1, 0.85, 0.52, 0)
      : 0;

  // Tavern / Cafe: relaxed sunlit cafe by day -> rich bustling evening tavern at dusk/night!
  const tavernDiurnal = diurnal.daylight > 0.6 ? 0.68 : diurnal.isLateNight ? 0.52 : 1.08;
  const tavernGain =
    biome === "tavern" && !isUnderwater && !isSpace
      ? clamp((0.22 + normalizedIntensity * 0.14) * tavernDiurnal, 0.12, 0.42) *
        (exposure === "indoor" ? 1 : exposure === "sheltered" ? 0.72 : 0.48)
      : 0;

  // Market / Bazaar: bustling open-air daytime square -> cozy night market -> quiet late night!
  const marketDiurnal =
    diurnal.isLateNight
      ? 0.18
      : diurnal.phase === "dawn"
        ? 0.46
        : diurnal.daylight > 0.5
          ? 1.05
          : 0.82;
  const marketGain =
    biome === "market" && !isSubterranean && !isUnderwater && !isSpace
      ? clamp((0.24 + normalizedIntensity * 0.15) * marketDiurnal, 0.08, 0.44) *
        byExposure(exposure, 1, 0.78, 0.36, 0)
      : 0;

  // Starship / Space station hull warp hum & life-support air
  const starshipHullGain =
    (biome === "starship" || isSpace) && !isUnderwater
      ? clamp(0.28 + normalizedIntensity * 0.16, 0.24, 0.48)
      : 0;

  // Swamp / Marsh wetland bed (louder & richer at dusk/night)
  const swampGain =
    biome === "swamp" && !isSubterranean && !isUnderwater && !isSpace
      ? clamp((0.22 + normalizedIntensity * 0.14) * diurnalNightScale, 0.12, 0.42) *
        byExposure(exposure, 1, 0.78, 0.32, 0)
      : 0;

  // Cathedral / Ruins echoing hall draft (more resonant & atmospheric at night)
  const cathedralDraftGain =
    biome === "cathedral" && !isUnderwater && !isSpace
      ? clamp((0.22 + normalizedIntensity * 0.14) * (0.75 + diurnal.night * 0.35), 0.14, 0.42)
      : 0;

  // Industrial / Cyberpunk transformer hum & vent bed
  const industrialHumGain =
    biome === "industrial" && !isUnderwater && !isSpace
      ? clamp((0.22 + normalizedIntensity * 0.16) * (0.85 + diurnal.daylight * 0.2), 0.14, 0.42) *
        byExposure(exposure, 1, 0.86, 0.56, 0.65)
      : 0;

  const clockLocationMatch = /\b(library|study|manor|parlor|parlour|mansion|clock|study room|hall)\b/i.test(
    `${state.location} ${state.summary}`,
  );
  const clockTickGain =
    biome === "cozy-interior" && exposure === "indoor" && !isStorm && clockLocationMatch ? 0.16 : 0;

  // Fog condensation drips off leaves/eaves, or post-rain leaf drips under canopy/rainbow.
  const condensationDripGain =
    (isFog || has("rainbow") || isCanopy || has("leaf-canopy")) && (exposure === "outdoor" || exposure === "sheltered" || isCanopy)
      ? clamp(
          (isFog ? 0.14 + normalizedIntensity * 0.16 : 0.08 + normalizedIntensity * 0.08),
          0.08,
          0.32,
        ) * (biome === "forest" || isCanopy ? 1.25 : 1)
      : 0;

  // --- Ambient air / room bed & deep rumbles ----------------------------------
  const airBedGain = airBedEnabled && !isUnderwater
    ? byExposure(exposure, 0.05, 0.045, 0.032, 0.05) +
      (isFog ? 0.02 : 0) +
      (isSnow ? 0.012 : 0) +
      (has("ashfall") || has("wildfire-haze") ? 0.03 : 0) +
      (has("heat-haze") ? 0.022 : 0)
    : 0;
  const airBedToneHz =
    exposure === "indoor" || isVehicle || isSpace
      ? 210
      : isSubterranean
        ? 130
        : has("ashfall") || has("wildfire-haze")
          ? 280
          : has("heat-haze")
            ? 1250
            : isFog
              ? 360
              : isSnow
                ? 440
                : rainLike
                  ? 700
                  : condition === "cloudy"
                    ? 850
                    : 1050;

  const cavernRumbleGain = isSubterranean ? 0.18 + (isStorm ? 0.06 : 0) : 0;
  const volcanicRumbleGain =
    phenomenaAudioEnabled && (has("ashfall") || has("wildfire-haze")) && !isUnderwater && !isSpace
      ? clamp(0.14 + normalizedIntensity * 0.22, 0.12, 0.38) * byExposure(exposure, 1, 0.85, 0.6, 0.9)
      : 0;

  // --- Phenomena & cozy hearth ------------------------------------------------
  const emberCrackleGain =
    hearthMode !== "off" && phenomenaAudioEnabled && (has("embers") || has("wildfire-haze")) && !isUnderwater && !isSpace
      ? clamp((0.18 + normalizedIntensity * 0.32) * (exposure === "indoor" ? 0.55 : 1), 0.12, 0.58)
      : 0;
  const cozyHearthLocation =
    (biome === "cozy-interior" || biome === "tavern") &&
    /\b(tavern|inn|cottage|hearth|fireplace|chalet|cabin|lodge|pub|mead)\b/i.test(`${state.location} ${state.summary}`);
  const winterHearthGain =
    hearthMode === "off" || isUnderwater || isSpace
      ? 0
      : hearthMode === "on"
        ? 0.28
        : exposure === "indoor" && !has("embers") && (state.season === "winter" || isFreezing || cozyHearthLocation || (biome === "tavern" && diurnal.night > 0.35))
          ? 0.22
          : 0;

  const shimmerPriority: ShimmerStyle[] = [
    "aurora",
    "eclipse",
    "blood-moon",
    "arcane-aether",
    "will-o-wisps",
    "cosmic-nebula",
    "spores",
    "fireflies",
    "blossoms",
    "sky-lanterns",
    "diamond-dust",
    "meteor-shower",
    "rainbow",
  ];
  const matchedShimmer =
    phenomenaAudioEnabled && !isUnderwater
      ? shimmerPriority.find((style) => style !== "none" && has(style as Parameters<typeof has>[0])) ??
        (isSpace ? "cosmic-nebula" : "none")
      : "none";
  const shimmerStyle: ShimmerStyle =
    isSubterranean &&
    matchedShimmer !== "arcane-aether" &&
    matchedShimmer !== "will-o-wisps" &&
    matchedShimmer !== "spores" &&
    matchedShimmer !== "fireflies"
      ? "none"
      : matchedShimmer;

  const eclipseDroneGain =
    shimmerStyle === "eclipse" || shimmerStyle === "blood-moon"
      ? clamp((0.14 + normalizedIntensity * 0.12) * byExposure(exposure, 1, 0.85, 0.5, 0), 0.08, 0.28)
      : 0;

  const shimmerDroneGain =
    shimmerStyle === "aurora" ||
    shimmerStyle === "fireflies" ||
    shimmerStyle === "arcane-aether" ||
    shimmerStyle === "will-o-wisps" ||
    shimmerStyle === "cosmic-nebula" ||
    shimmerStyle === "spores"
      ? clamp((0.07 + normalizedIntensity * 0.12) * (exposure === "indoor" ? 0.5 : 1), 0.04, 0.24) *
        (shimmerStyle === "fireflies" || shimmerStyle === "spores" ? 0.55 : 1)
      : shimmerStyle === "blossoms" || shimmerStyle === "rainbow" || shimmerStyle === "sky-lanterns"
        ? clamp((0.03 + normalizedIntensity * 0.05) * (exposure === "indoor" ? 0.45 : 1), 0.02, 0.1)
        : 0;
  const sparkleGain =
    shimmerStyle === "fireflies" || shimmerStyle === "will-o-wisps" || shimmerStyle === "arcane-aether"
      ? clamp(0.12 + normalizedIntensity * 0.1, 0, 0.24) * byExposure(exposure, 1, 0.8, 0.4, 0.5)
      : shimmerStyle === "aurora" || shimmerStyle === "diamond-dust" || shimmerStyle === "cosmic-nebula"
        ? clamp(0.06 + normalizedIntensity * 0.07, 0, 0.16) * byExposure(exposure, 1, 0.8, 0.4, 0.35)
        : shimmerStyle === "blossoms" || shimmerStyle === "sky-lanterns" || shimmerStyle === "spores"
          ? clamp(0.07 + normalizedIntensity * 0.07, 0, 0.16) * byExposure(exposure, 1, 0.8, 0.4, 0.4)
          : shimmerStyle === "meteor-shower"
            ? clamp(0.09 + normalizedIntensity * 0.08, 0.06, 0.18) * byExposure(exposure, 1, 0.8, 0.35, 0)
            : 0;
  const sparkleRate =
    shimmerStyle === "fireflies" || shimmerStyle === "diamond-dust"
      ? 0.9 + normalizedIntensity * 2.2
      : shimmerStyle === "aurora" || shimmerStyle === "cosmic-nebula"
        ? 0.22 + normalizedIntensity * 0.35
        : shimmerStyle === "blossoms" || shimmerStyle === "sky-lanterns" || shimmerStyle === "arcane-aether" || shimmerStyle === "will-o-wisps"
          ? 0.45 + normalizedIntensity * 0.9
          : shimmerStyle === "meteor-shower" || shimmerStyle === "spores"
            ? 0.22 + normalizedIntensity * 0.35
            : 0;
  const windChimeGain =
    (shimmerStyle === "blossoms" || shimmerStyle === "sky-lanterns" || biome === "festival") &&
    !isSubterranean &&
    !isUnderwater &&
    !isSpace
      ? clamp(0.09 + windFactor * 0.16 + normalizedIntensity * 0.08, 0.07, 0.3) *
        byExposure(exposure, 1, 0.85, 0.4, 0) *
        (biome === "festival" && shimmerStyle !== "blossoms" ? 0.65 : 1)
      : 0;

  // --- Wildlife (gated by `wildlifeEnabled`, diurnal-aware) -------------------
  const season = state.season;
  const isEclipse = has("eclipse");
  const wildlifeBlocked =
    !wildlifeEnabled ||
    isUnderwater ||
    isSpace ||
    has("sandstorm") ||
    has("ashfall") ||
    has("hail") ||
    has("wildfire-haze") ||
    windFactor > 0.8 ||
    rainLike ||
    isSnow;
  const isNight = diurnal.phase === "night" || diurnal.phase === "dusk" || isEclipse;
  const isDay = (diurnal.phase === "dawn" || diurnal.phase === "day") && !isEclipse;
  const calmSkyScale = condition === "clear" ? 1 : condition === "cloudy" ? 0.85 : isFog ? 0.55 : 0;
  const wildlifeExposure = isUnderwater || isSpace ? 0 : byExposure(exposure, 1, 0.68, 0.2, 0);
  const desertWildlifeScale = biome === "desert" ? 0.35 : biome === "industrial" || biome === "entertainment" ? 0.2 : 1;

  const cricketSeason = season === "summer" ? 0.2 : season === "autumn" ? 0.15 : season === "spring" ? 0.1 : 0;
  const cricketGain =
    !wildlifeBlocked && isNight
      ? (isEclipse ? Math.max(cricketSeason, 0.12) : cricketSeason) *
        calmSkyScale *
        wildlifeExposure *
        desertWildlifeScale *
        (has("fireflies") || biome === "swamp" ? 1.35 : 1)
      : 0;

  const birdSeason = season === "spring" ? 0.2 : season === "summer" ? 0.17 : season === "autumn" ? 0.09 : 0.04;
  const rainbowBirdBoost = has("rainbow") && !isEclipse ? 1.25 : 1;
  const birdGain =
    !wildlifeBlocked && isDay && !has("embers")
      ? birdSeason *
        calmSkyScale *
        wildlifeExposure *
        desertWildlifeScale *
        rainbowBirdBoost *
        (diurnal.phase === "dawn" ? 1.35 : 1) *
        (isCanopy ? 1.2 : 1)
      : 0;
  const dawnChorus = birdGain > 0 && diurnal.phase === "dawn";

  // Distant coastal gulls during daytime (non-stormy, non-eclipse).
  const gullGain =
    wildlifeEnabled &&
    (biome === "coastal" || biome === "nautical") &&
    isDay &&
    !isStorm &&
    !has("sandstorm") &&
    !has("ashfall") &&
    !has("hail") &&
    !isSubterranean &&
    !isUnderwater &&
    !isSpace
      ? 0.18 * wildlifeExposure * diurnalDayScale * (rainLike ? 0.5 : 1)
      : 0;

  // Nocturnal owl hoots in autumn, winter, forest/swamp/canopy nights, or under a blood moon.
  const owlHabitat =
    season === "autumn" ||
    season === "winter" ||
    biome === "forest" ||
    biome === "swamp" ||
    isCanopy ||
    has("blood-moon");
  const owlGain =
    !wildlifeBlocked && isNight && owlHabitat && !has("embers")
      ? 0.18 * (isFog ? 1.15 : calmSkyScale) * wildlifeExposure * (biome === "forest" || biome === "swamp" ? 1.2 : 1)
      : 0;

  // Warm spring/summer nocturnal frogs & peepers (boosted in swamp/water!).
  const frogBlocked =
    !wildlifeEnabled ||
    isUnderwater ||
    isSpace ||
    isStorm ||
    isSnow ||
    has("sandstorm") ||
    has("ashfall") ||
    has("embers") ||
    has("hail") ||
    windFactor > 0.7;
  const frogWarmSeason = season === "spring" || season === "summer" || biome === "swamp";
  const frogTrigger =
    biome === "water" || biome === "swamp" || condition === "rain" || isFog || (frogWarmSeason && diurnal.phase === "dusk");
  const frogGain =
    !frogBlocked && isNight && frogWarmSeason && frogTrigger
      ? 0.17 * wildlifeExposure * (biome === "swamp" ? 1.55 : biome === "water" ? 1.35 : condition === "rain" ? 1.15 : 0.9)
      : 0;

  // Hot-afternoon cicadas on clear/cloudy summer days (>= 78F), hot late-spring days (>= 80F), or heat-haze.
  const cicadaSeasonMatch = (season === "summer" && isHot) || (season === "spring" && isHotSpring) || has("heat-haze");
  const cicadaGain =
    !wildlifeBlocked &&
    cicadaSeasonMatch &&
    isDay &&
    diurnal.phase === "day" &&
    (condition === "clear" || condition === "cloudy") &&
    !has("embers")
      ? 0.16 * wildlifeExposure * (biome === "forest" || isCanopy ? 1.2 : 1) * (has("heat-haze") ? 1.25 : 1)
      : 0;

  const caveDripGain = isSubterranean ? 0.22 + (rainLike ? 0.14 : 0) : 0;

  // --- Thunder & distant storm rumble between flashes -------------------------
  const thunderPresetScale = mixPreset === "asmr" ? 0.45 : mixPreset === "cinematic" ? 1.25 : mixPreset === "study" ? 0.55 : 1;
  const thunderGainScale =
    isStorm && !isUnderwater && !isSpace
      ? clamp((0.45 + normalizedIntensity * 0.48) * byExposure(exposure, 1, 0.88, 0.58, 0.18) * thunderPresetScale, 0, 1)
      : 0;
  const thunderProximity = isStorm && !isUnderwater && !isSpace ? clamp(0.2 + normalizedIntensity * 0.6, 0, 1) : 0;
  const stormRumbleGain =
    isStorm && !isUnderwater && !isSpace
      ? clamp(
          (0.24 + normalizedIntensity * 0.28) *
            byExposure(exposure, 1, 0.85, 0.55, 0.2) *
            (mixPreset === "cinematic" ? 1.25 : mixPreset === "asmr" ? 0.65 : 1),
          0,
          0.65,
        )
      : condition === "rain" && normalizedIntensity >= 0.72 && !isUnderwater && !isSpace
        ? clamp(0.14 * byExposure(exposure, 1, 0.8, 0.45, 0.15), 0, 0.22)
        : 0;

  // --- Acoustic Mix Preset shaping --------------------------------------------
  const studyWildlifeScale = mixPreset === "study" ? 0.2 : 1;
  const asmrSharpScale = mixPreset === "asmr" ? 0 : 1;
  const asmrHearthScale = mixPreset === "asmr" ? 1.25 : 1;
  const reverbWet = clamp(
    EXPOSURE_REVERB_WET[exposure] *
      (acousticSpace === "hall-cathedral" ? 1.65 : acousticSpace === "alley-plaza" ? 1.25 : 1) *
      (mixPreset === "cinematic" ? 1.2 : 1),
    0,
    0.78,
  );

  return {
    active: true,
    exposure,
    biome,
    mixPreset,
    vehicleKind,
    reverbKind,
    acousticSpace,
    daylightFactor: round3(diurnal.daylight),
    microEventsEnabled,
    worldChimesEnabled,
    wildlifeEnabled,
    warmthEnabled,
    masterGain: round3(volume),
    lowpassHz,
    reverbWet: round3(reverbWet),
    rainWashGain: round3(rainWashBase * rainExposureScale * rainVolume),
    rainPatterGain: round3(rainPatterBase * patterExposureScale * rainVolume),
    shelteredRoofGain: round3(shelteredRoofGain * rainVolume),
    dropletRate: round3(dropletRate),
    rainDensity: round3(rainDensity),
    windGain: round3(windGain * windVolume),
    windCenterHz,
    windPanBias: round3(windPanBias),
    gustiness: round3(gustiness),
    windWhistleGain: round3(windWhistleGain * windVolume),
    sandGritGain: round3(sandGritGain * windVolume),
    airBedGain: round3(airBedGain * ambienceVolume),
    airBedToneHz,
    emberCrackleGain: round3(Math.min(0.7, emberCrackleGain * ambienceVolume * asmrHearthScale)),
    winterHearthGain: round3(Math.min(0.42, winterHearthGain * ambienceVolume * asmrHearthScale)),
    shimmerDroneGain: round3(shimmerDroneGain * ambienceVolume),
    shimmerStyle,
    sparkleGain: round3(sparkleGain * ambienceVolume * studyWildlifeScale),
    sparkleRate: round3(sparkleRate),
    windChimeGain: round3(windChimeGain * ambienceVolume * studyWildlifeScale),
    surfGain: round3(surfGain * ambienceVolume),
    gullGain: round3(gullGain * ambienceVolume * studyWildlifeScale),
    foghornGain: round3(foghornGain * ambienceVolume * studyWildlifeScale),
    brookGain: round3(brookGain * ambienceVolume),
    sleetGain: round3(sleetGain * rainVolume * asmrSharpScale),
    hailGain: round3(hailGain * rainVolume * asmrSharpScale),
    autumnLeafGain: round3(autumnLeafGain * windVolume),
    condensationDripGain: round3(condensationDripGain * rainVolume),
    creakGain: round3(creakGain * ambienceVolume * asmrSharpScale * studyWildlifeScale),
    cavernRumbleGain: round3(cavernRumbleGain * ambienceVolume),
    volcanicRumbleGain: round3(volcanicRumbleGain * ambienceVolume),
    underwaterGain: round3(underwaterGain * ambienceVolume),
    bubbleGain: round3(bubbleGain * ambienceVolume),
    vehicleCabinGain: round3(vehicleCabinGain * ambienceVolume),
    urbanHumGain: round3(urbanHumGain * ambienceVolume),
    festivalCrowdGain: round3(festivalCrowdGain * ambienceVolume * studyWildlifeScale),
    nightlifePulseGain: round3(nightlifePulseGain * ambienceVolume),
    tavernGain: round3(tavernGain * ambienceVolume * studyWildlifeScale),
    marketGain: round3(marketGain * ambienceVolume * studyWildlifeScale),
    starshipHullGain: round3(starshipHullGain * ambienceVolume),
    swampGain: round3(swampGain * ambienceVolume),
    cathedralDraftGain: round3(cathedralDraftGain * ambienceVolume),
    industrialHumGain: round3(industrialHumGain * ambienceVolume),
    clockTickGain: round3(clockTickGain * ambienceVolume * studyWildlifeScale * asmrSharpScale),
    eclipseDroneGain: round3(eclipseDroneGain * ambienceVolume),
    stormRumbleGain: round3(stormRumbleGain * thunderVolume),
    cricketGain: round3(cricketGain * ambienceVolume * studyWildlifeScale),
    birdGain: round3(birdGain * ambienceVolume * studyWildlifeScale),
    dawnChorus,
    owlGain: round3(owlGain * ambienceVolume * studyWildlifeScale),
    frogGain: round3(frogGain * ambienceVolume * studyWildlifeScale),
    cicadaGain: round3(cicadaGain * ambienceVolume * studyWildlifeScale),
    caveDripGain: round3(caveDripGain * ambienceVolume),
    thunderGainScale: round3(thunderGainScale * thunderVolume),
    thunderProximity: round3(thunderProximity),
  };
}

// ============================================================================
// Live WebAudio synthesizer
// ============================================================================

type AudioContextConstructor = new () => AudioContext;

function resolveAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as typeof window & { webkitAudioContext?: AudioContextConstructor };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

type NoiseMode = "white" | "pink" | "brown";

/**
 * Fills one channel with noise. Every channel gets an independent random stream so
 * stereo beds are fully decorrelated (wide) instead of a mono point source.
 */
function fillNoise(data: Float32Array, mode: NoiseMode): void {
  const length = data.length;
  if (mode === "white") {
    for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
    return;
  }

  if (mode === "brown") {
    let last = 0;
    for (let index = 0; index < length; index += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[index] = last * 3.2;
    }
    return;
  }

  // Paul Kellet's pink noise filter approximation
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let index = 0; index < length; index += 1) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    data[index] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
  }
}

/**
 * Builds a seamlessly looping multi-channel noise buffer. Extra samples are rendered
 * past the loop point and cross-faded into the head so the loop seam has no click.
 * Different layers use different (non-multiple) lengths so their loops never line up.
 */
function createNoiseBuffer(ctx: AudioContext, seconds: number, mode: NoiseMode, channels = 2): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const fade = Math.min(Math.floor(ctx.sampleRate * 0.25), Math.floor(length / 4));
  const buffer = ctx.createBuffer(channels, length, ctx.sampleRate);
  const scratch = new Float32Array(length + fade);

  for (let channel = 0; channel < channels; channel += 1) {
    fillNoise(scratch, mode);
    const data = buffer.getChannelData(channel);
    data.set(scratch.subarray(0, length));
    for (let index = 0; index < fade; index += 1) {
      const mix = index / fade;
      // Equal-power crossfade from the over-rendered tail into the head.
      data[index] = scratch[index]! * Math.sin(mix * Math.PI * 0.5) + scratch[length + index]! * Math.cos(mix * Math.PI * 0.5);
    }
  }
  return buffer;
}

/** Procedural stereo impulse response tailored to distinct spatial acoustics. */
function createImpulseResponse(
  ctx: AudioContext,
  seconds: number,
  space: SoundscapeAcousticSpace = "open-air",
): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  const decayExp =
    space === "hall-cathedral"
      ? 1.9
      : space === "cavern"
        ? 2.1
        : space === "metal-hull"
          ? 2.4
          : space === "cozy-room"
            ? 3.2
            : 2.6;
  const airDamp = space === "cavern" ? 0.55 : space === "metal-hull" ? 0.96 : 0.92;
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    let smoothed = 0;
    let energy = 0;
    for (let index = 0; index < length; index += 1) {
      const t = index / length;
      const alpha = Math.max(0.05, airDamp - 0.82 * t);
      smoothed += alpha * (Math.random() * 2 - 1 - smoothed);
      const value = smoothed * Math.pow(1 - t, decayExp);
      data[index] = value;
      energy += value * value;
    }
    const reflCount = space === "alley-plaza" ? 14 : space === "metal-hull" ? 16 : 9;
    const baseRms = Math.sqrt(energy / length);
    for (let reflection = 0; reflection < reflCount; reflection += 1) {
      const delaySec =
        space === "alley-plaza"
          ? 0.045 + reflection * 0.028 + Math.random() * 0.02
          : space === "metal-hull"
            ? 0.004 + reflection * 0.009
            : 0.008 + Math.random() * 0.075;
      const at = Math.floor(ctx.sampleRate * delaySec);
      if (at < length) {
        data[at] = (data[at] ?? 0) + (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.35) * baseRms * 20;
      }
    }
    let total = 0;
    for (let index = 0; index < length; index += 1) total += data[index]! * data[index]!;
    const scale = total > 0 ? 1 / Math.sqrt(total) : 1;
    for (let index = 0; index < length; index += 1) data[index] = data[index]! * scale;
  }
  return buffer;
}

/**
 * Pre-renders a seamlessly looping "rain hitting the ground" texture out of thousands
 * of tiny individual drop impacts. Each impact is a few milliseconds of decaying noise
 * through its own band-pass resonance (small drops bright and short, big drops duller
 * and longer), with a heavily skewed loudness distribution: a bed of countless faint
 * hits with a few nearer, louder ones poking out. Grains wrap around the buffer end,
 * so the loop has no seam.
 */
function createRainTextureBuffer(ctx: AudioContext, seconds: number, dropsPerSecond: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * seconds));
  const buffer = ctx.createBuffer(2, length, sampleRate);
  const count = Math.floor(seconds * dropsPerSecond);

  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let drop = 0; drop < count; drop += 1) {
      const start = Math.floor(Math.random() * length);
      const size = Math.random(); // 0 = tiny droplet, 1 = fat drop
      const centerHz = 5200 * Math.pow(600 / 5200, size * 0.85 + Math.random() * 0.15);
      const tau = sampleRate * (0.0012 + size * 0.006 + Math.random() * 0.002);
      const amp = Math.pow(Math.random(), 3.2) * (0.4 + size * 0.6);
      const q = 0.7 + Math.random() * 1.3;

      // RBJ band-pass (constant 0 dB peak gain).
      const w0 = (2 * Math.PI * centerHz) / sampleRate;
      const alpha = Math.sin(w0) / (2 * q);
      const a0 = 1 + alpha;
      const b0 = alpha / a0;
      const b2 = -alpha / a0;
      const a1 = (-2 * Math.cos(w0)) / a0;
      const a2 = (1 - alpha) / a0;
      let x1 = 0;
      let x2 = 0;
      let y1 = 0;
      let y2 = 0;
      let env = 1;
      const decay = Math.exp(-1 / tau);
      const grainLength = Math.min(length, Math.floor(tau * 6));
      for (let index = 0; index < grainLength; index += 1) {
        const x = (Math.random() * 2 - 1) * env;
        const y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2;
        x2 = x1;
        x1 = x;
        y2 = y1;
        y1 = y;
        env *= decay;
        const at = (start + index) % length;
        data[at] = data[at]! + y * amp;
      }
    }

    // Normalize to a consistent RMS so light and heavy textures crossfade evenly.
    let energy = 0;
    for (let index = 0; index < length; index += 1) energy += data[index]! * data[index]!;
    const rms = Math.sqrt(energy / length);
    const scale = rms > 0 ? 0.16 / rms : 1;
    for (let index = 0; index < length; index += 1) data[index] = clamp(data[index]! * scale, -1, 1);
  }
  return buffer;
}

/**
 * Pre-renders a seamlessly looping hearth/ember bed: soft resin sizzles, warm woody
 * micro-pops, and fluttering flame-draft swells so embers sound like a living fire
 * instead of a Geiger-counter click train.
 */
function createFireBedBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * seconds));
  const buffer = ctx.createBuffer(2, length, sampleRate);

  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);

    // 1. Soft resin/charcoal sizzles: gentle 25-180ms band-passed hisses.
    const sizzles = Math.floor(seconds * 14);
    for (let sizzle = 0; sizzle < sizzles; sizzle += 1) {
      const start = Math.floor(Math.random() * length);
      const dur = Math.floor(sampleRate * rand(0.025, 0.18));
      const attack = Math.max(1, Math.floor(dur * 0.22));
      const centerHz = rand(650, 2200);
      const q = rand(0.6, 1.3);
      const amp = Math.pow(Math.random(), 2) * 0.18;

      const w0 = (2 * Math.PI * centerHz) / sampleRate;
      const alpha = Math.sin(w0) / (2 * q);
      const a0 = 1 + alpha;
      const b0 = alpha / a0;
      const b2 = -alpha / a0;
      const a1 = (-2 * Math.cos(w0)) / a0;
      const a2 = (1 - alpha) / a0;
      let x1 = 0;
      let x2 = 0;
      let y1 = 0;
      let y2 = 0;
      for (let index = 0; index < dur; index += 1) {
        const env = index < attack ? index / attack : Math.exp(-(index - attack) / (dur * 0.35));
        const x = (Math.random() * 2 - 1) * env;
        const y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2;
        x2 = x1;
        x1 = x;
        y2 = y1;
        y1 = y;
        const at = (start + index) % length;
        data[at] = data[at]! + y * amp;
      }
    }

    // 2. Warm woody micro-crackles: damped low-mid thuds + soft wood resonance (no harsh high ticks).
    const crackles = Math.floor(seconds * 28);
    for (let crack = 0; crack < crackles; crack += 1) {
      const start = Math.floor(Math.random() * length);
      const centerHz = rand(280, 1450);
      const tau = sampleRate * rand(0.0025, 0.012);
      const amp = Math.pow(Math.random(), 3) * 0.38;
      const q = rand(0.9, 2.1);

      const w0 = (2 * Math.PI * centerHz) / sampleRate;
      const alpha = Math.sin(w0) / (2 * q);
      const a0 = 1 + alpha;
      const b0 = alpha / a0;
      const b2 = -alpha / a0;
      const a1 = (-2 * Math.cos(w0)) / a0;
      const a2 = (1 - alpha) / a0;
      let x1 = 0;
      let x2 = 0;
      let y1 = 0;
      let y2 = 0;
      let env = 1;
      const decay = Math.exp(-1 / tau);
      const grainLength = Math.min(length, Math.floor(tau * 6));
      for (let index = 0; index < grainLength; index += 1) {
        const x = (Math.random() * 2 - 1) * env;
        const y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2;
        x2 = x1;
        x1 = x;
        y2 = y1;
        y1 = y;
        env *= decay;
        const at = (start + index) % length;
        data[at] = data[at]! + y * amp;
      }
    }

    let energy = 0;
    for (let index = 0; index < length; index += 1) energy += data[index]! * data[index]!;
    const rms = Math.sqrt(energy / length);
    const scale = rms > 0 ? 0.14 / rms : 1;
    for (let index = 0; index < length; index += 1) data[index] = clamp(data[index]! * scale, -1, 1);
  }
  return buffer;
}

/**
 * Renders one complete thunder strike offline.
 *
 * Models the lightning channel as many segments at different distances from the
 * listener: each segment's shock wave arrives at a different time, so the result is
 * a cluster of overlapping low bursts (the "rolling") grouped around a few return
 * strokes, over a fluctuating rumble bed. Close strikes add a dense train of tiny
 * bright impulses (the tearing "crack") and start bright, closing down quickly as air
 * absorbs the highs; distant strikes have no crack, a softer onset, a later peak, and
 * stay dark throughout. Rendered at a reduced sample rate since thunder is mostly
 * low-frequency energy, which keeps the main-thread cost to a few milliseconds.
 */
function renderThunderBuffer(ctx: AudioContext, distance: number): AudioBuffer {
  const sampleRate = 22050;
  const close = 1 - distance;
  const duration = 4.5 + Math.random() * 3 + distance * 2.5;
  const length = Math.floor(sampleRate * duration);
  const buffer = ctx.createBuffer(2, length, sampleRate);

  // ---- Shared event plan (both ears hear the same strike) ----
  const strokeTimes: number[] = [];
  const strokes = 2 + Math.floor(Math.random() * 4);
  let strokeAt = 0;
  for (let index = 0; index < strokes; index += 1) {
    strokeTimes.push(strokeAt);
    strokeAt += 0.05 + Math.random() * 0.3;
  }
  interface ThunderEvent {
    t: number;
    amp: number;
    seconds: number;
    tone: number;
  }
  const events: ThunderEvent[] = [];
  const segments = 60 + Math.floor(Math.random() * 90);
  for (let index = 0; index < segments; index += 1) {
    const r1 = Math.random();
    const r2 = Math.random();
    // Close: energy front-loaded. Far: arrivals spread out with a later, softer peak.
    const spread = close * Math.pow(r1, 1.8) + (1 - close) * ((r1 + r2) / 2);
    const t = pick(strokeTimes) + 0.02 + spread * duration * 0.7;
    const amp = (0.2 + 0.8 * Math.pow(Math.random(), 2)) * Math.exp(-t / (duration * 0.45));
    events.push({ t, amp, seconds: 0.04 + Math.random() * (0.2 + distance * 0.35), tone: Math.random() });
  }
  // A few dominant booms on the main return strokes.
  for (const t of strokeTimes) {
    events.push({ t: t + distance * 0.25 * Math.random(), amp: 0.9 + Math.random() * 0.5, seconds: 0.25 + Math.random() * 0.4, tone: 0.3 });
  }

  const cutoffStart = 260 + close * close * 2600;
  const cutoffEnd = 85 + close * 80;
  const crackWeight = clamp((close - 0.5) / 0.5, 0, 1);
  const crackSeconds = 0.15 + Math.random() * 0.35;
  const crackImpulses = Math.floor(120 + close * 520);
  const fadeOut = Math.floor(sampleRate * 0.4);
  let peak = 0;

  for (let channel = 0; channel < 2; channel += 1) {
    const rumble = new Float32Array(length);

    // Overlapping low bursts, slightly decorrelated per ear for width.
    for (const event of events) {
      const start = Math.floor((event.t + Math.random() * 0.012) * sampleRate);
      const samples = Math.floor(event.seconds * sampleRate);
      const attack = Math.max(1, Math.floor(sampleRate * (0.004 + distance * 0.04)));
      const tau = samples / 3;
      const c = 0.015 + event.tone * 0.07;
      const compensation = 1 / Math.sqrt(c / 2);
      let brown = 0;
      for (let index = 0; index < samples * 2 && start + index < length; index += 1) {
        brown += c * (Math.random() * 2 - 1 - brown);
        const env = index < attack ? index / attack : Math.exp(-(index - attack) / tau);
        rumble[start + index] = rumble[start + index]! + brown * compensation * env * event.amp * 0.3;
      }
    }

    // Fluctuating rumble bed that fills the gaps between arrivals.
    let bedNoise = 0;
    let bedLevel = 0;
    let bedTarget = 0.5;
    const retarget = Math.floor(sampleRate * 0.12);
    for (let index = 0; index < length; index += 1) {
      if (index % retarget === 0) bedTarget = Math.random();
      bedLevel += 0.0004 * (bedTarget - bedLevel);
      bedNoise += 0.02 * (Math.random() * 2 - 1 - bedNoise);
      const t = index / sampleRate;
      const bedEnv = Math.min(1, t / (0.15 + distance * 0.6)) * Math.exp(-t / (duration * 0.4));
      rumble[index] = rumble[index]! + bedNoise * 10 * bedLevel * bedEnv * 0.25;
    }

    // Time-varying 2-pole low-pass: bright onset closing down as the highs are absorbed.
    let lp1 = 0;
    let lp2 = 0;
    let coefficient = 0;
    for (let index = 0; index < length; index += 1) {
      if (index % 32 === 0) {
        const t = index / sampleRate;
        const cutoff = cutoffEnd + (cutoffStart - cutoffEnd) * Math.exp(-t / 0.5);
        coefficient = 1 - Math.exp((-2 * Math.PI * cutoff) / sampleRate);
      }
      lp1 += coefficient * (rumble[index]! - lp1);
      lp2 += coefficient * (lp1 - lp2);
      rumble[index] = lp2;
    }

    // Crack: a dense, decaying train of tiny N-wave shocks (the tearing sound). N-waves
    // rather than noise bursts, so it rips and snaps instead of hissing like static.
    if (crackWeight > 0) {
      const crack = new Float32Array(length);
      for (let impulse = 0; impulse < crackImpulses; impulse += 1) {
        const position = Math.pow(Math.random(), 1.6);
        const start = Math.floor(position * crackSeconds * sampleRate);
        const samples = Math.max(2, Math.floor(sampleRate * (0.0006 + Math.random() * 0.0035)));
        const amp = (0.25 + 0.75 * Math.random()) * Math.pow(1 - position, 1.4) * (Math.random() < 0.5 ? -1 : 1);
        for (let index = 0; index < samples && start + index < length; index += 1) {
          crack[start + index] = crack[start + index]! + amp * (1 - (2 * index) / samples);
        }
      }
      // Soften the very top end slightly.
      let soft = 0;
      for (let index = 0; index < length; index += 1) {
        soft += 0.6 * (crack[index]! - soft);
        rumble[index] = rumble[index]! + soft * crackWeight * 0.35;
      }
    }

    // DC-blocking high-pass (~25 Hz) and a short fade so the tail ends cleanly.
    const hpCoefficient = Math.exp((-2 * Math.PI * 25) / sampleRate);
    let hpOut = 0;
    let hpIn = 0;
    const data = buffer.getChannelData(channel);
    for (let index = 0; index < length; index += 1) {
      const x = rumble[index]!;
      hpOut = hpCoefficient * (hpOut + x - hpIn);
      hpIn = x;
      const fade = index > length - fadeOut ? (length - index) / fadeOut : 1;
      const value = hpOut * fade;
      data[index] = value;
      const magnitude = Math.abs(value);
      if (magnitude > peak) peak = magnitude;
    }
  }

  const scale = peak > 0 ? 0.95 / peak : 1;
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let index = 0; index < length; index += 1) data[index] = data[index]! * scale;
  }
  return buffer;
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
}

/** Exponentially distributed wait for a Poisson process of the given rate. */
function poissonGap(rate: number): number {
  return -Math.log(1 - Math.random()) / Math.max(rate, 0.0001);
}

// A major 7/9 colours: airy and unresolved, good for aurora shimmer.
const PAD_FREQUENCIES = [110, 220, 277.18, 329.63, 493.88] as const;
const AURORA_SPARKLE_NOTES = [440, 554.37, 659.25, 830.61, 987.77, 1108.73] as const;
const FIREFLY_SPARKLE_NOTES = [1318.51, 1479.98, 1661.22, 1975.53, 2217.46, 2637.02, 2959.96] as const;
const BLOSSOM_SPARKLE_NOTES = [587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51] as const;

const SCHEDULER_INTERVAL_MS = 180;
const LOOKAHEAD_SECONDS = 0.42;
const BRANCH_IDLE_STOP_MS = 2600;

type BranchKey =
  | "rainWash"
  | "rainPatter"
  | "rainWindow"
  | "shelteredRoof"
  | "wind"
  | "whistle"
  | "grit"
  | "surf"
  | "brook"
  | "gulls"
  | "cicada"
  | "deepRumble"
  | "air"
  | "ember"
  | "pad"
  | "underwater"
  | "vehicle"
  | "urban"
  | "festivalCrowd"
  | "nightlifePulse"
  | "tavern"
  | "market"
  | "starshipHull"
  | "swamp"
  | "cathedralDraft"
  | "industrialHum"
  | "nightMeadow"
  | "thunderDistant"
  | "eclipseDrone"
  | "customTrack"
  | "customTrack1"
  | "customTrack2";
type ThunderDistanceBucket = "close" | "mid" | "far";

interface LoopBranch {
  active: boolean;
  stopTimer: number | null;
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
}

interface PanNode {
  node: AudioNode;
  pan: AudioParam | null;
}

interface PadVoice {
  osc: OscillatorNode;
  gain: GainNode;
}

interface CricketVoice {
  pitch: number;
  pan: number;
  period: number;
  pulses: number;
  level: number;
  next: number;
  restUntil: number;
}

interface SoundscapeGraph {
  ctx: AudioContext;
  master: GainNode;
  duckGain: GainNode;
  masterWarmth: BiquadFilterNode;
  occlusion: BiquadFilterNode;
  wetOcclusion: BiquadFilterNode;
  reverbSend: GainNode;
  spaceConvolvers: Partial<Record<SoundscapeAcousticSpace, ConvolverNode>>;
  activeAcousticSpace: SoundscapeAcousticSpace | null;
  reverbStopTimer: number | null;
  reverbReturn: GainNode;
  /** Outside-world sounds: passes through wall occlusion. */
  bus: GainNode;
  /** Same as `bus`, plus a heavier reverb send (thunder, birds, chimes). */
  wetBus: GainNode;
  /** Sounds in the listener's own space (bypass occlusion). */
  nearBus: GainNode;
  white: AudioBuffer;
  brown: AudioBuffer;
  pink: AudioBuffer;
  rainLight: AudioBuffer | null;
  rainDense: AudioBuffer | null;
  fireBed: AudioBuffer | null;
  thunderPool: Partial<Record<ThunderDistanceBucket, AudioBuffer>>;

  rainGain: GainNode;
  rainSwell: GainNode;
  rainSampleLightGain: GainNode;
  rainSampleHeavyGain: GainNode;
  rainWashFilter: BiquadFilterNode;
  rainLowFilter: BiquadFilterNode;
  rainHighFilter: BiquadFilterNode;
  rainWindowGain: GainNode;
  rainWindowFilter: BiquadFilterNode;
  patterGain: GainNode;
  patterLightGain: GainNode;
  patterDenseGain: GainNode;
  patterFilter: BiquadFilterNode;
  shelteredRoofGain: GainNode;
  shelteredRoofBodyFilter: BiquadFilterNode;
  shelteredRoofRunoffFilter: BiquadFilterNode;
  dropsGain: GainNode;
  glassDropsGain: GainNode;

  windGain: GainNode;
  windGust: GainNode;
  windFilter: BiquadFilterNode;
  windPan: AudioParam | null;
  whistleGain: GainNode;
  whistleGust: GainNode;
  whistleFilter: BiquadFilterNode;
  gritGain: GainNode;
  gritFilter: BiquadFilterNode;
  gritGust: GainNode;
  gritPan: AudioParam | null;

  surfGain: GainNode;
  surfSwell: GainNode;
  surfFoamSwell: GainNode;
  surfBodyFilter: BiquadFilterNode;
  surfFoamFilter: BiquadFilterNode;
  surfSampleWarmth: BiquadFilterNode;

  brookGain: GainNode;
  brookSwell: GainNode;
  brookFilter: BiquadFilterNode;
  brookSparkleFilter: BiquadFilterNode;
  brookSampleWarmth: BiquadFilterNode;

  emberSampleWarmth: BiquadFilterNode;

  cicadaGain: GainNode;
  cicadaSwell: GainNode;
  cicadaFilter: BiquadFilterNode;

  deepRumbleGain: GainNode;
  deepRumbleDrift: GainNode;
  deepRumbleFilter: BiquadFilterNode;

  airGain: GainNode;
  airDrift: GainNode;
  airFilter: BiquadFilterNode;

  emberGain: GainNode;
  fireFlicker: GainNode;
  emberLowFilter: BiquadFilterNode;
  emberMidFilter: BiquadFilterNode;
  emberBedFilter: BiquadFilterNode;

  padGain: GainNode;
  padFilter: BiquadFilterNode;
  padVoices: PadVoice[];
  sparkleGain: GainNode;
  windChimeGain: GainNode;

  sleetGain: GainNode;
  hailGain: GainNode;
  autumnLeafGain: GainNode;
  condensationGain: GainNode;
  creakGain: GainNode;
  foghornGain: GainNode;
  stormRumbleGain: GainNode;
  thunderDistantGain: GainNode;

  underwaterGain: GainNode;
  underwaterSwell: GainNode;
  underwaterFilter: BiquadFilterNode;
  bubbleGain: GainNode;

  vehicleGain: GainNode;
  vehicleFilter: BiquadFilterNode;

  urbanGain: GainNode;
  urbanFilter: BiquadFilterNode;

  festivalCrowdGain: GainNode;
  festivalCrowdFilter: BiquadFilterNode;
  nightlifePulseGain: GainNode;
  nightlifePulseFilter: BiquadFilterNode;
  tavernGain: GainNode;
  tavernFilter: BiquadFilterNode;
  marketGain: GainNode;
  marketFilter: BiquadFilterNode;
  starshipHullGain: GainNode;
  starshipHullFilter: BiquadFilterNode;
  swampGain: GainNode;
  swampFilter: BiquadFilterNode;
  cathedralDraftGain: GainNode;
  cathedralDraftFilter: BiquadFilterNode;
  industrialHumGain: GainNode;
  industrialHumFilter: BiquadFilterNode;

  clockTickGain: GainNode;

  eclipseDroneGain: GainNode;
  eclipseDroneFilter: BiquadFilterNode;

  nightMeadowGain: GainNode;

  customTrackGains: [GainNode, GainNode, GainNode];
  customTrackRoomGains: [GainNode, GainNode, GainNode];
  customTrackExtGains: [GainNode, GainNode, GainNode];

  cricketGain: GainNode;
  birdGain: GainNode;
  gullGain: GainNode;
  owlGain: GainNode;
  frogGain: GainNode;
  caveGain: GainNode;

  branches: Record<BranchKey, LoopBranch>;
}

type GeneratorKey =
  | "gust"
  | "rainSwell"
  | "surfSwell"
  | "brookSwell"
  | "cicadaSwell"
  | "rumbleSwell"
  | "underwaterSwell"
  | "air"
  | "flicker"
  | "pad"
  | "drops"
  | "pops"
  | "sparkle"
  | "bird"
  | "cave"
  | "gull"
  | "foghorn"
  | "owl"
  | "frog"
  | "sleet"
  | "hail"
  | "bubbles"
  | "clockTick"
  | "condensation"
  | "creak"
  | "stormRumble"
  | "microEvent";

const GENERATOR_KEYS: GeneratorKey[] = [
  "gust",
  "rainSwell",
  "surfSwell",
  "brookSwell",
  "cicadaSwell",
  "rumbleSwell",
  "underwaterSwell",
  "air",
  "flicker",
  "pad",
  "drops",
  "pops",
  "sparkle",
  "bird",
  "cave",
  "gull",
  "foghorn",
  "owl",
  "frog",
  "sleet",
  "hail",
  "bubbles",
  "clockTick",
  "condensation",
  "creak",
  "stormRumble",
  "microEvent",
];

/**
 * Procedural, asset-free weather soundscape.
 *
 * Continuous beds (rain wash, wind, air tone, fire roar, harmonic pad) run as
 * seamlessly looping stereo noise / oscillators, but are constantly re-shaped by a
 * lookahead scheduler: wind surges and lulls in gusts that sweep its filter and
 * stereo position, rain swells and thins, the fire flickers, the pad drifts. On top
 * of that, discrete events are synthesized one at a time - individual raindrops,
 * window taps, ember pops, firefly chimes, crickets, birdsong, cave drips - so the
 * scene never repeats. Thunder is distance-modelled (delay, crack, rolling rumble)
 * and everything sits in a procedural convolution reverb sized by the exposure.
 */
export class WeatherSoundscape {
  private graph: SoundscapeGraph | null = null;
  private schedulerTimer: number | null = null;
  private suspendTimer: number | null = null;
  private lastProfile: SoundscapeProfile | null = null;
  private lastExposure: WeatherExposure | null = null;
  private ducked = false;
  private duckEnabled = true;
  private customTrackConfigs: (CustomAmbientTrackConfig | null)[] = [null, null, null];
  private customTrackBuffers: (AudioBuffer | null)[] = [null, null, null];
  private pendingCustomTrackBase64s: (string | null)[] = [null, null, null];
  private clockTickParity = 0;
  private appliedWindCenter = 0;
  private requestSampleCb?: (key: SoundscapeSampleKey) => void;
  private sampleState = new Map<SoundscapeSampleKey, "loading" | "ready" | "missing">();
  private sampleBuffers = new Map<SoundscapeSampleKey, AudioBuffer>();
  private pendingBase64 = new Map<SoundscapeSampleKey, string>();
  private next: Record<GeneratorKey, number> = {
    gust: 0,
    rainSwell: 0,
    surfSwell: 0,
    brookSwell: 0,
    cicadaSwell: 0,
    rumbleSwell: 0,
    underwaterSwell: 0,
    air: 0,
    flicker: 0,
    pad: 0,
    drops: 0,
    pops: 0,
    sparkle: 0,
    bird: 0,
    cave: 0,
    gull: 0,
    foghorn: 0,
    owl: 0,
    frog: 0,
    sleet: 0,
    hail: 0,
    bubbles: 0,
    clockTick: 0,
    condensation: 0,
    creak: 0,
    stormRumble: 0,
    microEvent: 0,
  };
  private crickets: CricketVoice[] = [];
  private destroyed = false;

  constructor(options?: WeatherSoundscapeOptions) {
    this.requestSampleCb = options?.requestSample;
  }

  /** Smoothly ducks or restores master output when Lumiverse TTS / voice audio plays. */
  setDucked(ducked: boolean): void {
    this.ducked = ducked;
    const g = this.graph;
    if (!g || this.destroyed) return;
    try {
      const now = g.ctx.currentTime;
      const target = this.ducked && this.duckEnabled ? 0.28 : 1;
      const tc = this.ducked ? 0.08 : 0.24;
      g.duckGain.gain.setTargetAtTime(target, now, tc);
    } catch {
      // Ignore automation errors on closing contexts
    }
  }

  private customTrackBranchKey(slot: CustomAmbientTrackSlot): BranchKey {
    return slot === 1 ? "customTrack1" : slot === 2 ? "customTrack2" : "customTrack";
  }

  /** Updates per-chat custom ambient track settings for a slot (defaults to slot 0). */
  setCustomTrackConfig(config: CustomAmbientTrackConfig | null, slot: CustomAmbientTrackSlot = 0): void {
    const targetSlot: CustomAmbientTrackSlot = config?.slot ?? slot;
    this.customTrackConfigs[targetSlot] = config ? { ...config, slot: targetSlot } : null;
    if (!config) {
      this.customTrackBuffers[targetSlot] = null;
      this.pendingCustomTrackBase64s[targetSlot] = null;
    }
    const g = this.graph;
    if (!g || this.destroyed) return;
    this.applyCustomTrackState(g, g.ctx.currentTime);
  }

  /** Updates all 3 per-chat custom ambient soundboard slots at once. */
  setCustomTracksConfig(tracks: (CustomAmbientTrackConfig | null)[]): void {
    for (const slot of [0, 1, 2] as const) {
      const cfg = tracks[slot] ?? null;
      this.customTrackConfigs[slot] = cfg ? { ...cfg, slot } : null;
      if (!cfg) {
        this.customTrackBuffers[slot] = null;
        this.pendingCustomTrackBase64s[slot] = null;
      }
    }
    const g = this.graph;
    if (!g || this.destroyed) return;
    this.applyCustomTrackState(g, g.ctx.currentTime);
  }

  /** Supplies base64 audio bytes for a chat's custom ambient track slot (defaults to slot 0). */
  provideCustomTrackAudio(base64: string | null, slot: CustomAmbientTrackSlot = 0): void {
    if (this.destroyed) return;
    if (!base64) {
      this.customTrackBuffers[slot] = null;
      this.pendingCustomTrackBase64s[slot] = null;
      if (this.graph) this.applyCustomTrackState(this.graph, this.graph.ctx.currentTime);
      return;
    }
    if (!this.graph) {
      this.pendingCustomTrackBase64s[slot] = base64;
      return;
    }
    void this.decodeAndInstallCustomTrack(base64, slot);
  }

  private async decodeAndInstallCustomTrack(base64: string, slot: CustomAmbientTrackSlot = 0): Promise<void> {
    const g = this.graph;
    if (this.destroyed || !g || typeof g.ctx.decodeAudioData !== "function") return;
    try {
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      const decoded = await g.ctx.decodeAudioData(bytes.buffer.slice(0));
      if (this.destroyed || this.graph !== g) return;
      this.customTrackBuffers[slot] = decoded;
      const bKey = this.customTrackBranchKey(slot);
      if (g.branches[bKey].active) {
        this.stopBranchNow(g.branches[bKey]);
      }
      this.applyCustomTrackState(g, g.ctx.currentTime);
    } catch {
      if (!this.destroyed) this.customTrackBuffers[slot] = null;
    }
  }

  private applyCustomTrackState(g: SoundscapeGraph, now: number): void {
    for (const slot of [0, 1, 2] as const) {
      const cfg = this.customTrackConfigs[slot];
      const buf = this.customTrackBuffers[slot];
      const active = Boolean(this.lastProfile?.active && cfg?.enabled && buf && (cfg.volume ?? 0) > 0.001);
      const vol = active ? clamp(cfg!.volume, 0, 1) * 0.85 : 0;
      const isRoom = (cfg?.routing ?? "room") === "room";
      try {
        g.customTrackGains[slot].gain.setTargetAtTime(vol, now, 0.45);
        g.customTrackRoomGains[slot].gain.setTargetAtTime(isRoom ? 1 : 0, now, 0.35);
        g.customTrackExtGains[slot].gain.setTargetAtTime(isRoom ? 0 : 1, now, 0.35);
        this.syncBranchActive(g, this.customTrackBranchKey(slot), active);
      } catch {
        // Ignore automation errors
      }
    }
  }

  /** Supplies a lazily fetched base64 audio sample from extension storage. */
  provideSample(key: SoundscapeSampleKey, base64: string | null): void {
    if (this.destroyed) return;
    if (!base64) {
      this.sampleState.set(key, "missing");
      return;
    }
    if (!this.graph) {
      this.pendingBase64.set(key, base64);
      return;
    }
    void this.decodeAndInstallSample(key, base64);
  }

  private ensureSampleRequested(key: SoundscapeSampleKey): void {
    if (!this.requestSampleCb || this.sampleState.has(key)) return;
    this.sampleState.set(key, "loading");
    this.requestSampleCb(key);
  }

  private async decodeAndInstallSample(key: SoundscapeSampleKey, base64: string): Promise<void> {
    const g = this.graph;
    if (this.destroyed || !g || typeof g.ctx.decodeAudioData !== "function") return;
    try {
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      const decoded = await g.ctx.decodeAudioData(bytes.buffer.slice(0));
      if (this.destroyed || this.graph !== g) return;
      this.sampleBuffers.set(key, decoded);
      this.sampleState.set(key, "ready");
      this.hotSwapSampleBranch(g, key);
    } catch {
      if (!this.destroyed) this.sampleState.set(key, "missing");
    }
  }

  private hotSwapSampleBranch(g: SoundscapeGraph, key: SoundscapeSampleKey): void {
    const profile = this.lastProfile;
    if (!profile || !profile.active) return;
    const now = g.ctx.currentTime;
    const swap = (branchKey: BranchKey, shouldRun: boolean): void => {
      const branch = g.branches[branchKey];
      if (branch.active) {
        this.stopBranchNow(branch);
      }
      if (shouldRun) {
        this.startBranch(g, branchKey);
      }
    };
    switch (key) {
      case "coastal_surf":
        g.surfGain.gain.setTargetAtTime(profile.surfGain * 1.1, now, 0.45);
        swap("surf", profile.surfGain > 0.0005);
        break;
      case "brook":
        g.brookGain.gain.setTargetAtTime(profile.brookGain * 0.95, now, 0.45);
        swap("brook", profile.brookGain > 0.0005);
        break;
      case "hearth": {
        const hearthOrEmber = Math.max(profile.emberCrackleGain, profile.winterHearthGain);
        g.emberGain.gain.setTargetAtTime(hearthOrEmber * 1.05, now, 0.45);
        swap("ember", hearthOrEmber > 0.0005);
        break;
      }
      case "gulls":
        g.gullGain.gain.setTargetAtTime(profile.gullGain * 0.52, now, 0.45);
        swap("gulls", profile.gullGain > 0.0005);
        break;
      case "foghorn":
        g.foghornGain.gain.setTargetAtTime(profile.foghornGain * 0.85, now, 0.45);
        break;
      case "rain_light":
      case "rain_heavy":
        this.applyRainMix(g, profile, now, 0.45);
        swap("rainWash", profile.rainWashGain > 0.0005);
        if (g.branches.rainPatter.active) {
          this.stopBranchNow(g.branches.rainPatter);
        }
        break;
      case "rain_window": {
        this.applyRainMix(g, profile, now, 0.45);
        const indoorLike = profile.exposure === "indoor" || profile.exposure === "vehicle";
        const wantWindow =
          (indoorLike && profile.rainWashGain > 0.0005) ||
          (profile.exposure === "sheltered" && profile.shelteredRoofGain > 0.0005);
        swap("rainWindow", wantWindow);
        if (wantWindow && g.branches.shelteredRoof.active) {
          this.stopBranchNow(g.branches.shelteredRoof);
        }
        if (indoorLike && g.branches.rainPatter.active) {
          this.stopBranchNow(g.branches.rainPatter);
        }
        break;
      }
      case "wind_gale":
        swap("wind", profile.windGain > 0.0005);
        break;
      case "night_meadow":
        g.nightMeadowGain.gain.setTargetAtTime(profile.cricketGain * 0.65, now, 0.6);
        swap("nightMeadow", profile.cricketGain > 0.0005);
        break;
      case "underwater_current":
        g.underwaterGain.gain.setTargetAtTime(profile.underwaterGain * 1.15, now, 0.55);
        swap("underwater", profile.underwaterGain > 0.0005);
        break;
      case "train_cabin":
        g.vehicleGain.gain.setTargetAtTime(profile.vehicleCabinGain * 1.05, now, 0.55);
        swap("vehicle", profile.vehicleCabinGain > 0.0005);
        break;
      case "thunder_distant":
        g.thunderDistantGain.gain.setTargetAtTime(profile.stormRumbleGain * 0.85, now, 0.7);
        swap("thunderDistant", profile.stormRumbleGain > 0.0005);
        break;
      case "festival_crowd":
        g.festivalCrowdGain.gain.setTargetAtTime(profile.festivalCrowdGain * 0.95, now, 0.55);
        swap("festivalCrowd", profile.festivalCrowdGain > 0.0005);
        break;
      case "nightlife_pulse":
        g.nightlifePulseGain.gain.setTargetAtTime(profile.nightlifePulseGain * 0.92, now, 0.55);
        swap("nightlifePulse", profile.nightlifePulseGain > 0.0005);
        break;
      case "tavern_ambience":
        g.tavernGain.gain.setTargetAtTime(profile.tavernGain * 0.92, now, 0.55);
        swap("tavern", profile.tavernGain > 0.0005);
        break;
      case "market_plaza":
        g.marketGain.gain.setTargetAtTime(profile.marketGain * 0.92, now, 0.55);
        swap("market", profile.marketGain > 0.0005);
        break;
      case "starship_hull":
        g.starshipHullGain.gain.setTargetAtTime(profile.starshipHullGain * 0.95, now, 0.55);
        swap("starshipHull", profile.starshipHullGain > 0.0005);
        break;
      case "swamp_night":
        g.swampGain.gain.setTargetAtTime(profile.swampGain * 0.9, now, 0.55);
        swap("swamp", profile.swampGain > 0.0005);
        break;
      case "cathedral_draft":
        g.cathedralDraftGain.gain.setTargetAtTime(profile.cathedralDraftGain * 0.9, now, 0.55);
        swap("cathedralDraft", profile.cathedralDraftGain > 0.0005);
        break;
      case "industrial_hum":
        g.industrialHumGain.gain.setTargetAtTime(profile.industrialHumGain * 0.88, now, 0.55);
        swap("industrialHum", profile.industrialHumGain > 0.0005);
        break;
    }
  }

  private applyRainMix(g: SoundscapeGraph, profile: SoundscapeProfile, now: number, timeConstant: number): void {
    const indoor = profile.exposure === "indoor" || profile.exposure === "vehicle";
    const sheltered = profile.exposure === "sheltered";
    const hasRainLight = this.sampleBuffers.has("rain_light");
    const hasRainHeavy = this.sampleBuffers.has("rain_heavy");
    const hasOutdoorSample = hasRainLight || hasRainHeavy;
    const hasWindowSample = this.sampleBuffers.has("rain_window");

    // Equal-power intensity crossfade between light and heavy real rain beds.
    let lightMix = 0;
    let heavyMix = 0;
    if (hasRainLight && hasRainHeavy) {
      const d = clamp(profile.rainDensity, 0, 1);
      lightMix = Math.cos(d * Math.PI * 0.5);
      heavyMix = Math.sin(d * Math.PI * 0.5);
    } else if (hasRainLight) {
      lightMix = 1;
    } else if (hasRainHeavy) {
      heavyMix = 1;
    }
    g.rainSampleLightGain.gain.setTargetAtTime(lightMix, now, timeConstant);
    g.rainSampleHeavyGain.gain.setTargetAtTime(heavyMix, now, timeConstant);

    // When indoors with the dedicated rain-on-window sample, let the window bed carry the
    // authentic close-up glass patter while keeping exterior occluded rain soft behind the wall.
    const rainWashScale = indoor && hasWindowSample ? 0.35 : hasOutdoorSample ? 1.15 : 1;
    g.rainGain.gain.setTargetAtTime(profile.rainWashGain * rainWashScale, now, timeConstant);

    const rainWindowTarget =
      hasWindowSample && indoor && profile.rainWashGain > 0.0005
        ? profile.rainWashGain * 1.35
        : hasWindowSample && sheltered && profile.shelteredRoofGain > 0.0005
          ? profile.shelteredRoofGain * 0.58
          : 0;
    g.rainWindowGain.gain.setTargetAtTime(rainWindowTarget, now, timeConstant);

    const useProceduralPatter = !hasOutdoorSample && !(indoor && hasWindowSample);
    const useProceduralShelter = !hasWindowSample;
    g.patterGain.gain.setTargetAtTime(useProceduralPatter ? profile.rainPatterGain * 0.72 : 0, now, timeConstant);
    g.patterLightGain.gain.setTargetAtTime(1 - profile.rainDensity * 0.55, now, timeConstant);
    g.patterDenseGain.gain.setTargetAtTime(profile.rainDensity, now, timeConstant);
    g.shelteredRoofGain.gain.setTargetAtTime(
      useProceduralShelter ? profile.shelteredRoofGain * 0.52 : 0,
      now,
      timeConstant,
    );
    g.dropsGain.gain.setTargetAtTime(!indoor && !hasOutdoorSample ? profile.rainPatterGain * 0.45 : 0, now, timeConstant);
    g.glassDropsGain.gain.setTargetAtTime(
      indoor && !hasWindowSample ? profile.rainPatterGain * 1.15 : 0,
      now,
      timeConstant,
    );
  }

  sync(state: WeatherState | null, prefs: WeatherPrefs, visible: boolean): SoundscapeProfile {
    const prevExposure = this.lastExposure;
    this.duckEnabled = prefs.soundDuckOnTts !== false;
    const profile = resolveSoundscapeProfile(state, prefs, visible);
    this.lastProfile = profile;
    if (this.destroyed) return profile;

    if (!profile.active) {
      this.lastExposure = null;
      this.rampToSilence();
      return profile;
    }

    if (this.suspendTimer !== null) {
      window.clearTimeout(this.suspendTimer);
      this.suspendTimer = null;
    }

    if (!this.ensureGraph()) {
      return profile;
    }

    const g = this.graph!;
    if (g.ctx.state === "suspended") {
      void g.ctx.resume().catch(() => {});
    }

    try {
      const now = g.ctx.currentTime;
      // Slow-ish glides so weather/exposure changes crossfade rather than snap.
      const layer = 0.7;
      const indoor = profile.exposure === "indoor" || profile.exposure === "vehicle";
      g.master.gain.setTargetAtTime(profile.masterGain * 0.4, now, 0.25);
      g.duckGain.gain.setTargetAtTime(this.ducked && this.duckEnabled ? 0.28 : 1, now, 0.12);
      g.masterWarmth.gain.setTargetAtTime(
        profile.warmthEnabled ? (profile.mixPreset === "asmr" ? -6.5 : -4.5) : 0,
        now,
        0.35,
      );
      g.occlusion.frequency.setTargetAtTime(profile.lowpassHz, now, 0.45);
      g.wetOcclusion.frequency.setTargetAtTime(profile.lowpassHz, now, 0.45);
      g.reverbReturn.gain.setTargetAtTime(profile.reverbWet, now, layer);

      if (prevExposure && prevExposure !== profile.exposure) {
        this.triggerExposureTransitionSweep(g, prevExposure, profile.exposure, now);
      }
      this.lastExposure = profile.exposure;

      const hasRainOutdoorSample = this.sampleBuffers.has("rain_light") || this.sampleBuffers.has("rain_heavy");
      const hasRainWindowSample = this.sampleBuffers.has("rain_window");
      const rainActive = profile.rainWashGain > 0.0005 || profile.rainPatterGain > 0.0005;
      if (rainActive) {
        this.ensureSampleRequested("rain_light");
        this.ensureSampleRequested("rain_heavy");
      }
      if ((indoor || profile.exposure === "sheltered") && (rainActive || profile.shelteredRoofGain > 0.0005)) {
        this.ensureSampleRequested("rain_window");
      }
      this.applyRainMix(g, profile, now, layer);

      if (profile.windGain > 0.25 || profile.biome === "alpine") {
        this.ensureSampleRequested("wind_gale");
      }
      if (profile.cricketGain > 0.0005) {
        this.ensureSampleRequested("night_meadow");
      }
      if (profile.underwaterGain > 0.0005) {
        this.ensureSampleRequested("underwater_current");
      }
      if (profile.vehicleCabinGain > 0.0005 && profile.vehicleKind === "train") {
        this.ensureSampleRequested("train_cabin");
      }
      if (profile.stormRumbleGain > 0.0005) {
        this.ensureSampleRequested("thunder_distant");
      }
      if (profile.festivalCrowdGain > 0.0005) this.ensureSampleRequested("festival_crowd");
      if (profile.nightlifePulseGain > 0.0005) this.ensureSampleRequested("nightlife_pulse");
      if (profile.tavernGain > 0.0005) this.ensureSampleRequested("tavern_ambience");
      if (profile.marketGain > 0.0005) this.ensureSampleRequested("market_plaza");
      if (profile.starshipHullGain > 0.0005) this.ensureSampleRequested("starship_hull");
      if (profile.swampGain > 0.0005) this.ensureSampleRequested("swamp_night");
      if (profile.cathedralDraftGain > 0.0005) this.ensureSampleRequested("cathedral_draft");
      if (profile.industrialHumGain > 0.0005) this.ensureSampleRequested("industrial_hum");

      g.windGain.gain.setTargetAtTime(profile.windGain, now, layer);
      g.whistleGain.gain.setTargetAtTime(profile.windWhistleGain * 3, now, layer);
      g.gritGain.gain.setTargetAtTime(profile.sandGritGain, now, layer);
      if (Math.abs(this.appliedWindCenter - profile.windCenterHz) > 1) {
        this.appliedWindCenter = profile.windCenterHz;
        g.windFilter.frequency.setTargetAtTime(profile.windCenterHz, now, layer);
        g.whistleFilter.frequency.setTargetAtTime(profile.windCenterHz * 3.2, now, layer);
      }

      const hasSurfSample = this.sampleBuffers.has("coastal_surf");
      const hasBrookSample = this.sampleBuffers.has("brook");
      const hasHearthSample = this.sampleBuffers.has("hearth");
      const hasGullsSample = this.sampleBuffers.has("gulls");
      const hasFoghornSample = this.sampleBuffers.has("foghorn");
      const hasUnderwaterSample = this.sampleBuffers.has("underwater_current");
      const hasTrainSample = this.sampleBuffers.has("train_cabin") && profile.vehicleKind === "train";
      const hasNightMeadowSample = this.sampleBuffers.has("night_meadow");
      const hasThunderDistantSample = this.sampleBuffers.has("thunder_distant");

      if (profile.surfGain > 0.0005) this.ensureSampleRequested("coastal_surf");
      if (profile.brookGain > 0.0005) this.ensureSampleRequested("brook");
      if (profile.gullGain > 0.0005) this.ensureSampleRequested("gulls");
      if (profile.foghornGain > 0.0005) this.ensureSampleRequested("foghorn");

      g.surfGain.gain.setTargetAtTime(profile.surfGain * (hasSurfSample ? 1.1 : 0.62), now, 1.1);
      g.brookGain.gain.setTargetAtTime(profile.brookGain * (hasBrookSample ? 0.95 : 0.48), now, 1.1);
      g.cicadaGain.gain.setTargetAtTime(profile.cicadaGain * 0.45, now, 1.2);
      const deepRumbleTarget = Math.max(profile.cavernRumbleGain, profile.volcanicRumbleGain);
      g.deepRumbleGain.gain.setTargetAtTime(deepRumbleTarget * 0.72, now, 1.2);
      g.deepRumbleFilter.frequency.setTargetAtTime(profile.volcanicRumbleGain > profile.cavernRumbleGain ? 95 : 68, now, 1.2);

      g.underwaterGain.gain.setTargetAtTime(profile.underwaterGain * (hasUnderwaterSample ? 1.15 : 0.85), now, 0.8);
      g.bubbleGain.gain.setTargetAtTime(profile.bubbleGain * 0.75, now, 0.8);

      g.vehicleGain.gain.setTargetAtTime(profile.vehicleCabinGain * (hasTrainSample ? 1.05 : 0.72), now, 0.8);
      const vehicleTone =
        profile.vehicleKind === "train"
          ? 240
          : profile.vehicleKind === "carriage"
            ? 320
            : profile.vehicleKind === "vessel"
              ? 125
              : 170;
      g.vehicleFilter.frequency.setTargetAtTime(vehicleTone, now, 0.8);

      g.urbanGain.gain.setTargetAtTime(profile.urbanHumGain * 0.65, now, 1.0);
      g.festivalCrowdGain.gain.setTargetAtTime(
        profile.festivalCrowdGain * (this.sampleBuffers.has("festival_crowd") ? 0.95 : 0.48),
        now,
        1.0,
      );
      g.nightlifePulseGain.gain.setTargetAtTime(
        profile.nightlifePulseGain * (this.sampleBuffers.has("nightlife_pulse") ? 0.92 : 0.52),
        now,
        1.0,
      );
      g.nightlifePulseFilter.frequency.setTargetAtTime(
        profile.exposure === "indoor" || profile.exposure === "vehicle" ? 190 : profile.daylightFactor > 0.6 ? 620 : 380,
        now,
        0.9,
      );
      g.tavernGain.gain.setTargetAtTime(
        profile.tavernGain * (this.sampleBuffers.has("tavern_ambience") ? 0.92 : 0.45),
        now,
        1.0,
      );
      g.marketGain.gain.setTargetAtTime(
        profile.marketGain * (this.sampleBuffers.has("market_plaza") ? 0.92 : 0.46),
        now,
        1.0,
      );
      g.starshipHullGain.gain.setTargetAtTime(
        profile.starshipHullGain * (this.sampleBuffers.has("starship_hull") ? 0.95 : 0.58),
        now,
        1.1,
      );
      g.swampGain.gain.setTargetAtTime(
        profile.swampGain * (this.sampleBuffers.has("swamp_night") ? 0.9 : 0.48),
        now,
        1.1,
      );
      g.cathedralDraftGain.gain.setTargetAtTime(
        profile.cathedralDraftGain * (this.sampleBuffers.has("cathedral_draft") ? 0.9 : 0.52),
        now,
        1.1,
      );
      g.industrialHumGain.gain.setTargetAtTime(
        profile.industrialHumGain * (this.sampleBuffers.has("industrial_hum") ? 0.88 : 0.52),
        now,
        1.0,
      );
      g.clockTickGain.gain.setTargetAtTime(profile.clockTickGain * 0.55, now, 0.6);
      g.eclipseDroneGain.gain.setTargetAtTime(profile.eclipseDroneGain * 0.35, now, 1.4);
      g.eclipseDroneFilter.frequency.setTargetAtTime(profile.shimmerStyle === "blood-moon" ? 210 : 155, now, 1.2);

      g.airGain.gain.setTargetAtTime(profile.airBedGain, now, layer);
      g.airFilter.frequency.setTargetAtTime(profile.airBedToneHz, now, layer);

      const hearthOrEmber = Math.max(profile.emberCrackleGain, profile.winterHearthGain);
      if (hearthOrEmber > 0.0005) this.ensureSampleRequested("hearth");
      g.emberGain.gain.setTargetAtTime(hearthOrEmber * (hasHearthSample ? 1.05 : 0.65), now, layer);
      g.padGain.gain.setTargetAtTime(profile.shimmerDroneGain * 0.3, now, 1.2);
      g.sparkleGain.gain.setTargetAtTime(profile.sparkleGain, now, layer);
      g.windChimeGain.gain.setTargetAtTime(profile.windChimeGain, now, layer);

      g.sleetGain.gain.setTargetAtTime(profile.sleetGain * 0.55, now, layer);
      g.hailGain.gain.setTargetAtTime(profile.hailGain * 0.72, now, layer);
      g.autumnLeafGain.gain.setTargetAtTime(profile.autumnLeafGain * 0.6, now, layer);
      g.condensationGain.gain.setTargetAtTime(profile.condensationDripGain * 0.55, now, layer);
      g.creakGain.gain.setTargetAtTime(profile.creakGain * 0.62, now, layer);
      g.foghornGain.gain.setTargetAtTime(profile.foghornGain * (hasFoghornSample ? 0.85 : 0.42), now, 1.2);
      g.stormRumbleGain.gain.setTargetAtTime(profile.stormRumbleGain * 0.72, now, 1.1);
      g.thunderDistantGain.gain.setTargetAtTime(
        hasThunderDistantSample ? profile.stormRumbleGain * 0.85 : 0,
        now,
        1.1,
      );

      g.cricketGain.gain.setTargetAtTime(profile.cricketGain * (hasNightMeadowSample ? 0.48 : 1), now, 1.2);
      g.nightMeadowGain.gain.setTargetAtTime(hasNightMeadowSample ? profile.cricketGain * 0.65 : 0, now, 1.2);
      g.birdGain.gain.setTargetAtTime(profile.birdGain, now, 1.2);
      g.gullGain.gain.setTargetAtTime(profile.gullGain * (hasGullsSample ? 0.52 : 0.65), now, 1.2);
      g.owlGain.gain.setTargetAtTime(profile.owlGain * 0.75, now, 1.2);
      g.frogGain.gain.setTargetAtTime(profile.frogGain * 0.65, now, 1.2);
      g.caveGain.gain.setTargetAtTime(profile.caveDripGain, now, layer);

      // Gate continuous DSP branches and exposure-matched convolution reverb so
      // silent layers stop running on the WebAudio render thread.
      const wantRainWindow =
        hasRainWindowSample &&
        ((indoor && profile.rainWashGain > 0.0005) ||
          (profile.exposure === "sheltered" && profile.shelteredRoofGain > 0.0005));
      this.syncReverbActive(g, profile.reverbWet > 0.001, profile.acousticSpace);
      this.syncBranchActive(g, "rainWash", profile.rainWashGain > 0.0005);
      this.syncBranchActive(
        g,
        "rainPatter",
        profile.rainPatterGain > 0.0005 && !hasRainOutdoorSample && !(indoor && hasRainWindowSample),
      );
      this.syncBranchActive(g, "rainWindow", wantRainWindow);
      this.syncBranchActive(g, "shelteredRoof", profile.shelteredRoofGain > 0.0005 && !hasRainWindowSample);
      this.syncBranchActive(g, "wind", profile.windGain > 0.0005);
      this.syncBranchActive(g, "whistle", profile.windWhistleGain > 0.0005);
      this.syncBranchActive(g, "grit", profile.sandGritGain > 0.0005);
      this.syncBranchActive(g, "surf", profile.surfGain > 0.0005);
      this.syncBranchActive(g, "brook", profile.brookGain > 0.0005);
      this.syncBranchActive(g, "gulls", profile.gullGain > 0.0005 && hasGullsSample);
      this.syncBranchActive(g, "cicada", profile.cicadaGain > 0.0005);
      this.syncBranchActive(g, "deepRumble", deepRumbleTarget > 0.0005);
      this.syncBranchActive(g, "air", profile.airBedGain > 0.0005);
      this.syncBranchActive(g, "ember", hearthOrEmber > 0.0005);
      this.syncBranchActive(g, "pad", profile.shimmerDroneGain > 0.0005);
      this.syncBranchActive(g, "underwater", profile.underwaterGain > 0.0005);
      this.syncBranchActive(g, "vehicle", profile.vehicleCabinGain > 0.0005);
      this.syncBranchActive(g, "urban", profile.urbanHumGain > 0.0005);
      this.syncBranchActive(g, "festivalCrowd", profile.festivalCrowdGain > 0.0005);
      this.syncBranchActive(g, "nightlifePulse", profile.nightlifePulseGain > 0.0005);
      this.syncBranchActive(g, "tavern", profile.tavernGain > 0.0005);
      this.syncBranchActive(g, "market", profile.marketGain > 0.0005);
      this.syncBranchActive(g, "starshipHull", profile.starshipHullGain > 0.0005);
      this.syncBranchActive(g, "swamp", profile.swampGain > 0.0005);
      this.syncBranchActive(g, "cathedralDraft", profile.cathedralDraftGain > 0.0005);
      this.syncBranchActive(g, "industrialHum", profile.industrialHumGain > 0.0005);
      this.syncBranchActive(g, "nightMeadow", profile.cricketGain > 0.0005 && hasNightMeadowSample);
      this.syncBranchActive(g, "thunderDistant", profile.stormRumbleGain > 0.0005 && hasThunderDistantSample);
      this.syncBranchActive(g, "eclipseDrone", profile.eclipseDroneGain > 0.0005);
      this.applyCustomTrackState(g, now);
    } catch {
      // Ignore transient automation errors while the context is closing.
    }

    this.startScheduler();
    return profile;
  }

  triggerThunder(boltPositionPercent = 50): void {
    const profile = this.lastProfile;
    if (this.destroyed || !profile || !profile.active || profile.thunderGainScale <= 0) return;
    if (!this.ensureGraph() || !this.graph) return;

    const g = this.graph;
    const ctx = g.ctx;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }

    try {
      // 0 = overhead, 1 = far away. Stronger storms throw more close strikes.
      const distance = clamp(Math.random() * (1.15 - profile.thunderProximity * 0.7), 0, 1);
      // Sound lags the flash; distant strikes arrive later, softer, and darker.
      const t0 = ctx.currentTime + 0.12 + distance * 2.4 + Math.random() * 0.18;
      const loudness = profile.thunderGainScale * (1 - distance * 0.52);
      const basePan = clamp((boltPositionPercent - 50) / 65, -0.75, 0.75);

      const bucket: ThunderDistanceBucket = distance < 0.34 ? "close" : distance < 0.68 ? "mid" : "far";
      let strikeBuffer = g.thunderPool[bucket];
      if (!strikeBuffer) {
        const canonicalDistance = bucket === "close" ? 0.16 : bucket === "mid" ? 0.5 : 0.84;
        strikeBuffer = renderThunderBuffer(ctx, canonicalDistance);
        g.thunderPool[bucket] = strikeBuffer;
      }
      const playbackRate = rand(0.88, 1.12);
      const duration = strikeBuffer.duration / playbackRate;

      const source = ctx.createBufferSource();
      source.buffer = strikeBuffer;
      source.playbackRate.value = playbackRate;

      const out = ctx.createGain();
      out.gain.value = loudness;
      const panner = this.createPanner(basePan);
      if (panner.pan) {
        panner.pan.setValueAtTime(basePan, t0);
        // The rumble rolls across the sky biased by the prevailing wind direction.
        const rollTarget = clamp(basePan + profile.windPanBias * 0.65 + rand(-0.35, 0.35), -0.85, 0.85);
        panner.pan.linearRampToValueAtTime(rollTarget, t0 + duration);
      }

      source.connect(panner.node);
      panner.node.connect(out);
      out.connect(g.wetBus);
      source.start(t0);
      source.stop(t0 + duration + 0.05);
      this.disposeOnEnd(source, [panner.node, out]);
    } catch {
      // Ignore transient WebAudio scheduling errors on backgrounded tabs.
    }
  }

  /**
   * Stereo-panned firework burst synced directly to WebGL firework detonations:
   * subtle distant whistle -> distance-delayed chesty boom -> crisp crackle tail.
   */
  triggerFireworkAudio(
    panX01 = 0.5,
    distance01 = 0.4,
    style: "chrysanthemum" | "willow" | "crackle" = "chrysanthemum",
  ): void {
    const profile = this.lastProfile;
    if (this.destroyed || !profile || !profile.active || profile.exposure === "underwater" || profile.exposure === "space") {
      return;
    }
    if (!this.ensureGraph() || !this.graph) return;
    const g = this.graph;
    const ctx = g.ctx;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    try {
      const dist = clamp(distance01, 0.1, 1);
      const pan = clamp((panX01 - 0.5) * 1.4, -0.82, 0.82);
      const tBurst = ctx.currentTime + 0.06 + dist * 0.42;
      const loudness = clamp(0.32 * (1 - dist * 0.45), 0.12, 0.36);
      const panner = this.createPanner(pan);

      // 1. Chesty shell burst thump (low-passed punchy noise + sub-sine thump)
      const boomNoise = ctx.createBufferSource();
      boomNoise.buffer = g.brown;
      const boomFilter = ctx.createBiquadFilter();
      boomFilter.type = "lowpass";
      boomFilter.frequency.setValueAtTime(520 - dist * 240, tBurst);
      boomFilter.frequency.exponentialRampToValueAtTime(90, tBurst + 0.65);
      const boomGain = ctx.createGain();
      boomGain.gain.setValueAtTime(0.0001, tBurst);
      boomGain.gain.linearRampToValueAtTime(loudness * 1.35, tBurst + 0.014);
      boomGain.gain.exponentialRampToValueAtTime(0.0001, tBurst + 0.72 + dist * 0.3);

      boomNoise.connect(boomFilter);
      boomFilter.connect(boomGain);
      boomGain.connect(panner.node);
      panner.node.connect(g.wetBus);
      boomNoise.start(tBurst, Math.random() * 4);
      boomNoise.stop(tBurst + 1.05);
      this.disposeOnEnd(boomNoise, [boomFilter, boomGain, panner.node]);

      // 2. Sub-bass chest resonance
      const subOsc = ctx.createOscillator();
      subOsc.type = "sine";
      subOsc.frequency.setValueAtTime(108, tBurst);
      subOsc.frequency.exponentialRampToValueAtTime(42, tBurst + 0.38);
      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.0001, tBurst);
      subGain.gain.linearRampToValueAtTime(loudness * 0.72, tBurst + 0.012);
      subGain.gain.exponentialRampToValueAtTime(0.0001, tBurst + 0.42);
      subOsc.connect(subGain);
      subGain.connect(g.wetBus);
      subOsc.start(tBurst);
      subOsc.stop(tBurst + 0.45);
      this.disposeOnEnd(subOsc, [subGain]);

      // 3. Sparkling crackle tail (heavier for crackle & willow shells)
      const crackleCount = style === "crackle" ? 9 : style === "willow" ? 6 : 4;
      for (let i = 0; i < crackleCount; i += 1) {
        const tc = tBurst + 0.14 + i * 0.055 + Math.random() * 0.09;
        const cSrc = ctx.createBufferSource();
        cSrc.buffer = g.white;
        const cFilter = ctx.createBiquadFilter();
        cFilter.type = "bandpass";
        cFilter.frequency.value = rand(2400, 5600);
        cFilter.Q.value = 3.2;
        const cGain = ctx.createGain();
        cGain.gain.setValueAtTime(0.0001, tc);
        cGain.gain.linearRampToValueAtTime(loudness * rand(0.18, 0.42), tc + 0.004);
        cGain.gain.exponentialRampToValueAtTime(0.0001, tc + rand(0.025, 0.06));
        const cPan = this.createPanner(clamp(pan + rand(-0.22, 0.22), -0.9, 0.9));
        cSrc.connect(cFilter);
        cFilter.connect(cGain);
        cGain.connect(cPan.node);
        cPan.node.connect(g.bus);
        cSrc.start(tc, Math.random() * 1.4);
        cSrc.stop(tc + 0.075);
        this.disposeOnEnd(cSrc, [cFilter, cGain, cPan.node]);
      }
    } catch {
      // Ignore transient scheduling errors
    }
  }

  /** Ethereal high-altitude crystalline sweep synced to bright meteor bolide streaks. */
  triggerBolideAudio(panX01 = 0.5): void {
    const profile = this.lastProfile;
    if (this.destroyed || !profile || !profile.active || profile.exposure === "underground" || profile.exposure === "underwater") {
      return;
    }
    if (!this.ensureGraph() || !this.graph) return;
    const g = this.graph;
    const ctx = g.ctx;
    if (ctx.state !== "running") return;
    try {
      const t0 = ctx.currentTime + 0.04;
      const pan = clamp((panX01 - 0.5) * 1.3, -0.78, 0.78);
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(1760, t0);
      osc.frequency.exponentialRampToValueAtTime(880, t0 + 0.75);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.075, t0 + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.85);
      const panner = this.createPanner(pan);
      osc.connect(gain);
      gain.connect(panner.node);
      panner.node.connect(g.wetBus);
      osc.start(t0);
      osc.stop(t0 + 0.88);
      this.disposeOnEnd(osc, [gain, panner.node]);
    } catch {
      // Ignore transient scheduling errors
    }
  }

  /** Soft distant clocktower / temple bell chime synced to story clock hour transitions. */
  triggerWorldChime(hour24: number): void {
    const profile = this.lastProfile;
    if (
      this.destroyed ||
      !profile ||
      !profile.active ||
      !profile.worldChimesEnabled ||
      profile.exposure === "underwater" ||
      profile.exposure === "space"
    ) {
      return;
    }
    const chimeBiome =
      profile.biome === "cathedral" ||
      profile.biome === "urban" ||
      profile.biome === "festival" ||
      profile.biome === "market" ||
      profile.biome === "entertainment";
    if (!chimeBiome) return;
    if (!this.ensureGraph() || !this.graph) return;
    const g = this.graph;
    const ctx = g.ctx;
    if (ctx.state !== "running") return;
    try {
      // Keep it tasteful: 1–3 gentle distant tolls regardless of hour
      const strikes = Math.max(1, Math.min(3, (hour24 % 12 || 12) <= 3 ? (hour24 % 12 || 12) : 2));
      const baseFreq = profile.biome === "festival" ? 392 : profile.biome === "cathedral" ? 261.63 : 329.63;
      const pan = rand(-0.42, 0.42);
      for (let i = 0; i < strikes; i += 1) {
        const t = ctx.currentTime + 0.1 + i * 1.45;
        const partials = [1, 2.0, 2.756];
        const weights = [0.1, 0.042, 0.02];
        for (let pIdx = 0; pIdx < partials.length; pIdx += 1) {
          const osc = ctx.createOscillator();
          osc.type = "sine";
          osc.frequency.value = baseFreq * partials[pIdx]!;
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.linearRampToValueAtTime(weights[pIdx]!, t + 0.025);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.6 - pIdx * 0.55);
          const panner = this.createPanner(pan);
          osc.connect(gain);
          gain.connect(panner.node);
          panner.node.connect(g.wetBus);
          osc.start(t);
          osc.stop(t + 2.7);
          this.disposeOnEnd(osc, [gain, panner.node]);
        }
      }
    } catch {
      // Ignore transient errors
    }
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.stopScheduler();
    if (this.suspendTimer !== null) {
      window.clearTimeout(this.suspendTimer);
      this.suspendTimer = null;
    }
    if (this.graph) {
      if (this.graph.reverbStopTimer !== null) {
        window.clearTimeout(this.graph.reverbStopTimer);
        this.graph.reverbStopTimer = null;
      }
      for (const branch of Object.values(this.graph.branches)) {
        this.stopBranchNow(branch);
      }
      void this.graph.ctx.close().catch(() => {});
      this.graph = null;
    }
  }

  // --------------------------------------------------------------------------
  // Lifecycle
  // --------------------------------------------------------------------------

  private rampToSilence(): void {
    this.stopScheduler();
    const g = this.graph;
    if (!g) return;
    try {
      g.master.gain.setTargetAtTime(0, g.ctx.currentTime, 0.08);
      if (this.suspendTimer === null && g.ctx.state === "running") {
        this.suspendTimer = window.setTimeout(() => {
          this.suspendTimer = null;
          if (!this.destroyed && this.graph && !this.lastProfile?.active && this.graph.ctx.state === "running") {
            void this.graph.ctx.suspend().catch(() => {});
          }
        }, 260);
      }
    } catch {
      // Ignore if context is closing
    }
  }

  private startScheduler(): void {
    if (this.schedulerTimer !== null || !this.graph) return;
    const now = this.graph.ctx.currentTime;
    for (const key of GENERATOR_KEYS) this.next[key] = now + Math.random() * 0.4;
    for (const cricket of this.crickets) {
      cricket.next = now + Math.random() * cricket.period;
      cricket.restUntil = 0;
    }
    this.schedulerTimer = window.setInterval(() => this.tick(), SCHEDULER_INTERVAL_MS);
    this.tick();
  }

  private stopScheduler(): void {
    if (this.schedulerTimer === null) return;
    window.clearInterval(this.schedulerTimer);
    this.schedulerTimer = null;
  }

  // --------------------------------------------------------------------------
  // Lookahead scheduler
  // --------------------------------------------------------------------------

  private tick(): void {
    const g = this.graph;
    const p = this.lastProfile;
    if (this.destroyed || !g || !p || !p.active || g.ctx.state !== "running") return;

    const now = g.ctx.currentTime;
    const horizon = now + LOOKAHEAD_SECONDS;

    try {
      if (p.windGain > 0 || p.sandGritGain > 0 || p.autumnLeafGain > 0 || p.windChimeGain > 0) {
        this.runInterval("gust", now, horizon, (t) => this.scheduleGust(t, p));
      }
      if (p.rainWashGain > 0) {
        const hasRainSample = this.sampleBuffers.has("rain_light") || this.sampleBuffers.has("rain_heavy");
        this.runInterval("rainSwell", now, horizon, (t) => {
          if (hasRainSample) {
            g.rainSwell.gain.setTargetAtTime(rand(0.86, 1.1), t, rand(1.6, 3.4));
            return rand(2.5, 6);
          }
          g.rainSwell.gain.setTargetAtTime(rand(0.76, 1.15), t, rand(0.8, 2.2));
          g.rainWashFilter.frequency.setTargetAtTime(rand(1100, 1700), t, rand(1.5, 3));
          g.patterFilter.frequency.setTargetAtTime(rand(1500, 2600), t, rand(1.2, 2.8));
          return rand(1.5, 4.5);
        });
      }
      if (p.surfGain > 0 && !this.sampleBuffers.has("coastal_surf")) {
        this.runInterval("surfSwell", now, horizon, (t) => {
          // Slow 6-11 s coastal surf swell: crest rolls in, followed by receding foam hiss.
          const crest = rand(0.65, 1.28);
          const period = rand(6.2, 10.8);
          const riseTc = period * 0.22;
          g.surfSwell.gain.setTargetAtTime(crest, t, riseTc);
          g.surfBodyFilter.frequency.setTargetAtTime(220 + crest * 190, t, riseTc);
          g.surfFoamSwell.gain.setTargetAtTime(crest * 0.85, t + period * 0.24, period * 0.16);
          g.surfSwell.gain.setTargetAtTime(rand(0.28, 0.48), t + period * 0.44, period * 0.25);
          g.surfFoamSwell.gain.setTargetAtTime(rand(0.14, 0.3), t + period * 0.56, period * 0.22);
          return period;
        });
      }
      if (p.brookGain > 0 && !this.sampleBuffers.has("brook")) {
        this.runInterval("brookSwell", now, horizon, (t) => {
          g.brookSwell.gain.setTargetAtTime(rand(0.78, 1.22), t, rand(0.7, 1.8));
          g.brookFilter.frequency.setTargetAtTime(rand(760, 1180), t, rand(0.9, 2.1));
          return rand(1.2, 3.2);
        });
      }
      if (p.cicadaGain > 0) {
        this.runInterval("cicadaSwell", now, horizon, (t) => {
          const swell = rand(0.42, 1.25);
          const dur = rand(1.8, 4.2);
          g.cicadaSwell.gain.setTargetAtTime(swell, t, dur * 0.35);
          g.cicadaFilter.frequency.setTargetAtTime(rand(4200, 5200), t, dur * 0.4);
          return dur;
        });
      }
      if (p.cavernRumbleGain > 0 || p.volcanicRumbleGain > 0) {
        this.runInterval("rumbleSwell", now, horizon, (t) => {
          g.deepRumbleDrift.gain.setTargetAtTime(rand(0.6, 1.32), t, rand(1.8, 4.2));
          return rand(3.2, 7.5);
        });
      }
      if (p.underwaterGain > 0 && !this.sampleBuffers.has("underwater_current")) {
        this.runInterval("underwaterSwell", now, horizon, (t) => {
          g.underwaterSwell.gain.setTargetAtTime(rand(0.68, 1.32), t, rand(1.6, 3.4));
          g.underwaterFilter.frequency.setTargetAtTime(rand(155, 290), t, rand(1.8, 3.8));
          return rand(2.8, 6.2);
        });
      }
      if (p.bubbleGain > 0) {
        this.runPoisson("bubbles", 0.55 + p.bubbleGain * 2.4, now, horizon, (t) => this.spawnBubbleCluster(t));
      }
      if (p.clockTickGain > 0) {
        this.runInterval("clockTick", now, horizon, (t) => this.spawnClockTick(t));
      }
      if (p.airBedGain > 0) {
        this.runInterval("air", now, horizon, (t) => {
          g.airDrift.gain.setTargetAtTime(rand(0.6, 1.3), t, rand(1.5, 3.5));
          return rand(2.5, 6.5);
        });
      }
      const hearthOrEmber = Math.max(p.emberCrackleGain, p.winterHearthGain);
      if (hearthOrEmber > 0 && !this.sampleBuffers.has("hearth")) {
        this.runInterval("flicker", now, horizon, (t) => {
          g.fireFlicker.gain.setTargetAtTime(rand(0.68, 1.28), t, rand(0.14, 0.45));
          return rand(0.22, 0.75);
        });
        // Sparse, natural hearth snaps (~0.6 to 2.2 per second) rather than a rapid Geiger click stream.
        this.runPoisson("pops", 0.38 + hearthOrEmber * 2.6, now, horizon, (t) => this.spawnPop(t));
      }
      if (p.shimmerDroneGain > 0) {
        this.runInterval("pad", now, horizon, (t) => {
          const isAurora = p.shimmerStyle === "aurora";
          for (const voice of g.padVoices) {
            voice.gain.gain.setTargetAtTime(rand(0.02, isAurora ? 0.38 : 0.32), t, rand(1.8, 4.5));
            voice.osc.detune.setTargetAtTime(rand(-9, 9), t, rand(2, 5));
          }
          // Aurora breathes with slow choral/harmonic filter sweeps.
          g.padFilter.frequency.setTargetAtTime(isAurora ? rand(480, 2600) : rand(650, 2200), t, rand(2.5, 5.5));
          g.padFilter.Q.setTargetAtTime(isAurora ? rand(0.6, 2.4) : 0.45, t, rand(2.2, 4.5));
          return rand(2.5, 6);
        });
      }
      if (p.sparkleGain > 0 && p.sparkleRate > 0) {
        this.runPoisson("sparkle", p.sparkleRate, now, horizon, (t) => this.spawnSparkle(t, p.shimmerStyle));
      }
      if (p.dropletRate > 0 && p.rainPatterGain > 0) {
        const indoor = p.exposure === "indoor" || p.exposure === "vehicle";
        const useSampledRain = indoor
          ? this.sampleBuffers.has("rain_window")
          : this.sampleBuffers.has("rain_light") || this.sampleBuffers.has("rain_heavy");
        if (!useSampledRain) {
          const plinkChance = p.exposure === "sheltered" ? 0.08 : 0.015;
          this.runPoisson("drops", p.dropletRate, now, horizon, (t) => {
            if (indoor) this.spawnDrop(t, "glass", g.glassDropsGain);
            else this.spawnDrop(t, Math.random() < plinkChance ? "plink" : "tick", g.dropsGain);
          });
        }
      }
      if (p.sleetGain > 0) {
        this.runPoisson("sleet", 2.2 + p.sleetGain * 10, now, horizon, (t) => this.spawnSleet(t));
      }
      if (p.hailGain > 0) {
        this.runPoisson("hail", 3.5 + p.hailGain * 14, now, horizon, (t) => this.spawnHailImpact(t));
      }
      if (p.condensationDripGain > 0) {
        this.runPoisson("condensation", 0.3 + p.condensationDripGain * 1.6, now, horizon, (t) =>
          this.spawnCondensationDrip(t),
        );
      }
      if (p.creakGain > 0) {
        this.runInterval("creak", now, horizon, (t) => this.spawnCreak(t));
      }
      if (p.foghornGain > 0) {
        this.runInterval("foghorn", now, horizon, (t) => this.spawnFoghorn(t));
      }
      if (p.stormRumbleGain > 0 && !this.sampleBuffers.has("thunder_distant")) {
        this.runInterval("stormRumble", now, horizon, (t) => this.spawnDistantRumble(t, p.windPanBias));
      }
      if (p.caveDripGain > 0) {
        this.runPoisson("cave", 0.25 + p.caveDripGain * 1.2, now, horizon, (t) => this.spawnDrop(t, "cave", g.caveGain));
      }
      if (p.birdGain > 0) {
        this.runInterval("bird", now, horizon, (t) => this.spawnBirdPhrase(t, p.dawnChorus));
      }
      if (p.gullGain > 0 && !this.sampleBuffers.has("gulls")) {
        this.runInterval("gull", now, horizon, (t) => this.spawnGull(t));
      }
      if (p.owlGain > 0) {
        this.runInterval("owl", now, horizon, (t) => this.spawnOwl(t));
      }
      if (p.frogGain > 0) {
        this.runInterval("frog", now, horizon, (t) => this.spawnFrog(t));
      }
      if (p.cricketGain > 0) {
        this.runCrickets(now, horizon);
      }
      if (p.microEventsEnabled) {
        this.runInterval("microEvent", now, horizon, (t) => this.scheduleMicroEvent(t, p));
      }
    } catch {
      // Never let a scheduling hiccup break the scheduler loop.
    }
  }

  /**
   * Living World sparse micro-events so long scenes breathe organically:
   * passing rain-splash vehicle, distant tavern glass clink, festival taiko pulse,
   * industrial steam vent hiss, starship soft bridge tone, or woodland wing-flutter.
   */
  private scheduleMicroEvent(t: number, p: SoundscapeProfile): number {
    const g = this.graph;
    if (!g || p.mixPreset === "asmr") return rand(18, 32);
    const ctx = g.ctx;
    try {
      if ((p.biome === "urban" || p.biome === "entertainment" || p.biome === "industrial") && p.rainWashGain > 0.1) {
        // Passing vehicle tire splash panning across wet street
        const src = ctx.createBufferSource();
        src.buffer = g.pink;
        const flt = ctx.createBiquadFilter();
        flt.type = "bandpass";
        flt.frequency.setValueAtTime(420, t);
        flt.frequency.exponentialRampToValueAtTime(1100, t + 1.1);
        flt.frequency.exponentialRampToValueAtTime(360, t + 2.3);
        flt.Q.value = 1.4;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.09, t + 1.05);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
        const dir = Math.random() < 0.5 ? -1 : 1;
        const pan = this.createPanner(-0.75 * dir);
        pan.pan?.linearRampToValueAtTime(0.75 * dir, t + 2.3);
        src.connect(flt);
        flt.connect(gain);
        gain.connect(pan.node);
        pan.node.connect(g.bus);
        src.start(t, Math.random() * 4);
        src.stop(t + 2.5);
        this.disposeOnEnd(src, [flt, gain, pan.node]);
      } else if (p.biome === "tavern" || p.biome === "market") {
        // Gentle ceramic/glass clink in warm interior or bazaar
        const freq = rand(2100, 3400);
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = freq;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.032, t + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
        const pan = this.createPanner(rand(-0.55, 0.55));
        osc.connect(gain);
        gain.connect(pan.node);
        pan.node.connect(g.nearBus);
        osc.start(t);
        osc.stop(t + 0.22);
        this.disposeOnEnd(osc, [gain, pan.node]);
      } else if (p.biome === "festival" && p.daylightFactor < 0.65) {
        // Distant warm festival taiko double-beat
        for (let b = 0; b < 2; b += 1) {
          const tb = t + b * 0.34;
          const osc = ctx.createOscillator();
          osc.type = "sine";
          osc.frequency.setValueAtTime(118, tb);
          osc.frequency.exponentialRampToValueAtTime(62, tb + 0.26);
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.0001, tb);
          gain.gain.linearRampToValueAtTime(0.085, tb + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.0001, tb + 0.32);
          const pan = this.createPanner(rand(-0.5, 0.5));
          osc.connect(gain);
          gain.connect(pan.node);
          pan.node.connect(g.wetBus);
          osc.start(tb);
          osc.stop(tb + 0.35);
          this.disposeOnEnd(osc, [gain, pan.node]);
        }
      } else if (p.biome === "industrial") {
        // Distant pressurized steam vent hiss
        const src = ctx.createBufferSource();
        src.buffer = g.white;
        const flt = ctx.createBiquadFilter();
        flt.type = "bandpass";
        flt.frequency.value = rand(1800, 3200);
        flt.Q.value = 1.8;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.055, t + 0.18);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.35);
        const pan = this.createPanner(rand(-0.65, 0.65));
        src.connect(flt);
        flt.connect(gain);
        gain.connect(pan.node);
        pan.node.connect(g.wetBus);
        src.start(t, Math.random());
        src.stop(t + 1.42);
        this.disposeOnEnd(src, [flt, gain, pan.node]);
      } else if (p.biome === "starship" || p.exposure === "space") {
        // Subtle calm sci-fi console / sonar harmonic ping
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = pick([523.25, 659.25, 783.99]);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.022, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
        const pan = this.createPanner(rand(-0.45, 0.45));
        osc.connect(gain);
        gain.connect(pan.node);
        pan.node.connect(g.nearBus);
        osc.start(t);
        osc.stop(t + 0.4);
        this.disposeOnEnd(osc, [gain, pan.node]);
      }
    } catch {
      // Ignore transient micro-event errors
    }
    return rand(15, 32);
  }

  /** Runs a periodic generator; `step` schedules at `t` and returns the wait until the next step. */
  private runInterval(key: GeneratorKey, now: number, horizon: number, step: (t: number) => number): void {
    let t = this.next[key];
    if (t < now - 0.5) t = now; // fell behind (tab throttled / resumed)
    let guard = 0;
    while (t < horizon && guard < 16) {
      t = Math.max(t, now) + step(Math.max(t, now));
      guard += 1;
    }
    this.next[key] = t;
  }

  /** Runs a random (Poisson) event stream at `rate` events per second. */
  private runPoisson(key: GeneratorKey, rate: number, now: number, horizon: number, spawn: (t: number) => void): void {
    let t = this.next[key];
    if (t < now - 0.25) t = now + poissonGap(rate);
    let guard = 0;
    while (t < horizon && guard < 48) {
      spawn(Math.max(t, now));
      t += poissonGap(rate);
      guard += 1;
    }
    this.next[key] = t;
  }

  private scheduleGust(t: number, p: SoundscapeProfile): number {
    const g = this.graph!;
    const gust = p.gustiness;
    // Lulls dip lower and surges climb higher as gustiness rises.
    const level = 1 - gust * 0.7 + Math.random() * gust * 0.95;
    const rise = rand(0.4, 2.6 - gust * 1.4);
    const tc = rise / 3;
    g.windGust.gain.setTargetAtTime(level, t, tc);
    g.whistleGust.gain.setTargetAtTime(clamp((level - 0.7) * 2.8, 0, 1.5), t, tc);
    g.gritGust.gain.setTargetAtTime(Math.pow(Math.max(level, 0.05), 1.6), t, tc);
    g.windFilter.frequency.setTargetAtTime(p.windCenterHz * (0.72 + level * 0.45), t, tc);
    g.whistleFilter.frequency.setTargetAtTime(p.windCenterHz * 3.2 * (0.8 + level * 0.45), t, tc * 1.5);
    const panTarget = clamp(p.windPanBias + rand(-0.42, 0.42), -0.82, 0.82);
    g.windPan?.setTargetAtTime(panTarget, t, rise);
    // Sandstorm / ash grit sweeps across the stereo field following the gust direction.
    if (g.gritPan && p.sandGritGain > 0) {
      const startPan = clamp(p.windPanBias - 0.35 + rand(-0.15, 0.15), -0.85, 0.85);
      const endPan = clamp(p.windPanBias + 0.35 + rand(-0.15, 0.15), -0.85, 0.85);
      g.gritPan.setTargetAtTime(startPan, t, tc * 0.6);
      g.gritPan.setTargetAtTime(endPan, t + rise * 0.55, rise * 0.8);
    }
    // Gust-coupled events: dry autumn leaf skittering & blossom wind chimes.
    if (p.autumnLeafGain > 0 && level > 0.62 && Math.random() < 0.75) {
      this.spawnAutumnLeaf(t + rise * 0.35, panTarget);
    }
    if (p.windChimeGain > 0 && level > 0.52 && Math.random() < 0.68) {
      this.spawnWindChime(t + rise * 0.3, level);
    }
    return rise * rand(0.8, 2) + (1 - gust) * 2;
  }

  private runCrickets(now: number, horizon: number): void {
    if (this.crickets.length === 0) {
      const count = 3;
      for (let index = 0; index < count; index += 1) {
        const period = rand(0.55, 1.2);
        this.crickets.push({
          pitch: rand(4100, 5200),
          pan: rand(-0.8, 0.8),
          period,
          pulses: 2 + Math.floor(Math.random() * 3),
          level: rand(0.35, 1),
          next: now + Math.random() * period,
          restUntil: 0,
        });
      }
    }

    for (const cricket of this.crickets) {
      if (cricket.next < now - 0.5) cricket.next = now + Math.random() * cricket.period;
      let guard = 0;
      while (cricket.next < horizon && guard < 4) {
        guard += 1;
        if (cricket.next < cricket.restUntil) {
          cricket.next = cricket.restUntil;
          continue;
        }
        this.spawnChirp(Math.max(cricket.next, now), cricket);
        cricket.next += cricket.period * rand(0.94, 1.06);
        // Crickets fall silent now and then, so the chorus thins and rebuilds.
        if (Math.random() < 0.035) cricket.restUntil = cricket.next + rand(2.5, 11);
      }
    }
  }

  // --------------------------------------------------------------------------
  // Event voices
  // --------------------------------------------------------------------------

  /** Subtle tactile occlusion / pressure sweep when crossing spatial thresholds. */
  private triggerExposureTransitionSweep(
    g: SoundscapeGraph,
    from: WeatherExposure,
    to: WeatherExposure,
    now: number,
  ): void {
    try {
      const ctx = g.ctx;
      const src = ctx.createBufferSource();
      src.buffer = g.pink;
      const filter = ctx.createBiquadFilter();
      filter.type = to === "underwater" ? "bandpass" : "lowpass";
      const startFreq = to === "underwater" ? 900 : from === "outdoor" ? 2200 : 320;
      const endFreq = to === "underwater" ? 180 : to === "outdoor" ? 2600 : 280;
      filter.frequency.setValueAtTime(startFreq, now);
      filter.frequency.exponentialRampToValueAtTime(endFreq, now + 0.42);
      filter.Q.value = to === "underwater" ? 2.2 : 0.9;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.075, now + 0.08);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);

      src.connect(filter);
      filter.connect(env);
      env.connect(g.nearBus);
      src.start(now, Math.random() * 2, 0.48);
      this.disposeOnEnd(src, [filter, env]);
    } catch {
      // Ignore transient audio sweep failures
    }
  }

  /** Crisp glassy/stony hailstone clatter burst for the hail phenomenon. */
  private spawnHailImpact(t: number): void {
    const g = this.graph!;
    const ctx = g.ctx;
    const freq = rand(1800, 5200);
    const pan = this.createPanner(rand(-0.85, 0.85));
    const src = ctx.createBufferSource();
    src.buffer = g.white;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = freq;
    bp.Q.value = rand(4.5, 9.0);
    const env = ctx.createGain();
    const peak = rand(0.05, 0.16);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peak, t + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, t + rand(0.022, 0.055));
    src.connect(bp);
    bp.connect(env);
    env.connect(pan.node);
    pan.node.connect(g.hailGain);
    src.start(t, Math.random() * 1.5, 0.065);
    this.disposeOnEnd(src, [bp, env, pan.node]);
  }

  /** Clustered rising underwater resonant bubble bloops. */
  private spawnBubbleCluster(t: number): void {
    const g = this.graph!;
    const ctx = g.ctx;
    const count = 1 + Math.floor(Math.random() * 3);
    const basePan = rand(-0.75, 0.75);
    for (let i = 0; i < count; i += 1) {
      const bt = t + i * rand(0.045, 0.12);
      const osc = ctx.createOscillator();
      osc.type = "sine";
      const f0 = rand(170, 440);
      const dur = rand(0.055, 0.14);
      osc.frequency.setValueAtTime(f0, bt);
      osc.frequency.exponentialRampToValueAtTime(f0 * rand(1.5, 2.2), bt + dur);
      const env = ctx.createGain();
      const peak = rand(0.028, 0.075);
      env.gain.setValueAtTime(0.0001, bt);
      env.gain.linearRampToValueAtTime(peak, bt + dur * 0.25);
      env.gain.exponentialRampToValueAtTime(0.0001, bt + dur);
      const pan = this.createPanner(clamp(basePan + rand(-0.14, 0.14), -0.9, 0.9));
      osc.connect(env);
      env.connect(pan.node);
      pan.node.connect(g.bubbleGain);
      osc.start(bt);
      osc.stop(bt + dur + 0.01);
      this.disposeOnEnd(osc, [env, pan.node]);
    }
  }

  /** Gentle woody grandfather/wall clock tick-tock for cozy study/library/manor rooms. */
  private spawnClockTick(t: number): number {
    const g = this.graph!;
    const ctx = g.ctx;
    this.clockTickParity = 1 - this.clockTickParity;
    const isTick = this.clockTickParity === 0;
    const src = ctx.createBufferSource();
    src.buffer = g.white;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = isTick ? 1680 : 1340;
    bp.Q.value = 8.5;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(isTick ? 0.08 : 0.064, t + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.026);
    const pan = this.createPanner(0.28);
    src.connect(bp);
    bp.connect(env);
    env.connect(pan.node);
    pan.node.connect(g.clockTickGain);
    src.start(t, Math.random() * 1.2, 0.032);
    this.disposeOnEnd(src, [bp, env, pan.node]);
    return 1.0;
  }

  private createPanner(pan: number): PanNode {
    return this.createPannerFor(this.graph!.ctx, pan);
  }

  private disposeOnEnd(source: AudioScheduledSourceNode, nodes: AudioNode[]): void {
    source.onended = () => {
      for (const node of [source, ...nodes]) {
        try {
          node.disconnect();
        } catch {
          // Already disconnected
        }
      }
    };
  }

  /** Short noise burst through a band-pass: the basic "impact" grain. */
  private spawnNoiseGrain(
    t: number,
    destination: AudioNode,
    options: { freq: number; q: number; peak: number; decay: number; pan: number },
  ): void {
    const ctx = this.graph!.ctx;
    const source = ctx.createBufferSource();
    source.buffer = this.graph!.white;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = options.freq;
    filter.Q.value = options.q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(options.peak, t + 0.0015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + options.decay);
    const panner = this.createPanner(options.pan);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(panner.node);
    panner.node.connect(destination);
    source.start(t, Math.random() * 1.5);
    source.stop(t + options.decay + 0.02);
    this.disposeOnEnd(source, [filter, gain, panner.node]);
  }

  /** Pitched water-drop "bloop": a sine whose pitch rises as the bubble resonates. */
  private spawnPlink(t: number, destination: AudioNode, f0: number, peak: number, decay: number, pan: number): void {
    const ctx = this.graph!.ctx;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f0 * rand(1.3, 1.9), t + decay * 0.6);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    const panner = this.createPanner(pan);
    osc.connect(gain);
    gain.connect(panner.node);
    panner.node.connect(destination);
    osc.start(t);
    osc.stop(t + decay + 0.02);
    this.disposeOnEnd(osc, [gain, panner.node]);
  }

  private spawnDrop(t: number, kind: "tick" | "plink" | "glass" | "cave", destination: AudioNode): void {
    switch (kind) {
      case "tick":
        // Soft, matte ground splat — broad band-pass and tiny decay so it never sounds like static clicks.
        this.spawnNoiseGrain(t, destination, {
          freq: rand(950, 3200),
          q: rand(0.65, 1.45),
          peak: rand(0.18, 0.55),
          decay: rand(0.004, 0.014),
          pan: rand(-0.9, 0.9),
        });
        return;
      case "glass":
        // Rain against a nearby windowpane: short muted thud/tap, never resonant enough to sound like a cave drip.
        this.spawnNoiseGrain(t, destination, {
          freq: rand(850, 2150),
          q: rand(0.8, 1.75),
          peak: rand(0.22, 0.68),
          decay: rand(0.004, 0.011),
          pan: rand(-0.7, 0.7),
        });
        return;
      case "plink":
        this.spawnPlink(t, destination, rand(780, 1850), rand(0.018, 0.055), rand(0.028, 0.06), rand(-0.85, 0.85));
        return;
      case "cave":
        // Mix shallow crystalline cave plinks with deeper echoing pool plops.
        if (Math.random() < 0.42) {
          this.spawnPlink(t, destination, rand(240, 480), rand(0.18, 0.42), rand(0.11, 0.22), rand(-0.82, 0.82));
        } else {
          this.spawnPlink(t, destination, rand(560, 1450), rand(0.14, 0.36), rand(0.075, 0.15), rand(-0.82, 0.82));
        }
        return;
    }
  }

  private spawnPop(t: number): void {
    const g = this.graph!;
    const ctx = g.ctx;
    const pan = rand(-0.55, 0.55);
    const kind = Math.random();

    if (kind < 0.35) {
      // Soft resin/sap hiss puff: gentle swell and decay, zero click.
      const dur = rand(0.06, 0.22);
      const attack = dur * 0.28;
      const source = ctx.createBufferSource();
      source.buffer = g.pink;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = rand(650, 1650);
      filter.Q.value = rand(0.7, 1.4);
      const gain = ctx.createGain();
      const peak = rand(0.08, 0.2);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(peak, t + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      const panner = this.createPanner(pan);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(panner.node);
      panner.node.connect(g.emberGain);
      source.start(t, Math.random() * 4);
      source.stop(t + dur + 0.02);
      this.disposeOnEnd(source, [filter, gain, panner.node]);
      return;
    }

    // Warm woody ember pop: low-mid body thud + damped woody resonance (never a bright white-noise tick).
    const big = kind > 0.82;
    this.spawnNoiseGrain(t, g.emberGain, {
      freq: big ? rand(320, 780) : rand(480, 1250),
      q: rand(1.1, 2.2),
      peak: big ? rand(0.32, 0.58) : rand(0.14, 0.32),
      decay: big ? rand(0.014, 0.032) : rand(0.007, 0.018),
      pan,
    });
    if (big && Math.random() < 0.5) {
      // Occasional soft secondary settle as the ember shifts.
      this.spawnNoiseGrain(t + rand(0.025, 0.07), g.emberGain, {
        freq: rand(420, 1100),
        q: rand(1.0, 1.8),
        peak: rand(0.1, 0.22),
        decay: rand(0.006, 0.015),
        pan: clamp(pan + rand(-0.1, 0.1), -0.7, 0.7),
      });
    }
  }

  private spawnSparkle(t: number, style: ShimmerStyle): void {
    const g = this.graph!;
    const ctx = g.ctx;
    const aurora = style === "aurora";
    const blossom = style === "blossoms";
    const meteor = style === "meteor-shower";
    const freq = pick(aurora ? AURORA_SPARKLE_NOTES : blossom ? BLOSSOM_SPARKLE_NOTES : FIREFLY_SPARKLE_NOTES);
    const attack = aurora ? rand(0.25, 0.7) : meteor ? rand(0.012, 0.03) : blossom ? rand(0.015, 0.045) : rand(0.003, 0.01);
    const decay = aurora ? rand(2.5, 4.5) : meteor ? rand(0.85, 1.8) : blossom ? rand(0.9, 2.1) : rand(0.5, 1.5);
    const peak = aurora ? rand(0.12, 0.28) : meteor ? rand(0.09, 0.19) : blossom ? rand(0.06, 0.15) : rand(0.08, 0.22);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(peak, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    const startPan = rand(-0.82, 0.82);
    const panner = this.createPanner(startPan);
    if (meteor && panner.pan) {
      panner.pan.setValueAtTime(startPan, t);
      panner.pan.linearRampToValueAtTime(clamp(startPan + rand(-0.45, 0.45), -0.9, 0.9), t + attack + decay);
    }
    gain.connect(panner.node);
    panner.node.connect(g.sparkleGain);

    const fundamental = ctx.createOscillator();
    fundamental.type = "sine";
    if (meteor) {
      fundamental.frequency.setValueAtTime(freq * 1.12, t);
      fundamental.frequency.exponentialRampToValueAtTime(freq * 0.88, t + attack + decay);
    } else {
      fundamental.frequency.value = freq;
    }
    fundamental.detune.value = rand(-6, 6);
    // Inharmonic upper partial gives a small glassy bell character.
    const partial = ctx.createOscillator();
    partial.type = "sine";
    partial.frequency.value = freq * (aurora ? 2.0 : meteor ? 3.0 : 2.76);
    const partialGain = ctx.createGain();
    partialGain.gain.value = aurora ? 0.18 : meteor ? 0.16 : 0.3;
    fundamental.connect(gain);
    partial.connect(partialGain);
    partialGain.connect(gain);

    const end = t + attack + decay + 0.05;
    fundamental.start(t);
    partial.start(t);
    fundamental.stop(end);
    partial.stop(end);
    this.disposeOnEnd(partial, [partialGain]);
    this.disposeOnEnd(fundamental, [gain, panner.node]);
  }

  private spawnChirp(t: number, cricket: CricketVoice): void {
    const g = this.graph!;
    const ctx = g.ctx;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = cricket.pitch * rand(0.995, 1.005);
    const gain = ctx.createGain();
    const peak = 0.22 * cricket.level;
    const spacing = 0.032;
    gain.gain.setValueAtTime(0, t);
    for (let pulse = 0; pulse < cricket.pulses; pulse += 1) {
      const start = t + pulse * spacing;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.004);
      gain.gain.linearRampToValueAtTime(0, start + 0.017);
    }
    const panner = this.createPanner(cricket.pan);
    osc.connect(gain);
    gain.connect(panner.node);
    panner.node.connect(g.cricketGain);
    osc.start(t);
    osc.stop(t + cricket.pulses * spacing + 0.03);
    this.disposeOnEnd(osc, [gain, panner.node]);
  }

  /** Schedules one bird phrase and returns the wait until the next one. */
  private spawnBirdPhrase(t: number, dawnChorus = false): number {
    const g = this.graph!;
    const ctx = g.ctx;
    const distance = rand(0.35, 1);
    const panner = this.createPanner(rand(-0.8, 0.8));
    panner.node.connect(g.birdGain);

    const species = Math.random();
    let notes: number;
    let base: number;
    let noteDuration: () => number;
    let gap: () => number;
    let glide: (f0: number) => number;
    if (species < 0.45) {
      // Warbler: quick tumbling run of notes.
      notes = 4 + Math.floor(Math.random() * 6);
      base = rand(2800, 4600);
      noteDuration = () => rand(0.04, 0.09);
      gap = () => rand(0.02, 0.05);
      glide = (f0) => f0 * rand(0.7, 1.4);
    } else if (species < 0.8) {
      // Whistler: a few long, sliding tones.
      notes = 2 + Math.floor(Math.random() * 2);
      base = rand(1700, 2600);
      noteDuration = () => rand(0.18, 0.35);
      gap = () => rand(0.08, 0.16);
      const direction = Math.random() < 0.5 ? 1.25 : 0.8;
      glide = (f0) => f0 * direction;
    } else {
      // Chip calls: short bright clicks.
      notes = 1 + Math.floor(Math.random() * 3);
      base = rand(4500, 6000);
      noteDuration = () => rand(0.015, 0.03);
      gap = () => rand(0.08, 0.2);
      glide = (f0) => f0 * 0.75;
    }

    let at = t;
    let lastOsc: OscillatorNode | null = null;
    for (let index = 0; index < notes; index += 1) {
      const duration = noteDuration();
      const f0 = base * rand(0.85, 1.15);
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f0, at);
      osc.frequency.exponentialRampToValueAtTime(glide(f0), at + duration);
      const gain = ctx.createGain();
      const peak = 0.16 * distance;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(peak, at + Math.min(0.012, duration * 0.3));
      gain.gain.setValueAtTime(peak, at + duration * 0.7);
      gain.gain.linearRampToValueAtTime(0, at + duration);
      osc.connect(gain);
      gain.connect(panner.node);
      osc.start(at);
      osc.stop(at + duration + 0.01);
      this.disposeOnEnd(osc, [gain]);
      lastOsc = osc;
      at += duration + gap();
    }
    if (lastOsc) {
      const previous = lastOsc.onended;
      lastOsc.onended = (event) => {
        if (typeof previous === "function") previous.call(lastOsc!, event);
        try {
          panner.node.disconnect();
        } catch {
          // Already disconnected
        }
      };
    }
    // Dawn chorus brings livelier, gently overlapping song phrases.
    return dawnChorus ? rand(0.65, 2.4) : at - t + rand(1.8, 8);
  }

  /** Sharp glassy sleet / ice-pellet tap in heavy or windy snow. */
  private spawnSleet(t: number): void {
    this.spawnNoiseGrain(t, this.graph!.sleetGain, {
      freq: rand(3800, 6400),
      q: rand(2.2, 4.2),
      peak: rand(0.12, 0.36),
      decay: rand(0.0025, 0.0065),
      pan: rand(-0.88, 0.88),
    });
  }

  /** Soft, mellow condensation drip from leaves or eaves during fog. */
  private spawnCondensationDrip(t: number): void {
    this.spawnPlink(t, this.graph!.condensationGain, rand(420, 820), rand(0.06, 0.16), rand(0.045, 0.09), rand(-0.8, 0.8));
  }

  /** Brief cluster of dry autumn leaves skittering across the ground on a wind gust. */
  private spawnAutumnLeaf(t: number, basePan: number): void {
    const count = 3 + Math.floor(Math.random() * 4);
    let at = t;
    for (let i = 0; i < count; i += 1) {
      this.spawnNoiseGrain(at, this.graph!.autumnLeafGain, {
        freq: rand(2400, 5200),
        q: rand(1.2, 2.6),
        peak: rand(0.08, 0.22),
        decay: rand(0.016, 0.042),
        pan: clamp(basePan + (i - count * 0.5) * 0.09 + rand(-0.1, 0.1), -0.9, 0.9),
      });
      at += rand(0.045, 0.14);
    }
  }

  /** Wind-driven pentatonic glass/bamboo chimes for blossom scenes. */
  private spawnWindChime(t: number, gustLevel: number): void {
    const g = this.graph!;
    const ctx = g.ctx;
    const count = Math.min(4, 2 + Math.floor(gustLevel * 2));
    let at = t;
    for (let i = 0; i < count; i += 1) {
      const freq = pick(BLOSSOM_SPARKLE_NOTES) * (Math.random() < 0.35 ? 2 : 1);
      const decay = rand(0.9, 2.2);
      const peak = rand(0.05, 0.14) * clamp(gustLevel, 0.5, 1.2);
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      osc.detune.value = rand(-5, 5);
      const overtone = ctx.createOscillator();
      overtone.type = "sine";
      overtone.frequency.value = freq * 2.756;
      const overGain = ctx.createGain();
      overGain.gain.value = 0.24;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(peak, at + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + decay);
      const panner = this.createPanner(rand(-0.7, 0.7));
      osc.connect(gain);
      overtone.connect(overGain);
      overGain.connect(gain);
      gain.connect(panner.node);
      panner.node.connect(g.windChimeGain);
      osc.start(at);
      overtone.start(at);
      osc.stop(at + decay + 0.04);
      overtone.stop(at + decay + 0.04);
      this.disposeOnEnd(overtone, [overGain]);
      this.disposeOnEnd(osc, [gain, panner.node]);
      at += rand(0.08, 0.24);
    }
  }

  /** Subtle timber/shutter/branch stress creak during indoor storms or cold winter winds. */
  private spawnCreak(t: number): number {
    const g = this.graph!;
    const ctx = g.ctx;
    const dur = rand(0.32, 0.82);
    const f0 = rand(155, 310);
    const source = ctx.createBufferSource();
    source.buffer = g.brown;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(f0, t);
    filter.frequency.exponentialRampToValueAtTime(f0 * rand(0.68, 1.38), t + dur);
    filter.Q.value = rand(8, 15);
    const gain = ctx.createGain();
    const peak = rand(0.14, 0.28);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(peak, t + dur * 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const panner = this.createPanner(rand(-0.75, 0.75));
    source.connect(filter);
    filter.connect(gain);
    gain.connect(panner.node);
    panner.node.connect(g.creakGain);
    source.start(t, Math.random() * 5);
    source.stop(t + dur + 0.04);
    this.disposeOnEnd(source, [filter, gain, panner.node]);
    return dur + rand(6.5, 19);
  }

  /** Distant coastal seabird gull cry (soft, far-off, reverberant). */
  private spawnGull(t: number): number {
    const g = this.graph!;
    const ctx = g.ctx;
    const cries = 1 + (Math.random() < 0.5 ? 1 : 0);
    const panner = this.createPanner(rand(-0.8, 0.8));
    panner.node.connect(g.gullGain);
    let at = t;
    let lastOsc: OscillatorNode | null = null;
    for (let i = 0; i < cries; i += 1) {
      const dur = rand(0.36, 0.58);
      const base = rand(1350, 1750);
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(base, at);
      osc.frequency.exponentialRampToValueAtTime(base * 1.24, at + dur * 0.35);
      osc.frequency.exponentialRampToValueAtTime(base * 0.72, at + dur);
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = base * 1.1;
      filter.Q.value = 1.6;
      const gain = ctx.createGain();
      const peak = rand(0.055, 0.11);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(peak, at + dur * 0.18);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(panner.node);
      osc.start(at);
      osc.stop(at + dur + 0.03);
      this.disposeOnEnd(osc, [filter, gain]);
      lastOsc = osc;
      at += dur + rand(0.18, 0.42);
    }
    if (lastOsc) {
      const prev = lastOsc.onended;
      lastOsc.onended = (ev) => {
        if (typeof prev === "function") prev.call(lastOsc!, ev);
        try {
          panner.node.disconnect();
        } catch {
          // Already disconnected
        }
      };
    }
    return at - t + rand(7, 22);
  }

  /** Rare distant coastal harbor foghorn during foggy scenes. */
  private spawnFoghorn(t: number): number {
    const g = this.graph!;
    const ctx = g.ctx;
    const sample = this.sampleBuffers.get("foghorn");
    if (sample) {
      const rate = rand(0.95, 1.05);
      const dur = sample.duration / rate;
      const source = ctx.createBufferSource();
      source.buffer = sample;
      source.playbackRate.value = rate;
      const gain = ctx.createGain();
      gain.gain.value = rand(0.55, 0.85);
      const panner = this.createPanner(rand(-0.65, 0.65));
      source.connect(gain);
      gain.connect(panner.node);
      panner.node.connect(g.foghornGain);
      source.start(t);
      source.stop(t + dur + 0.08);
      this.disposeOnEnd(source, [gain, panner.node]);
      return dur + rand(18, 38);
    }

    const dur = rand(2.1, 3.1);
    const fundamental = rand(82, 106);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 340;
    filter.Q.value = 1.2;
    const gain = ctx.createGain();
    const peak = rand(0.12, 0.22);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.38);
    gain.gain.setValueAtTime(peak * 0.92, t + dur * 0.68);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const panner = this.createPanner(rand(-0.65, 0.65));
    filter.connect(gain);
    gain.connect(panner.node);
    panner.node.connect(g.foghornGain);

    const partials = [
      { mult: 1, amp: 0.72 },
      { mult: 2, amp: 0.34 },
      { mult: 3, amp: 0.16 },
    ];
    let lastOsc: OscillatorNode | null = null;
    for (const part of partials) {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(fundamental * part.mult, t);
      osc.frequency.linearRampToValueAtTime(fundamental * part.mult * 0.985, t + dur);
      const pGain = ctx.createGain();
      pGain.gain.value = part.amp;
      osc.connect(pGain);
      pGain.connect(filter);
      osc.start(t);
      osc.stop(t + dur + 0.06);
      this.disposeOnEnd(osc, [pGain]);
      lastOsc = osc;
    }
    if (lastOsc) {
      const prev = lastOsc.onended;
      lastOsc.onended = (ev) => {
        if (typeof prev === "function") prev.call(lastOsc!, ev);
        for (const node of [filter, gain, panner.node]) {
          try {
            node.disconnect();
          } catch {
            // Already disconnected
          }
        }
      };
    }
    return dur + rand(18, 38);
  }

  /** Distant nocturnal owl hoot ("hoo... hoo-hoo") with soft flute timbre. */
  private spawnOwl(t: number): number {
    const g = this.graph!;
    const ctx = g.ctx;
    const base = rand(365, 455);
    const panner = this.createPanner(rand(-0.78, 0.78));
    panner.node.connect(g.owlGain);
    const pattern = Math.random() < 0.55
      ? [
          { delay: 0, dur: 0.34, pitch: 1.04 },
          { delay: 0.62, dur: 0.18, pitch: 1.0 },
          { delay: 0.88, dur: 0.44, pitch: 0.94 },
        ]
      : [
          { delay: 0, dur: 0.38, pitch: 1.02 },
          { delay: 0.68, dur: 0.46, pitch: 0.92 },
        ];
    let lastOsc: OscillatorNode | null = null;
    let endAt = t;
    for (const hoot of pattern) {
      const at = t + hoot.delay;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(base * hoot.pitch, at);
      osc.frequency.exponentialRampToValueAtTime(base * hoot.pitch * 0.91, at + hoot.dur);
      const gain = ctx.createGain();
      const peak = rand(0.09, 0.16);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(peak, at + hoot.dur * 0.24);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + hoot.dur);
      osc.connect(gain);
      gain.connect(panner.node);
      osc.start(at);
      osc.stop(at + hoot.dur + 0.04);
      this.disposeOnEnd(osc, [gain]);
      lastOsc = osc;
      endAt = Math.max(endAt, at + hoot.dur);
    }
    if (lastOsc) {
      const prev = lastOsc.onended;
      lastOsc.onended = (ev) => {
        if (typeof prev === "function") prev.call(lastOsc!, ev);
        try {
          panner.node.disconnect();
        } catch {
          // Already disconnected
        }
      };
    }
    return endAt - t + rand(10, 26);
  }

  /** Warm spring/summer nocturnal marsh frog croak or peeper chirp. */
  private spawnFrog(t: number): number {
    const g = this.graph!;
    const ctx = g.ctx;
    const isPeeper = Math.random() < 0.55;
    const panner = this.createPanner(rand(-0.82, 0.82));
    panner.node.connect(g.frogGain);

    if (isPeeper) {
      const dur = rand(0.075, 0.125);
      const f0 = rand(1850, 2350);
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.12, t + dur);
      const gain = ctx.createGain();
      const peak = rand(0.055, 0.11);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(peak, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(panner.node);
      osc.start(t);
      osc.stop(t + dur + 0.02);
      this.disposeOnEnd(osc, [gain, panner.node]);
      return dur + rand(0.85, 3.4);
    }

    // Resonant low marsh frog double-croak.
    const pulses = 2;
    const base = rand(210, 320);
    let at = t;
    let lastOsc: OscillatorNode | null = null;
    for (let i = 0; i < pulses; i += 1) {
      const dur = rand(0.14, 0.24);
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(base, at);
      osc.frequency.exponentialRampToValueAtTime(base * 0.84, at + dur);
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = base * 2.2;
      filter.Q.value = 3.5;
      const gain = ctx.createGain();
      const peak = rand(0.09, 0.16);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(peak, at + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(panner.node);
      osc.start(at);
      osc.stop(at + dur + 0.03);
      this.disposeOnEnd(osc, [filter, gain]);
      lastOsc = osc;
      at += dur + rand(0.14, 0.28);
    }
    if (lastOsc) {
      const prev = lastOsc.onended;
      lastOsc.onended = (ev) => {
        if (typeof prev === "function") prev.call(lastOsc!, ev);
        try {
          panner.node.disconnect();
        } catch {
          // Already disconnected
        }
      };
    }
    return at - t + rand(2.6, 7.5);
  }

  /** Subtle distant rolling thunder swell between visible lightning strikes. */
  private spawnDistantRumble(t: number, windPanBias: number): number {
    const g = this.graph!;
    const ctx = g.ctx;
    const dur = rand(2.8, 5.2);
    const source = ctx.createBufferSource();
    source.buffer = g.brown;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(rand(85, 135), t);
    filter.frequency.exponentialRampToValueAtTime(48, t + dur);
    const gain = ctx.createGain();
    const peak = rand(0.18, 0.36);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(peak, t + dur * 0.34);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const startPan = clamp(windPanBias + rand(-0.45, 0.45), -0.82, 0.82);
    const panner = this.createPanner(startPan);
    if (panner.pan) {
      panner.pan.setValueAtTime(startPan, t);
      panner.pan.linearRampToValueAtTime(clamp(startPan + windPanBias * 0.5 + rand(-0.25, 0.25), -0.85, 0.85), t + dur);
    }
    source.connect(filter);
    filter.connect(gain);
    gain.connect(panner.node);
    panner.node.connect(g.stormRumbleGain);
    source.start(t, Math.random() * 4);
    source.stop(t + dur + 0.08);
    this.disposeOnEnd(source, [filter, gain, panner.node]);
    return dur + rand(6, 16);
  }

  // --------------------------------------------------------------------------
  // Graph construction
  // --------------------------------------------------------------------------

  private syncReverbActive(g: SoundscapeGraph, active: boolean, space: SoundscapeAcousticSpace): void {
    const spaceDurations: Record<SoundscapeAcousticSpace, number> = {
      "cozy-room": 0.45,
      "open-air": 1.35,
      "alley-plaza": 1.1,
      "metal-hull": 0.82,
      cavern: 2.15,
      "hall-cathedral": 2.75,
    };
    const getConvolver = (target: SoundscapeAcousticSpace): ConvolverNode => {
      const existing = g.spaceConvolvers[target];
      if (existing) return existing;
      const conv = g.ctx.createConvolver();
      conv.normalize = false;
      conv.buffer = createImpulseResponse(g.ctx, spaceDurations[target] ?? 1.2, target);
      conv.connect(g.reverbReturn);
      g.spaceConvolvers[target] = conv;
      return conv;
    };

    if (active) {
      if (g.reverbStopTimer !== null) {
        window.clearTimeout(g.reverbStopTimer);
        g.reverbStopTimer = null;
      }
      if (g.activeAcousticSpace !== space) {
        if (g.activeAcousticSpace !== null) {
          const prev = g.spaceConvolvers[g.activeAcousticSpace];
          if (prev) {
            try {
              g.reverbSend.disconnect(prev);
            } catch {
              // Already disconnected
            }
          }
        }
        g.reverbSend.connect(getConvolver(space));
        g.activeAcousticSpace = space;
      }
      return;
    }

    if (g.activeAcousticSpace !== null && g.reverbStopTimer === null) {
      g.reverbStopTimer = window.setTimeout(() => {
        g.reverbStopTimer = null;
        if (this.destroyed || !this.graph || this.graph !== g) return;
        if ((this.lastProfile?.reverbWet ?? 0) > 0.001) return;
        const current = g.activeAcousticSpace ? g.spaceConvolvers[g.activeAcousticSpace] : null;
        if (current) {
          try {
            g.reverbSend.disconnect(current);
          } catch {
            // Already disconnected
          }
        }
        g.activeAcousticSpace = null;
      }, BRANCH_IDLE_STOP_MS);
    }
  }

  private stopBranchNow(branch: LoopBranch): void {
    if (branch.stopTimer !== null) {
      window.clearTimeout(branch.stopTimer);
      branch.stopTimer = null;
    }
    for (const source of branch.sources) {
      try {
        source.stop();
        source.disconnect();
      } catch {
        // Already stopped
      }
    }
    for (const node of branch.nodes) {
      try {
        node.disconnect();
      } catch {
        // Already disconnected
      }
    }
    branch.sources = [];
    branch.nodes = [];
    branch.active = false;
  }

  private syncBranchActive(g: SoundscapeGraph, key: BranchKey, active: boolean): void {
    const branch = g.branches[key];
    if (active) {
      if (branch.stopTimer !== null) {
        window.clearTimeout(branch.stopTimer);
        branch.stopTimer = null;
      }
      if (!branch.active) {
        this.startBranch(g, key);
      }
      return;
    }

    if (branch.active && branch.stopTimer === null) {
      branch.stopTimer = window.setTimeout(() => {
        branch.stopTimer = null;
        if (this.destroyed || this.graph !== g) return;
        this.stopBranchNow(branch);
        if (key === "pad") g.padVoices = [];
      }, BRANCH_IDLE_STOP_MS);
    }
  }

  private startBranch(g: SoundscapeGraph, key: BranchKey): void {
    const branch = g.branches[key];
    const audio = g.ctx;
    const startLoop = (buffer: AudioBuffer, rate: number, destination: AudioNode): void => {
      const source = audio.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.playbackRate.value = rate;
      source.connect(destination);
      source.start(0, Math.random() * (buffer.duration || 1));
      branch.sources.push(source);
    };

    const startSampleLoop = (buffer: AudioBuffer, destination: AudioNode): void => {
      const source = audio.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      // Trim ~30ms MP3 encoder padding at loop boundaries for click-free seamless looping.
      if (buffer.duration > 1) {
        source.loopStart = 0.03;
        source.loopEnd = Math.max(0.5, buffer.duration - 0.03);
      }
      source.connect(destination);
      const span = Math.max(0.1, (source.loopEnd || buffer.duration || 1) - (source.loopStart || 0));
      source.start(0, (source.loopStart || 0) + Math.random() * span);
      branch.sources.push(source);
    };

    switch (key) {
      case "rainWash": {
        const rainLightSample = this.sampleBuffers.get("rain_light");
        const rainHeavySample = this.sampleBuffers.get("rain_heavy");
        if (rainLightSample || rainHeavySample) {
          if (rainLightSample) startSampleLoop(rainLightSample, g.rainSampleLightGain);
          if (rainHeavySample) startSampleLoop(rainHeavySample, g.rainSampleHeavyGain);
        } else {
          startLoop(g.pink, 1, g.rainWashFilter);
          startLoop(g.brown, 1.05, g.rainLowFilter);
          startLoop(g.pink, 0.93, g.rainHighFilter);
        }
        break;
      }
      case "rainPatter":
        if (!g.rainLight) g.rainLight = createRainTextureBuffer(audio, 6.7, 260);
        if (!g.rainDense) g.rainDense = createRainTextureBuffer(audio, 5.9, 1350);
        startLoop(g.rainLight, 1, g.patterLightGain);
        startLoop(g.rainDense, 1, g.patterDenseGain);
        break;
      case "rainWindow": {
        const rainWindowSample = this.sampleBuffers.get("rain_window");
        if (rainWindowSample) {
          startSampleLoop(rainWindowSample, g.rainWindowFilter);
        }
        break;
      }
      case "shelteredRoof":
        startLoop(g.brown, 0.92, g.shelteredRoofBodyFilter);
        startLoop(g.pink, 1.04, g.shelteredRoofRunoffFilter);
        break;
      case "wind": {
        const galeSample = this.sampleBuffers.get("wind_gale");
        if (galeSample && ((this.lastProfile?.windGain ?? 0) > 0.28 || this.lastProfile?.biome === "alpine")) {
          startSampleLoop(galeSample, g.windFilter);
        } else {
          startLoop(g.brown, 1, g.windFilter);
        }
        break;
      }
      case "whistle":
        startLoop(g.pink, 1.07, g.whistleFilter);
        break;
      case "grit":
        startLoop(g.pink, 1.13, g.gritFilter);
        break;
      case "surf": {
        const surfSample = this.sampleBuffers.get("coastal_surf");
        if (surfSample) {
          startSampleLoop(surfSample, g.surfSampleWarmth);
        } else {
          startLoop(g.brown, 0.78, g.surfBodyFilter);
          startLoop(g.pink, 0.91, g.surfFoamFilter);
        }
        break;
      }
      case "brook": {
        const brookSample = this.sampleBuffers.get("brook");
        if (brookSample) {
          startSampleLoop(brookSample, g.brookSampleWarmth);
        } else {
          startLoop(g.pink, 1.03, g.brookFilter);
          startLoop(g.pink, 1.19, g.brookSparkleFilter);
        }
        break;
      }
      case "gulls": {
        const gullsSample = this.sampleBuffers.get("gulls");
        if (gullsSample) {
          startSampleLoop(gullsSample, g.gullGain);
        }
        break;
      }
      case "cicada":
        startLoop(g.pink, 1.21, g.cicadaFilter);
        break;
      case "deepRumble":
        startLoop(g.brown, 0.62, g.deepRumbleFilter);
        break;
      case "air":
        startLoop(g.pink, 0.81, g.airFilter);
        break;
      case "ember": {
        const hearthSample = this.sampleBuffers.get("hearth");
        if (hearthSample) {
          startSampleLoop(hearthSample, g.emberSampleWarmth);
        } else {
          if (!g.fireBed) g.fireBed = createFireBedBuffer(audio, 7.3);
          startLoop(g.brown, 0.88, g.emberLowFilter);
          startLoop(g.pink, 0.94, g.emberMidFilter);
          startLoop(g.fireBed, 0.96, g.emberBedFilter);
        }
        break;
      }
      case "pad": {
        const voices: PadVoice[] = PAD_FREQUENCIES.map((frequency, index) => {
          const osc = audio.createOscillator();
          osc.type = index === 0 ? "triangle" : "sine";
          osc.frequency.value = frequency;
          const gain = audio.createGain();
          gain.gain.value = 0.15;
          osc.connect(gain);
          gain.connect(g.padFilter);
          osc.start(0);
          branch.sources.push(osc);
          branch.nodes.push(gain);
          return { osc, gain };
        });
        g.padVoices = voices;
        break;
      }
      case "underwater": {
        const uwSample = this.sampleBuffers.get("underwater_current");
        if (uwSample) {
          startSampleLoop(uwSample, g.underwaterGain);
        } else {
          startLoop(g.brown, 0.72, g.underwaterFilter);
        }
        break;
      }
      case "vehicle": {
        const trainSample = this.sampleBuffers.get("train_cabin");
        if (trainSample && this.lastProfile?.vehicleKind === "train") {
          startSampleLoop(trainSample, g.vehicleGain);
        } else {
          startLoop(g.brown, 0.86, g.vehicleFilter);
        }
        break;
      }
      case "urban":
        startLoop(g.brown, 0.74, g.urbanFilter);
        startLoop(g.pink, 0.88, g.urbanFilter);
        break;
      case "festivalCrowd": {
        const s = this.sampleBuffers.get("festival_crowd");
        if (s) startSampleLoop(s, g.festivalCrowdGain);
        else startLoop(g.pink, 0.92, g.festivalCrowdFilter);
        break;
      }
      case "nightlifePulse": {
        const s = this.sampleBuffers.get("nightlife_pulse");
        if (s) startSampleLoop(s, g.nightlifePulseFilter);
        else startLoop(g.brown, 0.78, g.nightlifePulseFilter);
        break;
      }
      case "tavern": {
        const s = this.sampleBuffers.get("tavern_ambience");
        if (s) startSampleLoop(s, g.tavernGain);
        else startLoop(g.pink, 0.85, g.tavernFilter);
        break;
      }
      case "market": {
        const s = this.sampleBuffers.get("market_plaza");
        if (s) startSampleLoop(s, g.marketGain);
        else startLoop(g.pink, 0.96, g.marketFilter);
        break;
      }
      case "starshipHull": {
        const s = this.sampleBuffers.get("starship_hull");
        if (s) startSampleLoop(s, g.starshipHullGain);
        else startLoop(g.brown, 0.62, g.starshipHullFilter);
        break;
      }
      case "swamp": {
        const s = this.sampleBuffers.get("swamp_night");
        if (s) startSampleLoop(s, g.swampGain);
        else startLoop(g.pink, 0.82, g.swampFilter);
        break;
      }
      case "cathedralDraft": {
        const s = this.sampleBuffers.get("cathedral_draft");
        if (s) startSampleLoop(s, g.cathedralDraftGain);
        else startLoop(g.brown, 0.68, g.cathedralDraftFilter);
        break;
      }
      case "industrialHum": {
        const s = this.sampleBuffers.get("industrial_hum");
        if (s) startSampleLoop(s, g.industrialHumGain);
        else startLoop(g.brown, 0.74, g.industrialHumFilter);
        break;
      }
      case "nightMeadow": {
        const meadowSample = this.sampleBuffers.get("night_meadow");
        if (meadowSample) {
          startSampleLoop(meadowSample, g.nightMeadowGain);
        }
        break;
      }
      case "thunderDistant": {
        const thunderSample = this.sampleBuffers.get("thunder_distant");
        if (thunderSample) {
          startSampleLoop(thunderSample, g.thunderDistantGain);
        }
        break;
      }
      case "eclipseDrone": {
        const freqs = [65.41, 98.0, 130.81];
        for (const f of freqs) {
          const osc = audio.createOscillator();
          osc.type = "sine";
          osc.frequency.value = f;
          const gain = audio.createGain();
          gain.gain.value = 0.22;
          osc.connect(gain);
          gain.connect(g.eclipseDroneFilter);
          osc.start(0);
          branch.sources.push(osc);
          branch.nodes.push(gain);
        }
        break;
      }
      case "customTrack": {
        if (this.customTrackBuffers[0]) {
          startSampleLoop(this.customTrackBuffers[0], g.customTrackGains[0]);
        }
        break;
      }
      case "customTrack1": {
        if (this.customTrackBuffers[1]) {
          startSampleLoop(this.customTrackBuffers[1], g.customTrackGains[1]);
        }
        break;
      }
      case "customTrack2": {
        if (this.customTrackBuffers[2]) {
          startSampleLoop(this.customTrackBuffers[2], g.customTrackGains[2]);
        }
        break;
      }
    }
    branch.active = true;
  }

  private ensureGraph(): boolean {
    if (this.graph) return true;
    const Ctor = resolveAudioContextConstructor();
    if (!Ctor) return false;

    let ctx: AudioContext | null = null;
    try {
      ctx = new Ctor();
      const audio = ctx;

      // Distinct, non-multiple loop lengths so beds never phase-align audibly.
      // Heavy granular textures (`rainLight`, `rainDense`, `fireBed`) and convolution
      // IRs (`roomConvolver`, `wideConvolver`) are built lazily only when needed.
      const pink = createNoiseBuffer(audio, 11.3, "pink");
      const brown = createNoiseBuffer(audio, 9.7, "brown");
      const white = createNoiseBuffer(audio, 2.5, "white", 1);

      const gainNode = (value = 0): GainNode => {
        const node = audio.createGain();
        node.gain.value = value;
        return node;
      };
      const filterNode = (type: BiquadFilterType, frequency: number, q = 0.707): BiquadFilterNode => {
        const node = audio.createBiquadFilter();
        node.type = type;
        node.frequency.value = frequency;
        node.Q.value = q;
        return node;
      };
      const chain = (...nodes: AudioNode[]): void => {
        for (let index = 0; index < nodes.length - 1; index += 1) nodes[index]!.connect(nodes[index + 1]!);
      };

      // ---- Master / spatial section ----
      const master = gainNode(0);
      const duckGain = gainNode(1);
      const masterWarmth = filterNode("highshelf", 2600, 0.7);
      masterWarmth.gain.value = -4.5;
      const compressor = audio.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 10;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.3;
      chain(master, duckGain, masterWarmth, compressor, audio.destination);

      const occlusion = filterNode("lowpass", 16000, 0.5);
      const wetOcclusion = filterNode("lowpass", 16000, 0.5);
      const reverbSend = gainNode(1);
      const reverbReturn = gainNode(0.12);
      reverbReturn.connect(master);

      const bus = gainNode(1);
      const wetBus = gainNode(1);
      const nearBus = gainNode(1);
      const wetBoost = gainNode(2.5);
      bus.connect(occlusion);
      wetBus.connect(occlusion);
      wetBus.connect(wetOcclusion);
      occlusion.connect(master);
      occlusion.connect(reverbSend);
      chain(wetOcclusion, wetBoost, reverbSend);
      nearBus.connect(master);
      nearBus.connect(reverbSend);

      // ---- Rain: sampled light/heavy crossfade (with procedural fallback), under one slow "swell" ----
      const rainGain = gainNode(0);
      const rainSwell = gainNode(1);
      const rainSampleLightGain = gainNode(1);
      const rainSampleHeavyGain = gainNode(0);
      const rainWashFilter = filterNode("bandpass", 1350, 0.55);
      const rainLowFilter = filterNode("lowpass", 520);
      const rainHighFilter = filterNode("highpass", 4800);
      chain(rainSampleLightGain, rainSwell);
      chain(rainSampleHeavyGain, rainSwell);
      chain(rainWashFilter, rainSwell);
      chain(rainLowFilter, gainNode(0.55), rainSwell);
      chain(rainHighFilter, gainNode(0.22), rainSwell);
      chain(rainSwell, rainGain, bus);

      // Dedicated indoor / sheltered rain-on-window sample bed (bypasses exterior wall occlusion).
      const rainWindowGain = gainNode(0);
      const rainWindowFilter = filterNode("lowpass", 6500, 0.65);
      chain(rainWindowFilter, rainWindowGain, nearBus);

      // Ground rain texture: two lazily pre-rendered micro-impact beds
      // crossfaded by `rainDensity`, plus soft discrete foreground droplets.
      const patterGain = gainNode(0);
      const patterLightGain = gainNode(1);
      const patterDenseGain = gainNode(0);
      const patterFilter = filterNode("bandpass", 1950, 0.65);
      patterLightGain.connect(patterFilter);
      patterDenseGain.connect(patterFilter);
      chain(patterFilter, patterGain, bus);

      // Sheltered overhead roof / awning resonance (near space).
      const shelteredRoofGain = gainNode(0);
      const shelteredRoofBodyFilter = filterNode("bandpass", 340, 1.8);
      const shelteredRoofRunoffFilter = filterNode("bandpass", 1250, 1.1);
      chain(shelteredRoofBodyFilter, shelteredRoofGain);
      chain(shelteredRoofRunoffFilter, gainNode(0.45), shelteredRoofGain);
      shelteredRoofGain.connect(nearBus);

      const dropsGain = gainNode(0);
      dropsGain.connect(bus);
      const glassDropsGain = gainNode(0);
      // Indoor windowpane taps stay dry (`master` only, not `reverbSend`) so they don't echo like cave drips.
      chain(glassDropsGain, filterNode("lowpass", 2200), master);

      // ---- Wind: gusting body, whistle, and directional sand grit ----
      const windGain = gainNode(0);
      const windGust = gainNode(1);
      const windFilter = filterNode("bandpass", 220, 1.4);
      const windPanNode = this.createPannerFor(audio, 0);
      chain(windFilter, windGust, windPanNode.node, windGain, bus);

      const whistleGain = gainNode(0);
      const whistleGust = gainNode(0);
      const whistleFilter = filterNode("bandpass", 700, 9);
      chain(whistleFilter, whistleGust, whistleGain, bus);

      const gritGain = gainNode(0);
      const gritFilter = filterNode("highpass", 2600);
      const gritGust = gainNode(1);
      const gritPanNode = this.createPannerFor(audio, 0);
      chain(gritFilter, gritGust, gritPanNode.node, gritGain, bus);

      // ---- Biome water & summer beds: coastal surf, babbling brook, hot cicadas ----
      const surfGain = gainNode(0);
      const surfSwell = gainNode(0.5);
      const surfFoamSwell = gainNode(0.25);
      const surfBodyFilter = filterNode("lowpass", 300, 0.65);
      const surfFoamFilter = filterNode("bandpass", 2100, 0.7);
      const surfSampleWarmth = filterNode("highshelf", 2600, 0.7);
      surfSampleWarmth.gain.value = -4.5;
      chain(surfBodyFilter, surfSwell, surfGain);
      chain(surfFoamFilter, surfFoamSwell, gainNode(0.32), surfGain);
      chain(surfSampleWarmth, surfGain);
      surfGain.connect(bus);

      const brookGain = gainNode(0);
      const brookSwell = gainNode(1);
      const brookFilter = filterNode("bandpass", 920, 0.85);
      const brookSparkleFilter = filterNode("bandpass", 2800, 1.4);
      const brookSampleWarmth = filterNode("highshelf", 2600, 0.7);
      brookSampleWarmth.gain.value = -4.5;
      chain(brookFilter, brookSwell);
      chain(brookSparkleFilter, gainNode(0.3), brookSwell);
      chain(brookSwell, brookGain, bus);
      chain(brookSampleWarmth, brookGain);

      const cicadaGain = gainNode(0);
      const cicadaSwell = gainNode(0.7);
      const cicadaFilter = filterNode("bandpass", 4600, 4.5);
      chain(cicadaFilter, cicadaSwell, cicadaGain, bus);

      // ---- Sub-bass cavern airflow / volcanic rumble ----
      const deepRumbleGain = gainNode(0);
      const deepRumbleDrift = gainNode(1);
      const deepRumbleFilter = filterNode("lowpass", 75, 0.7);
      chain(deepRumbleFilter, deepRumbleDrift, deepRumbleGain, nearBus);

      // ---- Air / room tone ----
      const airGain = gainNode(0);
      const airDrift = gainNode(1);
      const airFilter = filterNode("lowpass", 900, 0.3);
      chain(airFilter, airDrift, airGain, bus);

      // ---- Embers / indoor winter hearth ----
      const emberGain = gainNode(0);
      const fireFlicker = gainNode(1);
      const emberLowFilter = filterNode("lowpass", 220);
      const emberMidFilter = filterNode("bandpass", 420, 0.75);
      const emberBedFilter = filterNode("lowpass", 2400);
      const emberSampleWarmth = filterNode("highshelf", 2600, 0.7);
      emberSampleWarmth.gain.value = -3;
      chain(emberLowFilter, gainNode(0.95), fireFlicker);
      chain(emberMidFilter, gainNode(0.42), fireFlicker);
      chain(fireFlicker, emberGain);
      chain(emberBedFilter, gainNode(0.65), emberGain);
      chain(emberSampleWarmth, emberGain);
      emberGain.connect(nearBus);

      // ---- Shimmer pad, sparkles, and blossom wind chimes ----
      const padGain = gainNode(0);
      const padFilter = filterNode("lowpass", 1400, 0.4);
      chain(padFilter, padGain, wetBus);
      const sparkleGain = gainNode(0);
      sparkleGain.connect(wetBus);
      const windChimeGain = gainNode(0);
      windChimeGain.connect(wetBus);

      // ---- Weather & atmospheric discrete event buses ----
      const sleetGain = gainNode(0);
      sleetGain.connect(bus);
      const hailGain = gainNode(0);
      hailGain.connect(bus);
      const autumnLeafGain = gainNode(0);
      autumnLeafGain.connect(bus);
      const condensationGain = gainNode(0);
      condensationGain.connect(bus);
      const creakGain = gainNode(0);
      creakGain.connect(nearBus);
      const foghornGain = gainNode(0);
      foghornGain.connect(wetBus);
      const stormRumbleGain = gainNode(0);
      stormRumbleGain.connect(wetBus);
      const thunderDistantGain = gainNode(0);
      thunderDistantGain.connect(wetBus);

      // ---- Underwater hydrophone & rising bubbles ----
      const underwaterGain = gainNode(0);
      const underwaterSwell = gainNode(1);
      const underwaterFilter = filterNode("lowpass", 220, 0.9);
      chain(underwaterFilter, underwaterSwell, underwaterGain, nearBus);
      const bubbleGain = gainNode(0);
      bubbleGain.connect(nearBus);

      // ---- Moving vehicle cabin & urban hum & cozy clock & eclipse drone ----
      const vehicleGain = gainNode(0);
      const vehicleFilter = filterNode("lowpass", 220, 0.75);
      chain(vehicleFilter, vehicleGain, nearBus);

      const urbanGain = gainNode(0);
      const urbanFilter = filterNode("lowpass", 260, 0.65);
      chain(urbanFilter, urbanGain, bus);

      const festivalCrowdGain = gainNode(0);
      const festivalCrowdFilter = filterNode("bandpass", 620, 0.7);
      chain(festivalCrowdFilter, festivalCrowdGain, bus);

      const nightlifePulseGain = gainNode(0);
      const nightlifePulseFilter = filterNode("lowpass", 380, 0.75);
      chain(nightlifePulseFilter, nightlifePulseGain, bus);

      const tavernGain = gainNode(0);
      const tavernFilter = filterNode("bandpass", 480, 0.7);
      chain(tavernFilter, tavernGain, nearBus);

      const marketGain = gainNode(0);
      const marketFilter = filterNode("bandpass", 760, 0.65);
      chain(marketFilter, marketGain, bus);

      const starshipHullGain = gainNode(0);
      const starshipHullFilter = filterNode("lowpass", 180, 0.8);
      chain(starshipHullFilter, starshipHullGain, nearBus);

      const swampGain = gainNode(0);
      const swampFilter = filterNode("lowpass", 820, 0.65);
      chain(swampFilter, swampGain, bus);

      const cathedralDraftGain = gainNode(0);
      const cathedralDraftFilter = filterNode("bandpass", 340, 0.9);
      chain(cathedralDraftFilter, cathedralDraftGain, wetBus);

      const industrialHumGain = gainNode(0);
      const industrialHumFilter = filterNode("lowpass", 420, 0.75);
      chain(industrialHumFilter, industrialHumGain, bus);

      const clockTickGain = gainNode(0);
      clockTickGain.connect(nearBus);

      const eclipseDroneGain = gainNode(0);
      const eclipseDroneFilter = filterNode("lowpass", 180, 0.8);
      chain(eclipseDroneFilter, eclipseDroneGain, wetBus);

      const nightMeadowGain = gainNode(0);
      nightMeadowGain.connect(bus);

      // ---- 3-slot Per-chat custom soundboard mixer (routable to room or exterior bus) ----
      const customTrackGains: [GainNode, GainNode, GainNode] = [gainNode(0), gainNode(0), gainNode(0)];
      const customTrackRoomGains: [GainNode, GainNode, GainNode] = [gainNode(1), gainNode(1), gainNode(1)];
      const customTrackExtGains: [GainNode, GainNode, GainNode] = [gainNode(0), gainNode(0), gainNode(0)];
      for (const s of [0, 1, 2] as const) {
        chain(customTrackGains[s], customTrackRoomGains[s], nearBus);
        chain(customTrackGains[s], customTrackExtGains[s], bus);
      }

      // ---- Wildlife and cave ----
      const cricketGain = gainNode(0);
      cricketGain.connect(bus);
      const birdGain = gainNode(0);
      birdGain.connect(wetBus);
      const gullGain = gainNode(0);
      gullGain.connect(wetBus);
      const owlGain = gainNode(0);
      owlGain.connect(wetBus);
      const frogGain = gainNode(0);
      frogGain.connect(wetBus);
      const caveGain = gainNode(0);
      caveGain.connect(nearBus);

      const emptyBranch = (): LoopBranch => ({
        active: false,
        stopTimer: null,
        sources: [],
        nodes: [],
      });

      this.graph = {
        ctx: audio,
        master,
        duckGain,
        masterWarmth,
        occlusion,
        wetOcclusion,
        reverbSend,
        spaceConvolvers: {},
        activeAcousticSpace: null,
        reverbStopTimer: null,
        reverbReturn,
        bus,
        wetBus,
        nearBus,
        white,
        brown,
        pink,
        rainLight: null,
        rainDense: null,
        fireBed: null,
        thunderPool: {},
        rainGain,
        rainSwell,
        rainSampleLightGain,
        rainSampleHeavyGain,
        rainWashFilter,
        rainLowFilter,
        rainHighFilter,
        rainWindowGain,
        rainWindowFilter,
        patterGain,
        patterLightGain,
        patterDenseGain,
        patterFilter,
        shelteredRoofGain,
        shelteredRoofBodyFilter,
        shelteredRoofRunoffFilter,
        dropsGain,
        glassDropsGain,
        windGain,
        windGust,
        windFilter,
        windPan: windPanNode.pan,
        whistleGain,
        whistleGust,
        whistleFilter,
        gritGain,
        gritFilter,
        gritGust,
        gritPan: gritPanNode.pan,
        surfGain,
        surfSwell,
        surfFoamSwell,
        surfBodyFilter,
        surfFoamFilter,
        surfSampleWarmth,
        brookGain,
        brookSwell,
        brookFilter,
        brookSparkleFilter,
        brookSampleWarmth,
        emberSampleWarmth,
        cicadaGain,
        cicadaSwell,
        cicadaFilter,
        deepRumbleGain,
        deepRumbleDrift,
        deepRumbleFilter,
        airGain,
        airDrift,
        airFilter,
        emberGain,
        fireFlicker,
        emberLowFilter,
        emberMidFilter,
        emberBedFilter,
        padGain,
        padFilter,
        padVoices: [],
        sparkleGain,
        windChimeGain,
        sleetGain,
        hailGain,
        autumnLeafGain,
        condensationGain,
        creakGain,
        foghornGain,
        stormRumbleGain,
        thunderDistantGain,
        underwaterGain,
        underwaterSwell,
        underwaterFilter,
        bubbleGain,
        vehicleGain,
        vehicleFilter,
        urbanGain,
        urbanFilter,
        festivalCrowdGain,
        festivalCrowdFilter,
        nightlifePulseGain,
        nightlifePulseFilter,
        tavernGain,
        tavernFilter,
        marketGain,
        marketFilter,
        starshipHullGain,
        starshipHullFilter,
        swampGain,
        swampFilter,
        cathedralDraftGain,
        cathedralDraftFilter,
        industrialHumGain,
        industrialHumFilter,
        clockTickGain,
        eclipseDroneGain,
        eclipseDroneFilter,
        nightMeadowGain,
        customTrackGains,
        customTrackRoomGains,
        customTrackExtGains,
        cricketGain,
        birdGain,
        gullGain,
        owlGain,
        frogGain,
        caveGain,
        branches: {
          rainWash: emptyBranch(),
          rainPatter: emptyBranch(),
          rainWindow: emptyBranch(),
          shelteredRoof: emptyBranch(),
          wind: emptyBranch(),
          whistle: emptyBranch(),
          grit: emptyBranch(),
          surf: emptyBranch(),
          brook: emptyBranch(),
          gulls: emptyBranch(),
          cicada: emptyBranch(),
          deepRumble: emptyBranch(),
          air: emptyBranch(),
          ember: emptyBranch(),
          pad: emptyBranch(),
          underwater: emptyBranch(),
          vehicle: emptyBranch(),
          urban: emptyBranch(),
          festivalCrowd: emptyBranch(),
          nightlifePulse: emptyBranch(),
          tavern: emptyBranch(),
          market: emptyBranch(),
          starshipHull: emptyBranch(),
          swamp: emptyBranch(),
          cathedralDraft: emptyBranch(),
          industrialHum: emptyBranch(),
          nightMeadow: emptyBranch(),
          thunderDistant: emptyBranch(),
          eclipseDrone: emptyBranch(),
          customTrack: emptyBranch(),
          customTrack1: emptyBranch(),
          customTrack2: emptyBranch(),
        },
      };
      this.appliedWindCenter = 0;
      if (this.pendingBase64.size > 0) {
        for (const [pendingKey, pendingData] of this.pendingBase64) {
          void this.decodeAndInstallSample(pendingKey, pendingData);
        }
        this.pendingBase64.clear();
      }
      for (const slot of [0, 1, 2] as const) {
        const queued = this.pendingCustomTrackBase64s[slot];
        if (queued) {
          this.pendingCustomTrackBase64s[slot] = null;
          void this.decodeAndInstallCustomTrack(queued, slot);
        }
      }
      return true;
    } catch {
      if (ctx) void ctx.close().catch(() => {});
      this.graph = null;
      return false;
    }
  }

  private createPannerFor(ctx: AudioContext, pan: number): PanNode {
    if (typeof ctx.createStereoPanner === "function") {
      const panner = ctx.createStereoPanner();
      panner.pan.value = clamp(pan, -1, 1);
      return { node: panner, pan: panner.pan };
    }
    return { node: ctx.createGain(), pan: null };
  }
}
