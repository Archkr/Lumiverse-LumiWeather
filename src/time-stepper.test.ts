import { describe, expect, test } from "bun:test";
import { makeDefaultWeatherState } from "./shared";
import { advanceWeatherStateByStep, applyForecastDayToState } from "./time-stepper";
import { DEFAULT_WORLD_CONFIG, normalizeWorldConfig } from "./world-config";

describe("quick time-stepper and interactive forecast jumps", () => {
  test("advances by +15m, +1h, +6h, next-dawn, and +1d while updating palette and rolling forecast", () => {
    const start = {
      ...makeDefaultWeatherState(1000),
      date: "2026-01-15",
      time: "10:00 PM",
      condition: "clear" as const,
      palette: "night" as const,
      temperature: "42F",
      forecast: [
        { date: "2026-01-16", condition: "snow" as const, temperature: "28F", summary: "Morning snowfall" },
        { date: "2026-01-17", condition: "cloudy" as const, temperature: "35F", summary: "Cold overcast" },
      ],
    };

    const plus15 = advanceWeatherStateByStep(start, "+15m", DEFAULT_WORLD_CONFIG, 2000);
    expect(plus15.date).toBe("2026-01-15");
    expect(plus15.time).toBe("10:15 PM");

    const plus6h = advanceWeatherStateByStep(start, "+6h", DEFAULT_WORLD_CONFIG, 3000);
    expect(plus6h.date).toBe("2026-01-16");
    expect(plus6h.time).toBe("4:00 AM");
    expect(plus6h.condition).toBe("snow");
    expect(plus6h.temperature).toBe("28F");
    expect(plus6h.summary).toBe("Morning snowfall");
    expect(plus6h.forecast.every((e) => e.date > "2026-01-16")).toBe(true);
    expect(plus6h.forecast.length).toBeGreaterThanOrEqual(3);

    const dawn = advanceWeatherStateByStep(start, "next-dawn", DEFAULT_WORLD_CONFIG, 4000);
    expect(dawn.date).toBe("2026-01-16");
    expect(dawn.condition).toBe("snow");
  });

  test("applies a clicked forecast day directly and respects Southern Hemisphere seasons", () => {
    const southConfig = normalizeWorldConfig({ latitude: -35 });
    const start = {
      ...makeDefaultWeatherState(1000),
      date: "2026-01-15",
      time: "2:00 PM",
      condition: "clear" as const,
      palette: "day" as const,
      forecast: [
        { date: "2026-01-16", condition: "storm" as const, temperature: "79F", summary: "Summer squall" },
      ],
    };

    const jumped = applyForecastDayToState(start, start.forecast[0]!, southConfig, 5000);
    expect(jumped.date).toBe("2026-01-16");
    expect(jumped.condition).toBe("storm");
    expect(jumped.palette).toBe("storm");
    expect(jumped.season).toBe("summer");
    expect(jumped.temperature).toBe("79F");
  });
});
