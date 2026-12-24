<div align="center">

![LumiWeather live WebGL2 aurora sky, twin moons, and floating HUD](./docs/images/hero-banner.png)

# LumiWeather

**A living atmosphere, sky, soundscape, and world-calendar engine for Lumiverse.**

[![Version](https://img.shields.io/badge/version-2.0.0-8b7cf6)](./spindle.json)
[![Lumiverse](https://img.shields.io/badge/Lumiverse-%E2%89%A5%201.2.0-d4a35a)](https://github.com/prolix-oc/Lumiverse)
[![Milestone](https://img.shields.io/badge/Lumiverse%20first-first%20non--dev%20extension-d4a35a)](#lumiverse-first)
[![WebGL2](https://img.shields.io/badge/renderer-60%20FPS%20WebGL2-5ea9d6)](#visual-atmosphere-engine)
[![License](https://img.shields.io/badge/license-Lumiverse%20Community%202.1-6f9f78)](./LICENSE.md)

*Turn every chapter into a place you can see, hear, and feel — without breaking immersion or prompt caches.*

</div>

LumiWeather brings story-driven weather, astronomical skies, adaptive ambient soundscapes, and custom world calendars directly into your Lumiverse chats. It is built for **narrative continuity**, not live real-world forecasts: your scene evolves from the story itself — automatically via a silent post-turn **Sidecar** model, via classic inline `<weather-state>` tags, or by hand whenever you want to direct the sky yourself.

<a id="lumiverse-first"></a>

> **Fun fact:** LumiWeather is Lumiverse’s first non-developer extension.

---

## Table of contents

1. [At a glance](#at-a-glance)
2. [How it works](#how-it-works)
3. [Compatibility](#compatibility)
4. [Installation](#installation)
5. [Quick start](#quick-start)
6. [Tracking modes: Sidecar, Inline Tags & Manual Lock](#tracking-modes-sidecar-inline-tags--manual-lock)
7. [Visual atmosphere engine](#visual-atmosphere-engine)
8. [Exposure awareness & hybrid soundscape](#exposure-awareness--hybrid-soundscape)
9. [World calendars, astronomy & Weather Chronicle](#world-calendars-astronomy--weather-chronicle)
10. [Floating HUD, LumiWeather Studio & mobile](#floating-hud-lumiweather-studio--mobile)
11. [Prompt intelligence & macros](#prompt-intelligence--macros)
12. [Hidden tag contract](#hidden-tag-contract)
13. [LumiState v1 interoperability](#lumistate-v1-interoperability)
14. [Permissions & storage](#permissions--storage)
15. [Troubleshooting](#troubleshooting)
16. [Development](#development)
17. [Audio credits & license](#audio-credits--license)

---

## At a glance

| Capability | What it does |
|---|---|
| **60 FPS WebGL2 atmosphere** | GPU-instanced weather particles, volumetric clouds with rim-lighting and adaptive backdrop shadows, analytical rain, smooth palette blending, and depth parallax. |
| **30 stacked phenomena + Diurnal FX** | Stack up to 3 simultaneous phenomena (`fireworks`, `sky-lanterns`, `festival-lights`, `neon-haze`, `confetti`, `god-rays`, `pollen`, `diamond-dust`, `leaf-canopy`, `monsoon`, `wildfire-haze`, `whirlwind`, `will-o-wisps`, `arcane-aether`, `spores`, `cosmic-nebula`, `acid-rain`, plus all 13 classic phenomena) with automatic Dawn/Day/Dusk/Night variations and interactive cursor swirl. |
| **8 spatial exposures & 13 palettes** | Understands `outdoor`, `sheltered`, `canopy`, `indoor`, `underground`, `underwater`, `vehicle`, and `space` scenes plus 6 new mood palettes (`festival`, `neon`, `golden-hour`, `twilight`, `ethereal`, `noir`) — transforming both visuals (bioluminescent night reefs, night vehicle streetlamp bokeh, frosted glass) and room acoustics. |
| **Soundscape 2.0 & 3-slot mixer** | Blends real-time synthesis with 21 bundled seamless stereo loops across 16 diurnal biomes (including **Festival**, **Entertainment / Nightlife**, **Market**, **Tavern / Cafe**, **Cathedral**, **Swamp**, **Industrial**, and **Starship**), 6 spatial acoustic spaces, firework/bolide/hourly-chime sync, Living World micro-events, TTS ducking, and a 3-slot per-chat custom soundboard. |
| **Zero-tag Sidecar mode** | Tracks scene state silently after each completed turn using your chosen connection & model, injecting a cache-friendly read-only state note at the prompt tail. |
| **Classic inline tag mode** | Optional zero-extra-call mode using `{{weather_tracker}}` and hidden `<weather-state>` tags with full edit/delete/swipe history reconciliation. |
| **World calendars & twin moons** | Supports Gregorian, Day Counter, 12-month Fantasy calendars, and Stardates — plus hemisphere latitude, polar day/night, primary & secondary lunar cycles, climate rules, and 24-location memory. |
| **Weather Chronicle & time-stepper** | Browse your chat’s chronological weather almanac, restore any past scene in one click, or step story time forward (`+15m`, `+1h`, `+6h`, `Next dawn`, `+1d`, or clickable forecast days). |
| **Change-aware prompts & macros** | Injects concise transition diffs & sensory cues plus 14 granular macros and `{{weather_visual_tags}}` for image generation. |
| **Desktop HUD, Studio & mobile** | Draggable BotW-inspired HUD with forecast bar, a dedicated **LumiWeather Studio** drawer tab, and a compact 40 px mobile launcher with fullscreen controls. |
| **LumiState v1 publisher** | Exposes live normalized scene snapshots and 16 capabilities to compatible Lumiverse extensions over `lumi_weather.state.current`. |

---

## How it works

```mermaid
flowchart TD
    A[Completed assistant reply] --> B{Tracking mode?}
    B -- Sidecar (default) --> C{Trigger cadence met?}
    C -- Skip --> H[Keep current scene]
    C -- Run --> D[Silent sidecar model extracts JSON delta]
    D --> E[Normalize state + world calendar + location memory]
    B -- Inline tags --> F[Frontend strips & parses hidden weather-state tag]
    F --> E
    B -- Manual lock --> G[User preset / editor / time-stepper]
    G --> E
    E --> I[Per-chat persistence & LumiState v1 broadcast]
    I --> J[60 FPS WebGL2 Sky & FX + Hybrid WebAudio Soundscape + HUD]
    I --> K[Cache-friendly scene note & macros on next prompt]
```

1. **Scenes only update on completed replies.** Streaming tokens and user-authored tags never mutate the sky mid-reply.
2. **Your prompt cache stays intact.** In **Sidecar** mode (the default), LumiWeather appends a compact read-only `[LumiWeather Current Scene]` note after chat history so your early system prompt and conversation prefix remain byte-for-byte unchanged. In **Inline Tags** mode, static instructions stay near the top and historical tags carry continuity without rewriting earlier messages.
3. **Edits, deletes, and swipes stay synchronized.** Modifying or removing chat messages rebuilds story weather cleanly from the latest remaining snapshot — and rendering older messages keeps the active scene intact.
4. **Everything persists per chat.** Story weather, manual overrides, world calendar rules, location climate memory, and custom ambient loops are isolated to each chat.

---

## Compatibility

| Requirement | Details |
|---|---|
| **Lumiverse** | `1.2.0` or newer |
| **Extension version** | `2.0.0` (`lumi_weather`) |
| **Sidecar mode** | Any saved Lumiverse connection profile (a fast, inexpensive model works great) |
| **Inline Tag / Manual modes** | Works with any chat model; requires zero extra LLM calls |
| **Permissions** | `interceptor`, `generation`, `ui_panels`, `chats`, `chat_mutation` |
| **Build artifacts** | Pre-built `dist/backend.js` and `dist/frontend.js` are committed — no local build required |

---

## Installation

1. Copy the repository URL:

   ```text
   https://github.com/Archkr/Lumiverse-LumiWeather
   ```

2. In Lumiverse, open **Extensions → Install**.
3. Paste the repository URL into the repository field and click **Install**.
4. Enable **LumiWeather** and grant its requested permissions (`interceptor`, `generation`, `ui_panels`, `chats`, `chat_mutation`).
5. Open **LumiWeather Studio** in the Lumiverse side drawer to pick your tracking mode, soundscape preferences, or world calendar.

> **Updating from an older release?** Use Lumiverse’s update button on LumiWeather and reload the extension. Legacy `story_weather_*` macros, the `lumi_weather` extension ID, and pre-v1.8 saved chat states migrate seamlessly.

---

## Quick start

### Option A — Sidecar mode (recommended, zero prompt edits)

1. Open **LumiWeather Studio** in the Lumiverse drawer.
2. Under **Tracking**, keep **Sidecar** selected and choose a Lumiverse connection profile (and optional model override).
3. Pick a trigger cadence (**Every turn**, **Smart**, **Every N turns**, or **Manual only**).
4. Chat normally. After each reply finishes, LumiWeather extracts the scene silently and updates the HUD, sky, and soundscape.

### Option B — Classic inline tags (zero extra LLM calls)

1. Switch **Tracking** to **Inline tags** in **LumiWeather Studio**.
2. Add one line to your active character or preset system prompt:

   ```text
   {{weather_tracker}}
   ```

3. Start or continue a chat. The model writes natural prose and appends a single hidden `<weather-state>` tag at the very end, which LumiWeather hides from chat and renders immediately.

### Option C — Manual lock (direct control)

Skip prompt setup and sidecar calls altogether: open the HUD drawer or **LumiWeather Studio**, pick any of the **16 scene presets** or dial in your own weather, and lock it per chat.

---

## Tracking modes: Sidecar, Inline Tags & Manual Lock

| Mode | Extra LLM call? | Prompt edits needed? | Best for |
|---|---|---|---|
| **Sidecar** *(default)* | Yes (small post-turn JSON call) | None | Clean prose, maximum prompt-cache hit rates, models that forget XML tags |
| **Inline Tags** | No | Add `{{weather_tracker}}` | Zero extra token cost, single-call workflows |
| **Manual Lock** | No | None | Hand-curated ambience, cozy writing sessions, locking a signature scene |

### Sidecar trigger cadence

Control exactly when the sidecar runs so you never spend tokens on short banter:

- **`every-turn`** — Runs after every completed assistant reply.
- **`smart`** — Automatically skips ultra-short dialogue turns with no time, travel, location, exposure, or weather cues (still checks in at least every 4 turns or whenever a reply is 240+ characters).
- **`every-n-turns`** — Runs once every *N* assistant turns (configurable interval, minimum 2).
- **`manual-only`** — Never runs automatically; click **Extract now** in Studio whenever you want to sync the scene.

### Migrating legacy tag chats

Switching an existing inline-tag chat over to Sidecar mode? Click **Migrate chat tags** in **LumiWeather Studio** to move historical inline `<weather-state>` XML tags into clean per-message metadata in one step — keeping your entire Weather Chronicle intact while stripping raw XML out of past messages.

---

## Visual atmosphere engine

![LumiWeather live WebGL2 atmospheric phenomena gallery](./docs/images/atmosphere-phenomena.png)

*Captured directly from LumiWeather’s 60 FPS WebGL2 atmosphere engine: Aurora & Twin Moons · Thunderstorm & Lightning · Blossom Drift · Winter Snowfall · Blood Moon · Autumn Drift.*

LumiWeather renders its sky and particle systems through a dedicated **60 FPS WebGL2 atmosphere engine** using GPU instancing, a baked sprite atlas, a seamless noise LUT, analytical rain streaks, volumetric layered clouds (with rim-lighting, under-glow, and an adaptive backdrop shadow pass so effects remain readable over bright or opaque themes), and subtle pointer & scroll depth parallax.

### Core conditions, palettes & phenomena

| Dimension | Supported values |
|---|---|
| **6 Conditions** | `clear`, `cloudy`, `rain`, `storm`, `snow`, `fog` *(aliases like `sunny`, `overcast`, `rainy`, `thunderstorm`, `snowy`, `mist` normalize automatically)* |
| **7 Palettes** | `dawn`, `day`, `dusk`, `night`, `storm`, `mist`, `snow` |
| **13 Phenomena** | `aurora`, `blossoms`, `embers`, `ashfall`, `fireflies`, `sandstorm`, `autumn-leaves`, `meteor-shower`, `rainbow`, `eclipse`, `blood-moon`, `heat-haze`, `hail` *(plus `none`)* |
| **Layer placement** | **Back only** (behind chat), **Front only** (subtle foreground overlay), or **Front and back** |
| **16 Quick presets** | Clear day · Overcast · Rain · Storm · Snow · Fog · Clear night · Aurora night · Indoor rain · Blossom drift · Ember dusk · Autumn drift · Meteor shower · Blood moon · Underwater · Rainy train |

### Smooth transitions & motion comfort

- **Blended scene changes:** Palette colors, shader uniforms, and particle opacities interpolate smoothly instead of snapping — rain intensifies as a natural swell rather than popping in. Blending automatically steps aside for reduced motion, paused effects, or hidden tabs, and can be toggled off with **Blend scene changes**.
- **Accessibility & controls:** Supports **Reduced motion** (`System`, `Always`, `Never`), **Pause motion**, independent **Lightning flashes** toggle (stops both bolts and screen flashes), **Depth parallax** toggle, and **Indoor warmth** glow toggle.

---

## Exposure awareness & hybrid soundscape

![LumiWeather live WebGL2 spatial exposure showcase](./docs/images/exposure-showcase.png)

*Live WebGL2 exposure renders: Indoor Rain & Hearth (windowpane rivulets + warm interior glow) · Moving Vehicle Cabin (horizontal rain streaks) · Underwater Reef (ocean caustics + rising bubbles).*

### Six spatial exposures

LumiWeather tracks where the characters actually are — not just what the sky above them is doing:

| Exposure | Visual behavior | Acoustic character |
|---|---|---|
| **`outdoor`** | Full open-air sky, clouds, precipitation, solar/lunar arcs, and wind vectors. | Unfiltered exterior soundstage with directional wind panning. |
| **`sheltered`** | Semi-open overhang framing (porch, balcony, canopy, awning) with softened direct fall. | Hollow wooden/awning rain resonance and sheltered reverb. |
| **`indoor`** | Softened exterior weather behind condensation-beaded windowpanes, rivulets, and cozy warm interior glow. | Low-passed muffled exterior storm, room convolution reverb, wall-occlusion sweep on transitions, and optional winter/cozy hearth crackle. |
| **`underground`** | Surface sky and rain hidden; subterranean mist and floating dust motes take over. | Deep sub-bass cavern draft, cool cave reverb, and muted distance. |
| **`underwater`** | Shimmering ocean caustics, deep aquatic light shafts, and rising air bubbles. | Dedicated hydrophone ocean-current bed and clustered rising bubbles. |
| **`vehicle`** | Precipitation streaks horizontally across side cabin glass (train, carriage, road vehicle, or vessel). | Muted moving-cabin cadence (rail-car hum, carriage/road/vessel ambience) with muffled exterior weather. |

Common natural-language aliases (`inside`, `tavern`, `cabin`, `porch`, `cave`, `dungeon`, `submerged`, `train`, `carriage`, and more) normalize automatically.

### Hybrid WebAudio soundscape engine

LumiWeather’s soundscape pairs **real-time WebAudio procedural synthesis** with **13 bundled, equal-power crossfaded 48 kHz stereo audio loops** loaded lazily from Spindle storage (`rain_light`, `rain_heavy`, `rain_window`, `hearth`, `coastal_surf`, `brook`, `gulls`, `foghorn`, `wind_gale`, `night_meadow`, `underwater_current`, `train_cabin`, `thunder_distant`).

- **8 Biomes (auto-detected from location or manually overridden):** `coastal`, `nautical`, `water`, `forest`, `urban`, `cozy-interior`, `alpine`, `desert` (plus `auto` and `none`).
- **All 13 phenomena voiced:** Crisp hailstone clatter, dry autumn leaves skittering on gusts, blossom pentatonic wind chimes, aurora/eclipse/blood-moon/meteor-shower/rainbow harmonic shimmers, volcanic ashfall rumble, ember crackles, and sandstorm grit.
- **4 Acoustic mix presets:** `Balanced`, `Cozy ASMR`, `Cinematic`, and `Deep Focus / Study`.
- **Full mixer & live monitor:** Master + 4 dedicated channel faders (**Rain**, **Wind**, **Thunder**, **Ambience**), individual toggles for **Water**, **Wildlife**, **Air bed**, **Phenomena**, **Warmth**, and **Hearth** (`Auto` / `On` / `Off`), plus a live **Active Layers** readout in Studio.
- **TTS/media ducking & background playback:** Automatically ducks ambient volume while Lumiverse TTS or audio plays, with an optional toggle to keep soundscapes running in background tabs.
- **Per-chat custom ambient loop:** Upload your own ambient track (up to **6 MB**) for any chat, adjust its volume, and route it through either `room` (interior) or `exterior` (window-occluded) acoustics.

---

## World calendars, astronomy & Weather Chronicle

### Custom world calendars & astronomy

Configure each chat’s world rules inside **LumiWeather Studio → World**:

- **4 Calendar formats** *(canonical `YYYY-MM-DD` stays under the hood so forecasting and astronomy remain exact)*:
  - **Gregorian** — Standard calendar dates with an optional era label (e.g., `2026-01-15 (Third Age)`).
  - **Day Counter** — Counts story days from an anchor date and starting day (e.g., `Voyage · Day 14`).
  - **Fantasy Months** — 12 customizable month names (defaults to *Frostfall, Snowmelt, Rainseed, Blossomtide, Suncrest, Highsummer, Goldleaf, Harvestmoon, Emberfall, Duskveil, Deepchill, Starrest*) with optional era suffix (e.g., `15 Frostfall, Era of Ash`).
  - **Stardate** — Fractional year format with custom prefix (e.g., `SD 2387.038`).
- **Latitude & hemisphere physics (`-89°` to `+89°`):** Five quick presets (**Northern Mid-Lat 45°N**, **Southern Mid-Lat 35°S**, **Equatorial 0°**, **Arctic / Polar 70°N**, **Antarctic 70°S**). Automatically flips Southern Hemisphere seasons and drives realistic sunrise/sunset hours — including **Polar Day (midnight sun)** and **Polar Night**.
- **Astronomical moons & twin fantasy moons:** Computes lunar phase and disc illumination (`0–100%`) across a customizable primary synodic cycle (default `29.5306` days), scaling starlight and moonlight brightness accordingly — plus an optional **second moon** with its own cycle length.
- **World climate rule & location memory:** Write a per-chat climate constraint (up to 240 characters, e.g., *"Perpetual volcanic winter; snow never melts and ashfall is common"*) respected by both Sidecar and Inline Tag modes. LumiWeather also remembers the last climate of up to **24 visited locations** per chat so returning to a city feels coherent.

### Weather Chronicle (Almanac) & quick time-stepper

- **Weather Chronicle:** Automatically constructs a chronological timeline of meaningful scene shifts across the active chat (up to 60 entries), showing elapsed story days, visited locations, and concise transition deltas (`Moved to Harbor District · +2d · rain → storm`). Click any entry to lock and restore that moment’s exact atmosphere.
- **Quick time-stepper & clickable forecast:** Jump forward with **`+15m`**, **`+1h`**, **`+6h`**, **`Next dawn`**, or **`+1d`** — or click any projected day on the forecast strip. Crossing into a forecasted date automatically adopts its projected weather, updates palette and season, and rolls the 3-to-5-day outlook forward.

---

## Floating HUD, LumiWeather Studio & mobile

![LumiWeather live floating HUD and Studio side drawer over indoor rain](./docs/images/hud-and-studio.png)

*Live floating HUD with clickable forecast bar alongside the LumiWeather Studio drawer over an active indoor rain scene.*

- **Desktop floating HUD:** Dynamically styled by active story time, palette, weather, and phenomenon. Includes a compact BotW-style clickable forecast bar, a scrollable controls drawer (`Escape` to close) with Story Sync / Manual Lock switching, 16 presets, and quick time-stepping.
- **Flexible HUD clock:** Choose between **Story time, live in manual lock** *(default)*, **Always follow real time**, or **Always follow story time**.
- **LumiWeather Studio:** Lives natively in the Lumiverse side drawer (`LumiWeather Studio`) with full tracking controls, visual FX settings, soundscape mixer & live Active Layers monitor, world calendar & climate rules, location memory, Weather Chronicle, and the complete manual scene editor.
- **Mobile experience:** On phones, narrow windows, and coarse-pointer screens, LumiWeather collapses into a draggable **40 px weather launcher** that never obstructs chat. Tap to open a touch-friendly fullscreen HUD & controls view that respects device safe areas and virtual-keyboard insets.
- **Clean home screen:** When no chat is active — or before a chat’s first scene is established — the HUD displays a clear waiting state and keeps effects off.

---

## Prompt intelligence & macros

### Change-aware sensory cues

When **Include sensory cues** is enabled, LumiWeather diffs the current scene against the previous turn and supplies brief, concrete environmental notes (for example: *"Recent shift: moved from outdoor to indoor; weather shifted from cloudy to rain. Sensory cues: rain beads on the windowpanes with muffled weather outside."*) so your narrative model reacts naturally to sudden shifts without over-describing static skies.

### Prompt macros

Use these anywhere in system prompts, character cards, or image-generation templates:

#### Integration & art macros

| Macro | Legacy alias | Purpose |
|---|---|---|
| `{{weather_tracker}}` | `{{story_weather_tracker}}`, `{{story_weather}}` | Canonical instruction block for **Inline Tags** mode |
| `{{weather_state}}` | `{{story_weather_state}}` | Compatibility reference marker pointing to the latest scene |
| `{{weather_format}}` | `{{story_weather_format}}` | Compact `<weather-state>` XML example |
| `{{weather_visual_tags}}` | `{{story_weather_visual_tags}}` | Comma-separated lighting, sky, weather, lunar, exposure, and phenomenon descriptors for image generation *(use in image prompts rather than early cached system blocks)* |

#### Granular state macros

| Macro | Expands to |
|---|---|
| `{{weather_location}}` | Current scene location |
| `{{weather_date}}` | Current story date formatted in the active world calendar |
| `{{weather_time}}` | Current story time |
| `{{weather_condition}}` | Normalized condition (`clear`, `cloudy`, `rain`, `storm`, `snow`, `fog`) |
| `{{weather_summary}}` | Short atmospheric summary phrase |
| `{{weather_temp}}` | Temperature formatted in your preferred unit (`°F` or `°C`) |
| `{{weather_season}}` | Active season (`spring`, `summer`, `autumn`, `winter`) |
| `{{weather_exposure}}` | Spatial exposure (`outdoor`, `sheltered`, `indoor`, `underground`, `underwater`, `vehicle`) |
| `{{weather_phenomenon}}` | Active atmospheric phenomenon (`none` or one of the 13 phenomena) |
| `{{weather_moon}}` | Lunar phase label and illumination percentage |
| `{{weather_forecast}}` | Pipe-separated multi-day forecast strip |
| `{{weather_sunrise}}` | Computed sunrise time for the story date and latitude |
| `{{weather_sunset}}` | Computed sunset time for the story date and latitude |
| `{{weather_days_elapsed}}` | Story days elapsed since the first tracked scene in this chat |

### LumiBooks & context clipping resilience

After LumiBooks summarizes or replaces covered chat history — or when context clipping removes older turns — LumiWeather checks whether the latest surviving assistant tag still matches the saved scene. If it is missing or superseded (including manual overrides), LumiWeather automatically appends a `[LumiWeather Current Scene]` reference at the end of the prompt while preserving the earlier cached prefix.

---

## Hidden tag contract

When running in **Inline Tags** mode, the assistant writes its visible reply naturally and appends **one** hidden `<weather-state>` tag as the very last text in the message:

```html
<weather-state location="Example Location" date="2026-01-15" time="3:00 PM" condition="rain" summary="Steady afternoon rain" temperature="60F" intensity="0.65" wind="breezy" windDirection="west" palette="storm" season="winter" exposure="outdoor" phenomenon="none" forecast="2026-01-16: rain, 58F, lingering showers | 2026-01-17: cloudy, 56F, cool overcast skies | 2026-01-18: clear, 57F, mild winter sunshine"></weather-state>
```

| Attribute | Values / notes |
|---|---|
| `location` | Short place name |
| `date` | Real calendar date in `YYYY-MM-DD` (story continuity, independent of device timezone/DST) |
| `time` | Valid 12-hour (`3:00 PM`) or 24-hour (`15:00`) story time |
| `condition` | `clear`, `cloudy`, `rain`, `storm`, `snow`, `fog` *(case-insensitive; common aliases normalized)* |
| `summary` | Brief atmospheric phrase |
| `temperature` | Integer + `F` or `C` (e.g., `60F`, `16C`) |
| `intensity` | Float from `0.0` to `1.0` |
| `wind` | Short wind description (e.g., `still`, `breezy`, `hard gusts`) |
| `windDirection` | `none`, `north`, `northeast`, `east`, `southeast`, `south`, `southwest`, `west`, `northwest` |
| `palette` | `dawn`, `day`, `dusk`, `night`, `storm`, `mist`, `snow` |
| `season` *(optional)* | `spring`, `summer`, `autumn`, `winter` — derived from story date & hemisphere when omitted |
| `exposure` *(optional)* | `outdoor` *(default)*, `sheltered`, `indoor`, `underground`, `underwater`, `vehicle` |
| `phenomenon` *(optional)* | `none` *(default)* or any of the 13 atmospheric phenomena |
| `forecast` *(optional)* | Up to 5 future story dates (`date: condition, temperature, summary` separated by `\|`). Omit to retain current outlook; pass `forecast=""` to clear deliberately |

---

## LumiState v1 interoperability

LumiWeather publishes its normalized visible scene over the public, read-only **`lumi_weather.state.current`** endpoint and advertises capabilities on **`lumi_weather.contract.v1`** using protocol `lumi_state.v1` (`schemaVersion: 1`).

- **Published fields:** Active chat ID, source-local monotonic revision, freshness & original message timestamp (`updatedAt`), scene location, calendar date & time, weather conditions with provenance, plus `season`, `exposure`, `phenomenon`, `lunarPhase`, `moonIllumination`, `visualTags`, and serialized `forecast` in `attributes`.
- **16 advertised capabilities:** `scene_location`, `calendar_time`, `weather_conditions`, `manual_override`, `forecast`, `solar_time`, `lunar_phase`, `exposure`, `phenomenon`, `visual_tags`, `ambient_audio`, `world_calendar`, `climate_rules`, `almanac`, `sensory_cues`, `granular_macros`.
- **Zero extra generation:** Publishing is a pure in-memory state update. Switching between Story Sync and Manual Lock (in either direction) always increments the per-chat revision so downstream consumers stay in sync.

---

## Permissions & storage

| Permission | Why LumiWeather requests it |
|---|---|
| `interceptor` | Injects read-only scene context (Sidecar) or tag instructions (Inline Tags) into outgoing prompts and labels them cleanly in Prompt Breakdown (`LumiWeather — Scene State` / `LumiWeather — Instructions`). |
| `generation` | Runs optional post-turn Sidecar scene extraction on your chosen connection/model. Unused in Inline Tags and Manual Lock modes. |
| `ui_panels` | Mounts the floating desktop HUD, mobile launcher, WebGL2 atmosphere canvases, and **LumiWeather Studio** side drawer. |
| `chats` | Reads active chat context, message history (for Weather Chronicle & state rebuilds), and per-chat variables. |
| `chat_mutation` | Reconciles weather state after deletes, edits, and swipes; attaches lightweight weather metadata to assistant messages in Sidecar mode; powers the optional one-click **Migrate chat tags** tool. Never alters story dialogue unless you explicitly run tag migration. |

### Where data lives

- **Global preferences:** `weather_prefs.json` in LumiWeather’s Spindle storage.
- **Per-chat state (Lumiverse chat variables):** Story weather (`weather_state_json`), manual override (`weather_manual_state_json`), world calendar & climate config (`lumi_weather_world_v1`), location climate memory (`lumi_weather_location_memory_v1`), custom track metadata (`lumi_weather_custom_track_v1`), and LumiState revision (`lumi_weather_state_revision_v1`).
- **Audio files:** 13 bundled stereo loops seeded under `audio/` in Spindle storage; uploaded per-chat custom loops stored under `custom_tracks/`.

---

## Troubleshooting

<details>
<summary><b>The HUD says it is waiting for LumiWeather</b></summary>

On the home screen or in a fresh chat with no weather snapshot yet, LumiWeather intentionally stays in a quiet waiting state with effects off.
- In **Sidecar** mode: confirm a valid connection profile is selected in **LumiWeather Studio**, `generation` permission is granted, and trigger cadence is not set to `Manual only` (or click **Extract now**).
- In **Inline Tags** mode: confirm `{{weather_tracker}}` is present in your active character or preset system prompt.
- Or switch to **Manual lock** and pick any preset immediately.

</details>

<details>
<summary><b>Soundscape is silent after enabling audio</b></summary>

Browsers block WebAudio until a user gesture occurs — click anywhere in the HUD or toggle the soundscape switch once after page load. Also check:
- Master volume and individual channel faders in **LumiWeather Studio → Soundscape mixer**.
- Whether **TTS/media ducking** is actively lowering volume during speech playback.
- Whether the browser tab is hidden while **Keep playing in background tabs** is turned off.

</details>

<details>
<summary><b>Effects feel too subtle or too strong over my Lumiverse theme</b></summary>

Open **LumiWeather Studio → Effects & Placement**:
- Adjust **Intensity** and try switching **Placement** between **Back only**, **Front only**, and **Front and back**.
- LumiWeather includes an adaptive backdrop shadow pass for bright/opaque themes; toggling **Indoor warmth** or picking a higher-contrast palette (`storm`, `night`, `dusk`) also changes visual prominence immediately.

</details>

<details>
<summary><b>Sidecar runs too often or slows down quick dialogue turns</b></summary>

Switch **Sidecar trigger cadence** from **Every turn** to **Smart** (skips short dialogue without scene/time/weather cues) or **Every N turns**, and point the sidecar to a lightweight fast model in your connection list.

</details>

<details>
<summary><b>My chat still has old inline &lt;weather-state&gt; tags after switching to Sidecar</b></summary>

Open **LumiWeather Studio** and click **Migrate chat tags**. LumiWeather moves the historical tag snapshots into per-message metadata and strips the legacy inline XML tags from that chat while preserving your full Weather Chronicle.

</details>

<details>
<summary><b>Manual edits didn’t stick when I switched chats</b></summary>

Unsaved manual drafts are scoped to the active chat and reset on chat switch so you never accidentally overwrite another story’s weather. Click **Apply / Save** before switching chats; if a save fails, your draft stays intact so you can retry.

</details>

---

## Development

### Project layout

```text
src/
  backend.ts               Backend state, macros, sidecar orchestration, prompt interception, persistence
  frontend.ts              Floating HUD, mobile launcher, FX mounting, WebGL & audio lifecycle
  atmosphere-engine.ts     60 FPS WebGL2 atmosphere renderer (clouds, sky arcs, instanced particles)
  atmosphere-shaders.ts    GLSL shaders for atmosphere, clouds, analytical rain, snow, stars & sprites
  atmosphere-atlases.ts    Procedural particle sprite atlas & seamless noise LUT generator
  soundscape.ts            Hybrid procedural + sampled WebAudio soundscape engine
  sidecar-extractor.ts     Post-turn JSON extraction prompt, smart cadence & response parser
  world-config.ts          Custom world calendars, latitude presets, climate rules & location memory
  almanac.ts               Chronological Weather Chronicle builder & transition deltas
  time-stepper.ts          Quick time steps (+15m/+1h/+6h/Next dawn/+1d) & forecast day jumps
  time-utils.ts            Story date/time parsing, solar arc, lunar phases & palette derivation
  forecast-utils.ts        Multi-day forecast parsing, validation & rolling projection
  forecast-text.ts         Manual outlook editor text encoding & validation
  prompt-injection.ts      Cache-friendly prompt interception & Prompt Breakdown attribution
  weather-prompt.ts        Tracker instructions, scene summaries & change-aware sensory cues
  visual-tags.ts           Image-generation descriptor synthesis ({{weather_visual_tags}})
  lumi-state.ts            Public LumiState v1 snapshot & capability mapping
  story-history.ts         Message metadata, history replay & inline-tag migration planner
  scene-tokens.ts          Palette & layer opacity token math
  scene-hosts.ts           Lumiverse DOM mount targets for back/front FX layers
  mobile-layout.ts         Mobile safe-area & visual viewport launcher layout math
  weather-icons.ts         Custom SVG weather & phenomenon iconography
  fx-utils.ts              Rain profile, wind vectors & responsive viewport FX scaling
  tag-utils.ts             <weather-state> XML extraction & stripping
  tag-dedupe.ts            Stable deduplication keys for intercepted tags
  state-utils.ts           Effective story vs manual state selection
  shared.ts                Normalization, aliases, defaults & preference bounds
  presets.ts               16 built-in weather, exposure & phenomenon presets
  version.ts               Release metadata & LumiState capabilities
  types.ts                 Shared TypeScript types & wire protocol
  assets/                  Cloud texture sources (cloud_1.png – cloud_6.png)
  ui/
    settings.ts            LumiWeather Studio panel & manual scene editor
    styles.ts              HUD, Studio, mobile & FX styles

assets/audio/              13 bundled 48 kHz stereo ambient loops + ATTRIBUTION.md
docs/images/               README showcase artwork
scripts/                   Frontend bundler (build-frontend.ts) & dist drift guard (check-dist.ts)
dist/                      Committed production bundles loaded directly by Lumiverse (backend.js, frontend.js)
```

### Commands

```bash
bun install
bun run typecheck
bun test
bun run build
bun run check:dist
```

`dist/backend.js` and `dist/frontend.js` are committed because Lumiverse loads them directly from `spindle.json`. After changing anything in `src/`, run `bun run build` and `bun run check:dist` to confirm the committed bundles match a clean build.

---

## Audio credits & license

- **Ambient audio loops:** Bundled stereo loops are sourced from [BigSoundBank](https://bigsoundbank.com) (CC0 1.0 Public Domain), Pixabay Content License contributors, and original CC0 1.0 synthesized loops crafted for LumiWeather. See [`assets/audio/ATTRIBUTION.md`](./assets/audio/ATTRIBUTION.md) for full track-by-track credits.
- **License:** LumiWeather is provided under the [Lumiverse Community License (Version 2.1)](./LICENSE.md).
