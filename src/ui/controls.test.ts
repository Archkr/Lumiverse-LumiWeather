import { describe, expect, test } from "bun:test";
import type { SpindleConnectionOrganizationSnapshot } from "lumiverse-spindle-types";
import type { ConnectionProfileSummary } from "../types";
import { buildOrganizedConnectionOptions } from "./controls";
import { LUMIWEATHER_GUIDE } from "./guide";
import { STUDIO_DRAWER_CSS } from "./studio-styles";

describe("buildOrganizedConnectionOptions", () => {
  const profiles: ConnectionProfileSummary[] = [
    { id: "conn-1", name: "Nano Fast", provider: "nanogpt", model: "deepseek-v4.1-flash", isDefault: true },
    { id: "conn-2", name: "OpenRouter Mini", provider: "openrouter", model: "gemini-flash", isDefault: false },
    { id: "conn-3", name: "Local Llama", provider: "ollama", model: "llama-3.3", isDefault: false },
  ];

  test("groups profiles by Lumiverse named folders when organization snapshot provides folders", () => {
    const org: SpindleConnectionOrganizationSnapshot = {
      kind: "llm",
      revision: "3",
      connections: [],
      folders: [
        { id: "f1", name: "Fast Sidecars", connectionIds: ["conn-2", "conn-1"] },
        { id: "f2", name: "", connectionIds: ["conn-3"] },
      ],
      recentConnectionIds: ["conn-1"],
    };

    const options = buildOrganizedConnectionOptions(profiles, org, { selectedId: "conn-2" });
    expect(options[0]).toMatchObject({ value: "", group: "Automatic" });
    expect(options[1]).toMatchObject({ value: "conn-2", label: "OpenRouter Mini", group: "Fast Sidecars" });
    expect(options[2]).toMatchObject({ value: "conn-1", label: "Nano Fast", group: "Fast Sidecars" });
    expect(options[3]).toMatchObject({ value: "conn-3", label: "Local Llama", group: "Uncategorized" });
  });

  test("falls back to Recently used + provider groups when folders are unnamed", () => {
    const org: SpindleConnectionOrganizationSnapshot = {
      kind: "llm",
      revision: "1",
      connections: [],
      folders: [{ id: "f0", name: "", connectionIds: ["conn-1", "conn-2", "conn-3"] }],
      recentConnectionIds: ["conn-3"],
    };

    const options = buildOrganizedConnectionOptions(profiles, org);
    expect(options.find((o) => o.value === "conn-3")?.group).toBe("Recently used");
    expect(options.find((o) => o.value === "conn-1")?.group).toBe("nanogpt");
    expect(options.find((o) => o.value === "conn-2")?.group).toBe("openrouter");
  });

  test("preserves an unavailable saved connection ID so users can see and change it", () => {
    const options = buildOrganizedConnectionOptions(profiles, null, { selectedId: "deleted-conn" });
    expect(options.find((o) => o.value === "deleted-conn")).toMatchObject({
      label: "Saved connection unavailable",
      sublabel: "deleted-conn",
      group: "Unavailable",
    });
  });
});

describe("LumiWeather Studio drawer assets", () => {
  test("studio CSS uses semantic Lumiverse tokens with Liquid Glass and Efficiency Mode support", () => {
    expect(STUDIO_DRAWER_CSS).toContain("container: lws / inline-size;");
    expect(STUDIO_DRAWER_CSS).toContain("html[data-glass] .lws-tabs");
    expect(STUDIO_DRAWER_CSS).toContain("var(--lcs-liquid-filter, )");
    expect(STUDIO_DRAWER_CSS).toContain('html[data-rendering-mode="efficiency"]');
    expect(STUDIO_DRAWER_CSS).toContain("--lumiverse-font-scale");
    // Must not reintroduce the legacy hardcoded navy palette
    expect(STUDIO_DRAWER_CSS).not.toContain("#101827");
    expect(STUDIO_DRAWER_CSS).not.toContain("#162842");
  });

  test("multi-page drawer guide defines index and topic pages", () => {
    expect(LUMIWEATHER_GUIDE.title).toContain("LumiWeather");
    expect(LUMIWEATHER_GUIDE.pages?.map((p) => p.path)).toEqual([
      "tracking.md",
      "atmosphere.md",
      "world.md",
    ]);
  });
});
