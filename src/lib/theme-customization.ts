export interface ThemeColorPalette {
  id: string;
  label: string;
  primary: string;
  secondary: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
}

export const THEME_COLOR_PRESETS: ThemeColorPalette[] = [
  {
    id: "default",
    label: "Default (MedicsOnline)",
    primary: "#5670CC",
    secondary: "#F67E7D",
    success: "#219653",
    warning: "#faa938",
    danger: "#c03221",
    info: "#08b1ba",
  },
  {
    id: "color-1",
    label: "Sky & Indigo",
    primary: "#00C3F9",
    secondary: "#573BFF",
    success: "#0D953E",
    warning: "#EC7D10",
    danger: "#E30000",
    info: "#07A2C7",
  },
  {
    id: "color-2",
    label: "Slate & Amber",
    primary: "#91969E",
    secondary: "#FD8D00",
    success: "#18B55F",
    warning: "#DB7817",
    danger: "#F53030",
    info: "#05B2DC",
  },
  {
    id: "color-3",
    label: "Crimson & Cobalt",
    primary: "#DB5363",
    secondary: "#366AF0",
    success: "#16DB65",
    warning: "#F79256",
    danger: "#F0544F",
    info: "#2E93B9",
  },
  {
    id: "color-4",
    label: "Tangerine & Violet",
    primary: "#EA6A12",
    secondary: "#6410F1",
    success: "#33C889",
    warning: "#E76F51",
    danger: "#FF5959",
    info: "#64ABC6",
  },
  {
    id: "color-5",
    label: "Rose & Mint",
    primary: "#E586B3",
    secondary: "#25C799",
    success: "#23A16C",
    warning: "#E97B20",
    danger: "#D64141",
    info: "#69CBF0",
  },
];

export interface ThemeCustomizationConfig {
  theme_color: string;
  primary: string;
  secondary: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
  card_style: string;
  header_navbar: string;
  navbar_show: string;
  sidebar_color: string;
  sidebar_type: string[];
  sidebar_menu_style: string;
  sidebar_show: string;
  footer_style: string;
  body_font_family: string;
  heading_font_family: string;
  custom_css_block?: string;
}

export const DEFAULT_CUSTOMIZATION_CONFIG: ThemeCustomizationConfig = {
  theme_color: "default",
  primary: "#5670CC",
  secondary: "#F67E7D",
  success: "#219653",
  warning: "#faa938",
  danger: "#c03221",
  info: "#08b1ba",
  card_style: "card-default",
  header_navbar: "navs-default",
  navbar_show: "iq-navbar",
  sidebar_color: "sidebar-white",
  sidebar_type: [],
  sidebar_menu_style: "sidebar-default navs-rounded-all",
  sidebar_show: "sidebar",
  footer_style: "default",
  body_font_family: "Inter Tight",
  heading_font_family: "Inter Tight",
  custom_css_block: "",
};

function sanitizeHex(raw: unknown, fallback: string): string {
  const s = String(raw || "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s;
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  }
  return fallback;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = sanitizeHex(hex, "#5670CC").slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function tintHex(hex: string, ratioWhite: number): string {
  const [r, g, b] = hexToRgb(hex);
  const tr = Math.round(r + (255 - r) * ratioWhite);
  const tg = Math.round(g + (255 - g) * ratioWhite);
  const tb = Math.round(b + (255 - b) * ratioWhite);
  return `rgb(${tr}, ${tg}, ${tb})`;
}

function shadeHex(hex: string, factor: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgb(${Math.round(r * factor)}, ${Math.round(g * factor)}, ${Math.round(b * factor)})`;
}

export function parseCustomizationFromSettings(
  settings: Record<string, string | undefined>
): ThemeCustomizationConfig {
  const out: ThemeCustomizationConfig = {
    ...DEFAULT_CUSTOMIZATION_CONFIG,
    sidebar_type: [],
  };

  if (settings.customization_json) {
    try {
      const parsed = JSON.parse(settings.customization_json);
      const s = parsed?.setting || parsed;
      if (s && typeof s === "object") {
        if (s.theme_color?.value) out.theme_color = String(s.theme_color.value);
        if (s.card_style?.value) out.card_style = String(s.card_style.value);
        if (s.header_navbar?.value) out.header_navbar = String(s.header_navbar.value);
        if (s.navbar_show?.value) {
          out.navbar_show = Array.isArray(s.navbar_show.value)
            ? s.navbar_show.value.join(" ")
            : String(s.navbar_show.value);
        }
        if (s.sidebar_color?.value) out.sidebar_color = String(s.sidebar_color.value);
        if (Array.isArray(s.sidebar_type?.value)) {
          out.sidebar_type = s.sidebar_type.value.map(String).filter(Boolean);
        } else if (typeof s.sidebar_type?.value === "string" && s.sidebar_type.value.trim()) {
          out.sidebar_type = s.sidebar_type.value.trim().split(/\s+/);
        }
        if (s.sidebar_menu_style?.value) out.sidebar_menu_style = String(s.sidebar_menu_style.value).trim();
        if (s.sidebar_show?.value) {
          out.sidebar_show = Array.isArray(s.sidebar_show.value)
            ? s.sidebar_show.value.join(" ")
            : String(s.sidebar_show.value);
        }
        if (s.footer_style?.value) out.footer_style = String(s.footer_style.value);
        if (s.body_font_family?.value) out.body_font_family = String(s.body_font_family.value);
        if (s.heading_font_family?.value) out.heading_font_family = String(s.heading_font_family.value);

        const colorsMap = s.theme_color?.colors;
        if (colorsMap && typeof colorsMap === "object") {
          if (colorsMap["--{{prefix}}primary"]) out.primary = sanitizeHex(colorsMap["--{{prefix}}primary"], out.primary);
          if (colorsMap["--{{prefix}}secondary"]) out.secondary = sanitizeHex(colorsMap["--{{prefix}}secondary"], out.secondary);
          if (colorsMap["--{{prefix}}success"]) out.success = sanitizeHex(colorsMap["--{{prefix}}success"], out.success);
          if (colorsMap["--{{prefix}}warning"]) out.warning = sanitizeHex(colorsMap["--{{prefix}}warning"], out.warning);
          if (colorsMap["--{{prefix}}danger"]) out.danger = sanitizeHex(colorsMap["--{{prefix}}danger"], out.danger);
          if (colorsMap["--{{prefix}}info"]) out.info = sanitizeHex(colorsMap["--{{prefix}}info"], out.info);
        } else if (out.theme_color && out.theme_color !== "default" && out.theme_color !== "custom") {
          const matchedPreset = THEME_COLOR_PRESETS.find((p) => p.id === out.theme_color);
          if (matchedPreset) {
            out.primary = matchedPreset.primary;
            out.secondary = matchedPreset.secondary;
            out.success = matchedPreset.success;
            out.warning = matchedPreset.warning;
            out.danger = matchedPreset.danger;
            out.info = matchedPreset.info;
          }
        }
      }
    } catch {
      // ignore malformed JSON
    }
  }

  if (settings.root_colors) {
    try {
      const rc = JSON.parse(settings.root_colors);
      if (rc && typeof rc === "object") {
        if (rc["--bs-primary"]) out.primary = sanitizeHex(rc["--bs-primary"], out.primary);
        if (rc["--bs-secondary"]) out.secondary = sanitizeHex(rc["--bs-secondary"], out.secondary);
        if (rc["--bs-success"]) out.success = sanitizeHex(rc["--bs-success"], out.success);
        if (rc["--bs-warning"]) out.warning = sanitizeHex(rc["--bs-warning"], out.warning);
        if (rc["--bs-danger"]) out.danger = sanitizeHex(rc["--bs-danger"], out.danger);
        if (rc["--bs-info"]) out.info = sanitizeHex(rc["--bs-info"], out.info);
      }
    } catch {
      // ignore
    }
  }

  if (settings.theme_color_primary) {
    out.primary = sanitizeHex(settings.theme_color_primary, out.primary);
  }
  if (settings.theme_color_secondary) {
    out.secondary = sanitizeHex(settings.theme_color_secondary, out.secondary);
  }
  if (settings.custom_css_block) {
    out.custom_css_block = String(settings.custom_css_block);
  }

  return out;
}

export function buildRootColorsPayload(cfg: ThemeCustomizationConfig): Record<string, string> {
  const [pr, pg, pb] = hexToRgb(cfg.primary);
  const [sr, sg, sb] = hexToRgb(cfg.secondary);
  const [sur, sug, sub] = hexToRgb(cfg.success);
  const [wr, wg, wb] = hexToRgb(cfg.warning);
  const [dr, dg, db] = hexToRgb(cfg.danger);
  const [ir, ig, ib] = hexToRgb(cfg.info);
  return {
    "--bs-primary": cfg.primary,
    "--bs-primary-rgb": `${pr}, ${pg}, ${pb}`,
    "--bs-primary-bg-subtle": tintHex(cfg.primary, 0.8),
    "--bs-primary-border-subtle": tintHex(cfg.primary, 0.6),
    "--bs-primary-hover-bg": shadeHex(cfg.primary, 0.8),
    "--bs-primary-hover-border": shadeHex(cfg.primary, 0.72),
    "--bs-primary-active-bg": shadeHex(cfg.primary, 0.8),
    "--bs-link-color": cfg.primary,
    "--bs-link-color-rgb": `${pr}, ${pg}, ${pb}`,
    "--bs-link-hover-color": shadeHex(cfg.primary, 0.8),
    "--bs-secondary": cfg.secondary,
    "--bs-secondary-rgb": `${sr}, ${sg}, ${sb}`,
    "--bs-secondary-bg-subtle": tintHex(cfg.secondary, 0.8),
    "--bs-secondary-border-subtle": tintHex(cfg.secondary, 0.6),
    "--bs-secondary-hover-bg": shadeHex(cfg.secondary, 0.8),
    "--bs-secondary-hover-border": shadeHex(cfg.secondary, 0.72),
    "--bs-success": cfg.success,
    "--bs-success-rgb": `${sur}, ${sug}, ${sub}`,
    "--bs-success-bg-subtle": tintHex(cfg.success, 0.8),
    "--bs-warning": cfg.warning,
    "--bs-warning-rgb": `${wr}, ${wg}, ${wb}`,
    "--bs-warning-bg-subtle": tintHex(cfg.warning, 0.8),
    "--bs-danger": cfg.danger,
    "--bs-danger-rgb": `${dr}, ${dg}, ${db}`,
    "--bs-danger-bg-subtle": tintHex(cfg.danger, 0.8),
    "--bs-info": cfg.info,
    "--bs-info-rgb": `${ir}, ${ig}, ${ib}`,
    "--bs-info-bg-subtle": tintHex(cfg.info, 0.8),
  };
}

export function serializePhpCustomizationJson(cfg: ThemeCustomizationConfig): string {
  return JSON.stringify({
    saveLocal: "sessionStorage",
    storeKey: "huisetting",
    setting: {
      app_name: { value: "MedicsOnline" },
      theme_scheme_direction: { value: "ltr" },
      theme_scheme: { value: "light" },
      theme_color: {
        target: "body",
        choices: ["color-1", "color-2", "color-3", "color-4", "color-5", "default", "custom"],
        type: "default",
        value: cfg.theme_color,
        colors: {
          "--{{prefix}}primary": cfg.primary,
          "--{{prefix}}secondary": cfg.secondary,
          "--{{prefix}}success": cfg.success,
          "--{{prefix}}warning": cfg.warning,
          "--{{prefix}}danger": cfg.danger,
          "--{{prefix}}info": cfg.info,
        },
      },
      header_navbar: { value: cfg.header_navbar },
      navbar_show: { value: cfg.navbar_show },
      card_style: { value: cfg.card_style },
      sidebar_color: { value: cfg.sidebar_color },
      sidebar_type: { value: cfg.sidebar_type },
      sidebar_menu_style: { value: cfg.sidebar_menu_style },
      sidebar_show: { value: cfg.sidebar_show },
      footer_style: { value: cfg.footer_style },
      body_font_family: { value: cfg.body_font_family },
      heading_font_family: { value: cfg.heading_font_family },
    },
  });
}

export function buildThemeCssText(cfg: ThemeCustomizationConfig): string {
  const isCustomOrPresetNonDefault =
    cfg.theme_color !== "default" ||
    cfg.primary.toUpperCase() !== "#5670CC" ||
    cfg.secondary.toUpperCase() !== "#F67E7D" ||
    cfg.success.toUpperCase() !== "#219653" ||
    cfg.warning.toUpperCase() !== "#FAA938" ||
    cfg.danger.toUpperCase() !== "#C03221" ||
    cfg.info.toUpperCase() !== "#08B1BA";

  const vars = buildRootColorsPayload(cfg);
  const darkVars = {
    "--bs-primary": cfg.primary,
    "--bs-primary-rgb": vars["--bs-primary-rgb"],
    "--bs-primary-bg-subtle": shadeHex(cfg.primary, 0.2),
    "--bs-primary-border-subtle": shadeHex(cfg.primary, 0.35),
    "--bs-secondary": cfg.secondary,
    "--bs-secondary-rgb": vars["--bs-secondary-rgb"],
    "--bs-secondary-bg-subtle": shadeHex(cfg.secondary, 0.2),
    "--bs-success": cfg.success,
    "--bs-success-rgb": vars["--bs-success-rgb"],
    "--bs-warning": cfg.warning,
    "--bs-warning-rgb": vars["--bs-warning-rgb"],
    "--bs-danger": cfg.danger,
    "--bs-danger-rgb": vars["--bs-danger-rgb"],
    "--bs-info": cfg.info,
    "--bs-info-rgb": vars["--bs-info-rgb"],
    "--kivi-primary": cfg.primary,
    "--kivi-secondary": cfg.secondary,
  };

  const chunks: string[] = [];

  if (isCustomOrPresetNonDefault) {
    const lightRules = Object.entries({
      ...vars,
      "--kivi-primary": cfg.primary,
      "--kivi-secondary": cfg.secondary,
    })
      .map(([k, v]) => `  ${k}: ${v};`)
      .join("\n");
    const darkRules = Object.entries(darkVars)
      .map(([k, v]) => `  ${k}: ${v};`)
      .join("\n");
    chunks.push(
      `html[data-bs-theme="light"][data-bs-theme-color], body[data-bs-theme="light"], html[data-bs-theme="light"] body, :root[data-bs-theme="light"] {\n${lightRules}\n}`
    );
    chunks.push(
      `html[data-bs-theme="dark"][data-bs-theme-color], body[data-bs-theme="dark"], html[data-bs-theme="dark"] body, html.dark[data-bs-theme-color], :root[data-bs-theme="dark"] {\n${darkRules}\n}`
    );
    chunks.push(
      `html body .btn-primary { --bs-btn-bg: ${cfg.primary}; --bs-btn-border-color: ${cfg.primary}; --bs-btn-hover-bg: ${vars["--bs-primary-hover-bg"]}; --bs-btn-hover-border-color: ${vars["--bs-primary-hover-border"]}; --bs-btn-active-bg: ${vars["--bs-primary-active-bg"]}; --bs-btn-active-border-color: ${vars["--bs-primary-hover-border"]}; --bs-btn-disabled-bg: ${cfg.primary}; --bs-btn-disabled-border-color: ${cfg.primary}; }`
    );
    chunks.push(
      `html body .btn-outline-primary { --bs-btn-color: ${cfg.primary}; --bs-btn-border-color: ${cfg.primary}; --bs-btn-hover-bg: ${cfg.primary}; --bs-btn-hover-border-color: ${cfg.primary}; }`
    );
    chunks.push(
      `html body .btn-secondary { --bs-btn-bg: ${cfg.secondary}; --bs-btn-border-color: ${cfg.secondary}; --bs-btn-hover-bg: ${vars["--bs-secondary-hover-bg"]}; --bs-btn-hover-border-color: ${vars["--bs-secondary-hover-border"]}; --bs-btn-active-bg: ${vars["--bs-secondary-hover-bg"]}; --bs-btn-disabled-bg: ${cfg.secondary}; --bs-btn-disabled-border-color: ${cfg.secondary}; }`
    );
    chunks.push(
      `html body .btn-primary-subtle { color: ${cfg.primary}; background-color: ${vars["--bs-primary-bg-subtle"]}; border-color: ${vars["--bs-primary-bg-subtle"]}; }`
    );
    chunks.push(
      `html[data-bs-theme="dark"] body .btn-primary-subtle { color: ${tintHex(cfg.primary, 0.45)}; background-color: ${darkVars["--bs-primary-bg-subtle"]}; border-color: ${darkVars["--bs-primary-border-subtle"]}; }`
    );
  }

  const fontBody = cfg.body_font_family && cfg.body_font_family !== "Inter Tight" ? cfg.body_font_family : "";
  const fontHeading = cfg.heading_font_family && cfg.heading_font_family !== "Inter Tight" ? cfg.heading_font_family : "";
  if (fontBody) {
    chunks.push(`body { font-family: "${fontBody}", "Inter Tight", sans-serif; }`);
  }
  if (fontHeading) {
    chunks.push(`h1, h2, h3, h4, h5, h6, .h1, .h2, .h3, .h4, .h5, .h6 { font-family: "${fontHeading}", "Inter Tight", sans-serif; }`);
  }

  if (cfg.card_style === "card-glass") {
    chunks.push(
      `body.card-glass .card, .backend-wrapper.card-glass .card { background: rgba(var(--bs-body-bg-rgb, 255,255,255), 0.72) !important; backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); border: 1px solid rgba(var(--bs-primary-rgb, 86,112,204), 0.16) !important; }`
    );
  } else if (cfg.card_style === "card-transparent") {
    chunks.push(
      `body.card-transparent .card, .backend-wrapper.card-transparent .card { background: transparent !important; box-shadow: none !important; border: 1px solid var(--bs-border-color) !important; }`
    );
  }

  if (cfg.custom_css_block && cfg.custom_css_block.trim()) {
    chunks.push(cfg.custom_css_block);
  }

  return chunks.join("\n");
}
