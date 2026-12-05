# LumiWeather

LumiWeather is a Lumiverse extension that adds a draggable weather HUD and animated scene ambience to chat.

It is built for story-driven use, not live forecast data. The model controls the scene by emitting a hidden `<weather-state>` tag, and the extension turns that into HUD updates, layered effects, and per-chat weather state.

<img width="364" height="211" alt="image" src="https://github.com/user-attachments/assets/a7baf3e4-b8fa-4d8b-b6f1-a7c903f632c8" />

## Features

- Compact draggable HUD with dynamic styling based on story time, palette, and weather
- Mobile weather launcher with a touch-friendly fullscreen HUD and controls
- Animated ambience that can render behind the chat, in front of the chat, or both
- Story sync mode driven by hidden inline weather tags
- Manual lock mode for overriding the current scene per chat
- Optional multi-day forecast strip projected from the hidden weather tag
- Indoor, sheltered, underground, underwater, and moving-vehicle **exposure awareness** with windowpane condensation/streaking rain, cozy indoor hearth glow, and ocean caustics
- Secondary **atmospheric phenomena** (`aurora`, `blossoms`, `embers`, `ashfall`, `fireflies`, `sandstorm`, `autumn-leaves`, `meteor-shower`, `rainbow`, `eclipse`, `blood-moon`, `heat-haze`, `hail`)
- Dynamic **solar & lunar sky arcs** sweeping across the sky from story time and latitude, with optional **twin fantasy moons**
- Per-chat **world calendar & climate rules** (Gregorian, Day Counter, Fantasy Months, Stardate, hemisphere/latitude selection, climate constraints, and per-location climate memory)
- Chronological **Weather Chronicle (Almanac)** timeline with elapsed days and one-click scene lock/restore
- Quick **story time-stepper** (`+15m`, `+1h`, `+6h`, `Next dawn`, `+1d`) and clickable forecast day jumps
- **Change-aware sensory cues**, configurable **smart sidecar trigger cadence**, and **granular prompt macros** (`{{weather_location}}`, `{{weather_date}}`, `{{weather_time}}`, `{{weather_temp}}`, `{{weather_condition}}`, `{{weather_moon}}`, `{{weather_sunrise}}`, `{{weather_sunset}}`, `{{weather_days_elapsed}}`, `{{weather_forecast}}`, `{{weather_visual_tags}}`)
- Subtle pointer & scroll **depth parallax** (respects reduced motion)
- **Hybrid procedural + sampled WebAudio soundscape** covering all exposures (including underwater hydrophone + bubbles and train/carriage/vessel/road vehicle cabins), all 13 phenomena (hail, autumn leaves, eclipse, blood moon, meteor shower, heat haze, rainbow, etc.), 8 biomes (`coastal`, `nautical`, `water`, `forest`, `urban`, `cozy-interior`, `alpine`, `desert`), acoustic mix presets (`Balanced`, `Cozy ASMR`, `Cinematic`, `Deep Focus / Study`), automatic TTS/voice ducking, background-tab playback toggle, live Active Layers monitor, and a per-chat custom ambient audio loop uploader
- Scene changes blend between palettes and effects instead of swapping instantly
- Per-chat persistence for story state and manual overrides
- Prompt macros for reliable prompt-side weather tag generation
- Clear waiting status when a chat has not emitted its first weather tag

## Prompt Setup

To make the main model emit weather tags consistently, add this to the active character or preset system prompt:

```text
{{weather_tracker}}
```

Optional reference macros:

```text
{{weather_state}}
{{weather_format}}
{{weather_visual_tags}}
```

`{{weather_tracker}}` is the canonical integration macro. `{{weather_visual_tags}}` (and `{{story_weather_visual_tags}}`) expands to comma-separated lighting, sky, weather, lunar, exposure, and phenomenon art descriptors for image generation prompts. The older aliases remain available for existing prompts; the latest assistant weather tag in chat history carries the current state, so `{{weather_state}}` is retained only as a compatibility marker. LumiWeather no longer makes extra generation calls when a tag is missing.

Supported aliases:

- `{{weather_tracker}}`
- `{{story_weather_tracker}}`
- `{{story_weather}}`
- `{{weather_state}}`
- `{{story_weather_state}}`
- `{{weather_format}}`
- `{{story_weather_format}}`
- `{{weather_visual_tags}}`
- `{{story_weather_visual_tags}}`

The legacy `story_weather_*` aliases and technical extension ID remain in place so existing installs and prompts update cleanly under the LumiWeather name.

## Hidden Tag Contract

The assistant should keep all visible prose natural, then end the message with exactly one hidden weather tag:

```html
<weather-state location="Example Location" date="2026-01-15" time="3:00 PM" condition="rain" summary="Steady afternoon rain" temperature="60F" intensity="0.65" wind="breezy" windDirection="west" palette="storm" season="winter" exposure="outdoor" phenomenon="none" forecast="2026-01-16: rain, 58F, lingering showers | 2026-01-17: cloudy, 56F, cool overcast skies | 2026-01-18: clear, 57F, mild winter sunshine"></weather-state>
```

Supported conditions:

- `clear`
- `cloudy`
- `rain`
- `storm`
- `snow`
- `fog`

Condition and attribute names are case-insensitive. Common condition aliases such as `sunny`, `overcast`, `rainy`, `thunderstorm`, `snowy`, and `mist` are normalized to these six values. Dates must be real calendar dates, and times must be valid 12-hour or 24-hour values. Story time is independent of the device's timezone and daylight-saving changes.

### Season and forecast

`season` and `forecast` were added in v1.4. The parser keeps both optional for compatibility, so older tags keep working unchanged. The current tracker instructions ask the model to include a populated `forecast` in every new tag, even when future weather is not mentioned in the visible reply.

- `season` is one of `spring`, `summer`, `autumn`, or `winter`. When it is omitted, the season is derived from the story date.
- `forecast` projects the next three story calendar days by default, with at most five future days total, using dates strictly after the tag's story date. Separate entries with a pipe and format each as `date: condition, temperature, summary`. New generated entries should include all three details. The parser still accepts sparse legacy entries such as `2026-01-17`, drops unparseable entries rather than failing the whole tag, and sorts the projection by date.
- The model uses story-established future weather when available and otherwise projects a plausible outlook from the location, season, current conditions, and temperature. Existing future entries are retained unless the narrative changes the outlook. As the story date advances, elapsed dates are removed and missing days are added to restore the three-day horizon. Stable weather is a valid projection; the model need not invent weather changes or narrate future events. Forecasts describe fictional story weather and do not use live weather data.
- When `forecast` is omitted, the projection already in play is kept. Send `forecast=""` to clear it deliberately.

### Exposure, phenomena, lunar phases, and hybrid soundscape (v1.5–v1.8)

- `exposure` is one of `outdoor` (default), `sheltered`, `indoor`, `underground`, `underwater`, or `vehicle`. Common aliases such as `inside`, `tavern`, `cabin`, `porch`, `balcony`, `cave`, `dungeon`, `submerged`, `train`, and `carriage` are normalized automatically. When `indoor`, `sheltered`, or `vehicle` is active during rain or storm, direct precipitation is softened and a windowpane condensation/rivulet layer renders; `underground` renders subterranean mist and dust motes; `underwater` renders ocean caustics and rising bubbles.
- `phenomenon` is one of `none` (default), `aurora`, `blossoms`, `embers`, `ashfall`, `fireflies`, `sandstorm`, `autumn-leaves`, `meteor-shower`, `rainbow`, `eclipse`, `blood-moon`, `heat-haze`, or `hail`. Common aliases are normalized automatically.
- **Astronomical lunar phase**: Computed automatically from the story date (`YYYY-MM-DD`) across the configured synodic cycle (default 29.53 days, plus an optional second fantasy moon). Clear nights scale moonbeam glow and starlight contrast with the moon's disc illumination (`0..1`).
- **Hybrid WebAudio soundscape**: Combines procedural synthesis with lazily loaded CC0 stereo audio loops (`rain_light`, `rain_heavy`, `rain_window`, `hearth`, `coastal_surf`, `brook`, `gulls`, `foghorn`, `wind_gale`, `night_meadow`, `underwater_current`, `train_cabin`, and `thunder_distant`). Adapts in real time to exposure acoustics (including underwater hydrophone + bubbles, moving vehicle cabins, and wall-occlusion transition sweeps), all 13 phenomena, and 8 biomes (`coastal`, `nautical`, `water`, `forest`, `urban`, `cozy-interior`, `alpine`, `desert`). Includes acoustic mix presets (`Balanced`, `Cozy ASMR`, `Cinematic`, `Deep Focus / Study`), automatic TTS/media ducking, optional background-tab playback, a live Active Layers monitor in Studio, and a per-chat custom ambient loop slot (up to 6 MB, routable to room or exterior acoustics).

Effect placement is user-controlled in settings:

- Back only
- Front only
- Front and back

Supported palettes:

- `dawn`
- `day`
- `dusk`
- `night`
- `storm`
- `mist`
- `snow`

### Scene transitions

Scene changes blend rather than swap. Palette colors and layer opacities are registered CSS custom properties, so they interpolate, and rain density is expressed as a per-particle opacity multiplier so intensity changes read as a swell instead of particles popping in and out.

Blending is skipped when it would fight something else: reduced motion, paused effects, a hidden tab, or an FX layer still fading in. It can also be turned off entirely with **Blend scene changes** in settings.

### HUD clock

The HUD clock follows story time by default. **HUD clock** in settings chooses between:

- **Story time, live in manual lock** — the default; a manual lock shows real time until you resume story sync
- **Always follow real time**
- **Always follow story time**

## How It Works

1. The prompt includes `{{weather_tracker}}`.
2. The model writes its normal reply, then appends one final `<weather-state>` tag.
3. The frontend hides the tag from visible chat.
4. The HUD updates only after the assistant message is complete, so streaming does not mutate the scene mid-reply.
5. The backend stores the normalized weather state per chat.
6. If the model does not emit a weather tag, the current scene remains unchanged and the HUD reports that it is waiting for LumiWeather.

Weather instructions stay constant near the start of the outgoing prompt. Historical assistant weather tags remain in the model's context and carry scene continuity; normal scene updates do not rewrite an early system message. Tags remain hidden in the visible chat.

After LumiBooks has replaced covered history, LumiWeather checks whether the latest surviving assistant tag represents the saved scene. If it is missing or outdated (including after context clipping), a scene reference is appended at the end of the prompt. Manual overrides also use this final reference. This preserves the earlier prompt prefix; changes to a fallback reference can still affect caching at the tail. The visual art macros change with the scene, so use them in image generation prompts rather than an early chat instruction block.

Only completed assistant tags are accepted. Streaming tags and user-authored tags are ignored, and duplicate tags from the same chat message do not update state twice. When a tagged message is deleted, edited, or swiped, LumiWeather rebuilds story state from the latest remaining assistant tag. Rendering older messages keeps the latest scene intact.

## Story Sync vs Manual Lock

### Story Sync

- Uses the AI-provided location, date, time, weather, and scene metadata
- Story time stays fixed to whatever the AI last set
- The scene only changes when the AI sends a new weather tag

### Manual Lock

- Lets you override the current scene for the active chat
- Keeps the override saved until you resume story sync
- The HUD clock can display live real time while manual mode is active

The manual scene editor covers every field a weather tag can carry, including the v1.4 additions:

- **Season** offers `Derived from date` by default, so editing the story date updates the season instead of pinning whatever the old date implied. Pick a season explicitly to override it; selecting `Derived from date` again clears the override. The choice survives saving and reloading. For older saved scenes without override metadata, a season matching the date is treated as derived; a different season is retained as an override.
- **Outlook** takes up to five distinct days, one per line using the same format as the tag attribute, for example `2026-01-16: snow, 30F, heavy flurries`. Leave it empty to clear the projection. Invalid lines, duplicate dates, and extra days are reported before saving.
- All seven scene presets match the tagged form exactly, so a preset you apply by hand shows as active and produces the same scene as a tag would.

Unsaved manual edits stay with the current chat and reset when switching chats. Save failures are shown in the HUD and settings while retaining the draft for retrying. The desktop controls drawer scrolls to keep every control reachable; press Escape to close it. **Pause motion** and **Reduced motion** also apply to the HUD's animated summary, and disabling **Lightning flashes** stops both lightning bolts and scene flashes.

## Installation

1. Copy the repository URL:

```text
https://github.com/Archkr/Lumiverse-StoryWeather
```

2. In Lumiverse:

- Open the `Extensions` tab
- Click `Install`
- Paste the repo URL into the repo URL field
- Click `Install`

3. Enable the extension and grant `interceptor`, `chats`, `chat_mutation`, and `ui_panels` permissions. LumiWeather uses the broadly named `chat_mutation` permission only to read remaining message history after deletes, edits, and swipes; it does not append, update, delete, hide, or swipe chat messages.

4. Open the extension settings panel and confirm the HUD/settings panel loaded correctly.

## Setup

To use story-driven weather generation:

1. Open the character or preset system prompt you want to use.
2. Add this line somewhere in the prompt:

```text
{{weather_tracker}}
```

3. Save the prompt.
4. Start or continue a chat.
5. The assistant should write its visible reply first, then append the hidden `<weather-state>` tag at the end of the message.

If you do not want the model driving the scene, you can skip prompt setup and use `Manual lock` from the HUD or settings panel instead.

On the home screen, the HUD intentionally shows an empty waiting state and effects remain off until a chat is active and that chat has emitted a weather tag.

## Mobile Use

On phones, narrow windows, and coarse-pointer devices, LumiWeather appears as a draggable 40-pixel weather launcher so it does not cover the chat. Tap the launcher to open the existing HUD and scene controls in a fullscreen, scrollable view. Tap **Close** to return to the launcher.

The mobile panel follows the device safe areas and Lumiverse's visual viewport, including the virtual-keyboard inset. Rotating the device or opening settings keeps the current scene and launcher position intact. Desktop continues to use the original compact and expanded floating HUD.

## LumiState interoperability

LumiWeather publishes its normalized visible scene through the public, read-only `lumi_weather.state.current` endpoint. Compatible extensions receive the active chat ID, source-local revision, freshness, scene location, calendar date and time, and weather conditions with provenance.

As of v1.4 and v1.5, the weather condition also carries `season`, `exposure`, `phenomenon`, `lunarPhase`, `moonIllumination`, `visualTags`, and a serialized `forecast` in its `attributes` map, and `lumi_weather.contract.v1` advertises the `forecast`, `solar_time`, `lunar_phase`, `exposure`, `phenomenon`, `visual_tags`, and `ambient_audio` capabilities. The protocol stays `lumi_state.v1` at `schemaVersion: 1`; every addition is of the same shape, so existing readers are unaffected.

Story history is rebuilt with each tag stamped by the timestamp of the message that carried it, so `updatedAt` and `freshness` reflect when the scene was actually written rather than when the history happened to be replayed.

Manual-lock and story-sync transitions both increase the per-chat revision. Returning to story sync also creates a new revision, even when the restored story state is older than the removed manual override.

Publishing is an in-memory state update and never makes an additional generation call.

## Project Layout

```text
src/
  backend.ts        Backend state, macros, prompt interception, chat persistence
  frontend.ts       HUD, message interception, FX mounting, scene updates
  shared.ts         Normalization, defaults, preference bounds
  time-utils.ts     Story date/time parsing, solar arc, palette derivation
  forecast-utils.ts Multi-day projection parsing and serialization
  scene-tokens.ts   Pure palette/opacity token math for the FX layers
  lumi-state.ts     Public LumiState v1 snapshot mapping
  story-history.ts  Story state rebuild and message-timestamp handling
  tag-dedupe.ts     Stable identity for intercepted weather tags
  version.ts        Release metadata and advertised capabilities
  presets.ts        Quick scene presets
  types.ts          Shared types
  ui/
    settings.ts     Extension settings panel
    styles.ts       HUD, settings, and FX styles

dist/
  backend.js
  frontend.js
```

`dist/` is committed because Lumiverse loads those bundles directly. Run `bun run build`, then `bun run check:dist` to confirm the committed bundles match a fresh build. CI runs the typecheck, the test suite, and that drift check.

## Notes

- This extension does not use a live weather API or perform fallback generation.
- The weather is intentionally narrative/state driven.
- The HUD is meant to stay fairly small and readable over chat.
- The settings page exposes both quick prompt guidance and full manual scene controls.
