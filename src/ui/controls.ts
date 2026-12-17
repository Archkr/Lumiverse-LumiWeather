import type {
  SpindleComponentsHelper,
  SpindleConnectionOrganizationSnapshot,
  SpindleModelComboboxHandle,
  SpindleNumberStepperHandle,
  SpindleRangeSliderFormat,
  SpindleRangeSliderHandle,
  SpindleSelectHandle,
  SpindleSelectOption,
  SpindleSwitchHandle,
} from "lumiverse-spindle-types";
import type { ConnectionProfileSummary } from "../types";

export interface SwitchControl {
  element: HTMLElement;
  setValue(checked: boolean): void;
  setDisabled(disabled: boolean): void;
  getValue(): boolean;
  destroy(): void;
}

export interface SelectControl {
  element: HTMLElement;
  setValue(value: string): void;
  setOptions(options: SpindleSelectOption[]): void;
  setDisabled(disabled: boolean): void;
  getValue(): string;
  destroy(): void;
}

export interface SliderControl {
  element: HTMLElement;
  setValue(value: number): void;
  setDisabled(disabled: boolean): void;
  getValue(): number;
  destroy(): void;
}

export interface StepperControl {
  element: HTMLElement;
  setValue(value: number): void;
  setDisabled(disabled: boolean): void;
  getValue(): number;
  destroy(): void;
}

export interface ModelComboboxControl {
  element: HTMLElement;
  setValue(value: string): void;
  setConnectionId(connectionId: string | null): void;
  setDisabled(disabled: boolean): void;
  getValue(): string;
  destroy(): void;
}

function sameSelectOptions(a: SpindleSelectOption[], b: SpindleSelectOption[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const left = a[i]!;
    const right = b[i]!;
    if (
      left.value !== right.value ||
      left.label !== right.label ||
      left.sublabel !== right.sublabel ||
      left.group !== right.group ||
      Boolean(left.disabled) !== Boolean(right.disabled)
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Group LLM connection profiles according to the user's Lumiverse folder
 * organization snapshot (`connection-organization-v1`), falling back cleanly
 * to provider grouping when folders are unavailable.
 */
export function buildOrganizedConnectionOptions(
  profiles: ConnectionProfileSummary[],
  organization: SpindleConnectionOrganizationSnapshot | null | undefined,
  options: {
    selectedId?: string | null;
    includeAutoDefault?: boolean;
  } = {},
): SpindleSelectOption[] {
  const byId = new Map<string, ConnectionProfileSummary>();
  for (const profile of profiles) byId.set(profile.id, profile);

  const defaultProfile = profiles.find((profile) => profile.isDefault) ?? null;
  const result: SpindleSelectOption[] = [];

  if (options.includeAutoDefault !== false) {
    result.push({
      value: "",
      label: "Active / default connection",
      sublabel: defaultProfile
        ? `Currently: ${defaultProfile.name}${defaultProfile.model ? ` · ${defaultProfile.model}` : ""}`
        : "Follows your default Lumiverse LLM profile",
      group: "Automatic",
    });
  }

  const toOption = (profile: ConnectionProfileSummary, group: string): SpindleSelectOption => ({
    value: profile.id,
    label: profile.name || profile.id,
    sublabel: [
      profile.provider || null,
      profile.model || null,
      profile.isDefault ? "default" : null,
    ].filter(Boolean).join(" · "),
    group,
  });

  const placed = new Set<string>();

  if (organization && Array.isArray(organization.folders) && organization.folders.length > 0) {
    const hasNamedFolders = organization.folders.some(
      (folder) => typeof folder.name === "string" && folder.name.trim().length > 0,
    );
    if (!hasNamedFolders && Array.isArray(organization.recentConnectionIds) && organization.recentConnectionIds.length > 0) {
      for (const recentId of organization.recentConnectionIds.slice(0, 4)) {
        const profile = byId.get(recentId);
        if (!profile || placed.has(recentId)) continue;
        placed.add(recentId);
        result.push(toOption(profile, "Recently used"));
      }
    }
    for (const folder of organization.folders) {
      const folderGroup = hasNamedFolders
        ? (typeof folder.name === "string" && folder.name.trim() ? folder.name.trim() : "Uncategorized")
        : null;
      for (const id of folder.connectionIds) {
        const profile = byId.get(id);
        if (!profile || placed.has(id)) continue;
        placed.add(id);
        result.push(toOption(profile, folderGroup ?? (profile.provider || "Connections")));
      }
    }
  }

  for (const profile of profiles) {
    if (placed.has(profile.id)) continue;
    placed.add(profile.id);
    result.push(toOption(profile, profile.provider || "Connections"));
  }

  if (options.selectedId && !placed.has(options.selectedId)) {
    result.push({
      value: options.selectedId,
      label: "Saved connection unavailable",
      sublabel: options.selectedId,
      group: "Unavailable",
    });
  }

  return result;
}

export function createSwitchControl(
  components: SpindleComponentsHelper | undefined,
  options: {
    checked: boolean;
    size?: "sm" | "md";
    ariaLabel: string;
    disabled?: boolean;
    onChange: (checked: boolean) => void;
  },
): SwitchControl {
  const slot = document.createElement("div");
  slot.className = "lws-control-slot lws-switch-slot";

  let currentValue = Boolean(options.checked);
  let currentDisabled = Boolean(options.disabled);
  let handle: SpindleSwitchHandle | null = null;
  let fallbackInput: HTMLInputElement | null = null;

  if (components && typeof components.mountSwitch === "function") {
    try {
      handle = components.mountSwitch(slot, {
        checked: currentValue,
        size: options.size ?? "sm",
        disabled: currentDisabled,
        ariaLabel: options.ariaLabel,
        onChange: (next) => {
          currentValue = Boolean(next);
          options.onChange(currentValue);
        },
      });
    } catch {
      handle = null;
    }
  }

  if (!handle) {
    const label = document.createElement("label");
    label.className = "lws-fallback-switch";
    fallbackInput = document.createElement("input");
    fallbackInput.type = "checkbox";
    fallbackInput.checked = currentValue;
    fallbackInput.disabled = currentDisabled;
    fallbackInput.setAttribute("aria-label", options.ariaLabel);
    fallbackInput.addEventListener("change", () => {
      currentValue = fallbackInput!.checked;
      options.onChange(currentValue);
    });
    const track = document.createElement("span");
    track.className = "lws-fallback-switch-track";
    label.append(fallbackInput, track);
    slot.appendChild(label);
  }

  return {
    element: slot,
    setValue(checked) {
      const next = Boolean(checked);
      if (next === currentValue) return;
      currentValue = next;
      if (handle) handle.update({ checked: next });
      else if (fallbackInput) fallbackInput.checked = next;
    },
    setDisabled(disabled) {
      const next = Boolean(disabled);
      if (next === currentDisabled) return;
      currentDisabled = next;
      if (handle) handle.update({ disabled: next });
      else if (fallbackInput) fallbackInput.disabled = next;
    },
    getValue() {
      return currentValue;
    },
    destroy() {
      handle?.destroy();
      handle = null;
    },
  };
}

function populateFallbackSelect(select: HTMLSelectElement, options: SpindleSelectOption[], value: string): void {
  select.innerHTML = "";
  const grouped = new Map<string, SpindleSelectOption[]>();
  const ungrouped: SpindleSelectOption[] = [];

  for (const option of options) {
    if (option.group) {
      const list = grouped.get(option.group) ?? [];
      list.push(option);
      grouped.set(option.group, list);
    } else {
      ungrouped.push(option);
    }
  }

  const appendOption = (parent: HTMLElement, item: SpindleSelectOption) => {
    const node = document.createElement("option");
    node.value = item.value;
    node.textContent = item.sublabel ? `${item.label} (${item.sublabel})` : item.label;
    node.disabled = Boolean(item.disabled);
    parent.appendChild(node);
  };

  for (const item of ungrouped) appendOption(select, item);
  for (const [group, items] of grouped) {
    const optgroup = document.createElement("optgroup");
    optgroup.label = group;
    for (const item of items) appendOption(optgroup, item);
    select.appendChild(optgroup);
  }

  select.value = value;
}

export function createSelectControl(
  components: SpindleComponentsHelper | undefined,
  options: {
    value: string;
    options: SpindleSelectOption[];
    ariaLabel: string;
    placeholder?: string;
    searchThreshold?: number;
    disabled?: boolean;
    onChange: (value: string) => void;
  },
): SelectControl {
  const slot = document.createElement("div");
  slot.className = "lws-control-slot lws-select-slot";

  let currentValue = options.value;
  let currentOptions = [...options.options];
  let currentDisabled = Boolean(options.disabled);
  let handle: SpindleSelectHandle | null = null;
  let fallbackSelect: HTMLSelectElement | null = null;

  if (components && typeof components.mountSelect === "function") {
    try {
      handle = components.mountSelect(slot, {
        value: currentValue,
        options: currentOptions,
        ariaLabel: options.ariaLabel,
        placeholder: options.placeholder,
        searchThreshold: options.searchThreshold ?? 8,
        disabled: currentDisabled,
        portal: true,
        onChange: (next) => {
          currentValue = next;
          options.onChange(next);
        },
      });
    } catch {
      handle = null;
    }
  }

  if (!handle) {
    fallbackSelect = document.createElement("select");
    fallbackSelect.className = "lws-select";
    fallbackSelect.setAttribute("aria-label", options.ariaLabel);
    fallbackSelect.disabled = currentDisabled;
    populateFallbackSelect(fallbackSelect, currentOptions, currentValue);
    fallbackSelect.addEventListener("change", () => {
      currentValue = fallbackSelect!.value;
      options.onChange(currentValue);
    });
    slot.appendChild(fallbackSelect);
  }

  return {
    element: slot,
    setValue(value) {
      if (value === currentValue) return;
      currentValue = value;
      if (handle) handle.update({ value });
      else if (fallbackSelect) fallbackSelect.value = value;
    },
    setOptions(nextOptions) {
      if (sameSelectOptions(currentOptions, nextOptions)) return;
      currentOptions = [...nextOptions];
      if (handle) handle.update({ options: currentOptions, value: currentValue });
      else if (fallbackSelect) populateFallbackSelect(fallbackSelect, currentOptions, currentValue);
    },
    setDisabled(disabled) {
      const next = Boolean(disabled);
      if (next === currentDisabled) return;
      currentDisabled = next;
      if (handle) handle.update({ disabled: next });
      else if (fallbackSelect) fallbackSelect.disabled = next;
    },
    getValue() {
      return currentValue;
    },
    destroy() {
      handle?.destroy();
      handle = null;
    },
  };
}

function formatSliderDisplay(value: number, format?: SpindleRangeSliderFormat): string {
  const decimals = format?.decimals ?? 0;
  const formatted = decimals > 0 ? value.toFixed(decimals) : String(Math.round(value));
  return `${format?.prefix ?? ""}${formatted}${format?.suffix ?? ""}`;
}

export function createSliderControl(
  components: SpindleComponentsHelper | undefined,
  options: {
    label: string;
    hint?: string;
    min: number;
    max: number;
    step: number;
    value: number;
    integer?: boolean;
    format?: SpindleRangeSliderFormat;
    disabled?: boolean;
    onDragValue?: (value: number | null) => void;
    onCommit: (value: number) => void;
  },
): SliderControl {
  const slot = document.createElement("div");
  slot.className = "lws-control-slot lws-slider-slot";

  let currentValue = options.value;
  let currentDisabled = Boolean(options.disabled);
  let handle: SpindleRangeSliderHandle | null = null;
  let fallbackInput: HTMLInputElement | null = null;
  let fallbackValueEl: HTMLSpanElement | null = null;

  if (components && typeof components.mountRangeSlider === "function") {
    try {
      handle = components.mountRangeSlider(slot, {
        min: options.min,
        max: options.max,
        step: options.step,
        value: currentValue,
        integer: options.integer,
        label: options.label,
        hint: options.hint,
        format: options.format,
        disabled: currentDisabled,
        onDragValue: (live) => {
          options.onDragValue?.(live);
        },
        onCommit: (next) => {
          currentValue = next;
          options.onCommit(next);
        },
      });
    } catch {
      handle = null;
    }
  }

  if (!handle) {
    const wrap = document.createElement("div");
    wrap.className = "lws-fallback-slider";
    const head = document.createElement("div");
    head.className = "lws-fallback-slider-head";
    const title = document.createElement("span");
    title.className = "lws-field-label";
    title.textContent = options.label;
    fallbackValueEl = document.createElement("span");
    fallbackValueEl.className = "lws-slider-value";
    fallbackValueEl.textContent = formatSliderDisplay(currentValue, options.format);
    head.append(title, fallbackValueEl);

    fallbackInput = document.createElement("input");
    fallbackInput.type = "range";
    fallbackInput.className = "lws-range";
    fallbackInput.min = String(options.min);
    fallbackInput.max = String(options.max);
    fallbackInput.step = String(options.step);
    fallbackInput.value = String(currentValue);
    fallbackInput.disabled = currentDisabled;
    fallbackInput.setAttribute("aria-label", options.label);
    fallbackInput.addEventListener("input", () => {
      const next = Number(fallbackInput!.value);
      currentValue = next;
      fallbackValueEl!.textContent = formatSliderDisplay(next, options.format);
      options.onDragValue?.(next);
    });
    fallbackInput.addEventListener("change", () => {
      const next = Number(fallbackInput!.value);
      currentValue = next;
      fallbackValueEl!.textContent = formatSliderDisplay(next, options.format);
      options.onCommit(next);
    });

    wrap.append(head, fallbackInput);
    if (options.hint) {
      const hint = document.createElement("p");
      hint.className = "lws-hint";
      hint.textContent = options.hint;
      wrap.appendChild(hint);
    }
    slot.appendChild(wrap);
  }

  return {
    element: slot,
    setValue(value) {
      if (Math.abs(value - currentValue) < 1e-6) return;
      currentValue = value;
      if (handle) handle.update({ value });
      else if (fallbackInput && fallbackValueEl) {
        if (document.activeElement !== fallbackInput) fallbackInput.value = String(value);
        fallbackValueEl.textContent = formatSliderDisplay(value, options.format);
      }
    },
    setDisabled(disabled) {
      const next = Boolean(disabled);
      if (next === currentDisabled) return;
      currentDisabled = next;
      if (handle) handle.update({ disabled: next });
      else if (fallbackInput) fallbackInput.disabled = next;
    },
    getValue() {
      return currentValue;
    },
    destroy() {
      handle?.destroy();
      handle = null;
    },
  };
}

export function createStepperControl(
  components: SpindleComponentsHelper | undefined,
  options: {
    value: number;
    min: number;
    max: number;
    step?: number;
    integer?: boolean;
    ariaLabel: string;
    disabled?: boolean;
    onChange: (value: number) => void;
  },
): StepperControl {
  const slot = document.createElement("div");
  slot.className = "lws-control-slot lws-stepper-slot";

  let currentValue = options.value;
  let currentDisabled = Boolean(options.disabled);
  let handle: SpindleNumberStepperHandle | null = null;
  let fallbackInput: HTMLInputElement | null = null;

  if (components && typeof components.mountNumberStepper === "function") {
    try {
      handle = components.mountNumberStepper(slot, {
        value: currentValue,
        min: options.min,
        max: options.max,
        step: options.step ?? 1,
        integer: options.integer ?? false,
        allowEmpty: false,
        disabled: currentDisabled,
        onChange: (next) => {
          if (typeof next !== "number" || !Number.isFinite(next)) return;
          currentValue = next;
          options.onChange(next);
        },
      });
    } catch {
      handle = null;
    }
  }

  if (!handle) {
    fallbackInput = document.createElement("input");
    fallbackInput.type = "number";
    fallbackInput.className = "lws-input";
    fallbackInput.min = String(options.min);
    fallbackInput.max = String(options.max);
    fallbackInput.step = String(options.step ?? 1);
    fallbackInput.value = String(currentValue);
    fallbackInput.disabled = currentDisabled;
    fallbackInput.setAttribute("aria-label", options.ariaLabel);
    fallbackInput.addEventListener("change", () => {
      const parsed = Number(fallbackInput!.value);
      if (!Number.isFinite(parsed)) return;
      const clamped = Math.min(options.max, Math.max(options.min, parsed));
      currentValue = options.integer ? Math.round(clamped) : clamped;
      fallbackInput!.value = String(currentValue);
      options.onChange(currentValue);
    });
    slot.appendChild(fallbackInput);
  }

  return {
    element: slot,
    setValue(value) {
      if (Math.abs(value - currentValue) < 1e-6) return;
      currentValue = value;
      if (handle) handle.update({ value });
      else if (fallbackInput && document.activeElement !== fallbackInput) {
        fallbackInput.value = String(value);
      }
    },
    setDisabled(disabled) {
      const next = Boolean(disabled);
      if (next === currentDisabled) return;
      currentDisabled = next;
      if (handle) handle.update({ disabled: next });
      else if (fallbackInput) fallbackInput.disabled = next;
    },
    getValue() {
      return currentValue;
    },
    destroy() {
      handle?.destroy();
      handle = null;
    },
  };
}

export function createModelComboboxControl(
  components: SpindleComponentsHelper | undefined,
  options: {
    value: string;
    connectionId: string | null;
    placeholder?: string;
    browseHint?: string;
    disabled?: boolean;
    onChange: (value: string) => void;
  },
): ModelComboboxControl {
  const slot = document.createElement("div");
  slot.className = "lws-control-slot lws-model-slot";

  let currentValue = options.value;
  let currentConnectionId = options.connectionId;
  let currentDisabled = Boolean(options.disabled);
  let handle: SpindleModelComboboxHandle | null = null;
  let fallbackInput: HTMLInputElement | null = null;

  const buildRef = (id: string | null) => (id ? { kind: "llm" as const, id } : { kind: "llm" as const });

  if (components && typeof components.mountModelCombobox === "function") {
    try {
      handle = components.mountModelCombobox(slot, {
        value: currentValue,
        connection: buildRef(currentConnectionId),
        appearance: "compact",
        placeholder: options.placeholder ?? "Use profile default model",
        browseHint: options.browseHint ?? "Leave empty to use the selected profile's default model.",
        emptyMessage: "No models returned for this connection profile.",
        disabled: currentDisabled,
        onChange: (next) => {
          const trimmed = next.trim();
          currentValue = trimmed;
          options.onChange(trimmed);
        },
      });
    } catch {
      handle = null;
    }
  }

  if (!handle) {
    fallbackInput = document.createElement("input");
    fallbackInput.type = "text";
    fallbackInput.className = "lws-input";
    fallbackInput.value = currentValue;
    fallbackInput.disabled = currentDisabled;
    fallbackInput.placeholder = options.placeholder ?? "Optional model ID override";
    fallbackInput.addEventListener("input", () => {
      currentValue = fallbackInput!.value.trim();
      options.onChange(currentValue);
    });
    slot.appendChild(fallbackInput);
  }

  return {
    element: slot,
    setValue(value) {
      if (value === currentValue) return;
      currentValue = value;
      if (handle) handle.update({ value });
      else if (fallbackInput && document.activeElement !== fallbackInput) {
        fallbackInput.value = value;
      }
    },
    setConnectionId(connectionId) {
      if (connectionId === currentConnectionId) return;
      currentConnectionId = connectionId;
      if (handle) handle.update({ connection: buildRef(connectionId) });
    },
    setDisabled(disabled) {
      const next = Boolean(disabled);
      if (next === currentDisabled) return;
      currentDisabled = next;
      if (handle) handle.update({ disabled: next });
      else if (fallbackInput) fallbackInput.disabled = next;
    },
    getValue() {
      return currentValue;
    },
    destroy() {
      handle?.destroy();
      handle = null;
    },
  };
}
