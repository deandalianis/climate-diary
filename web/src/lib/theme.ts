// The light/dark theme (docs/design/site-shell.md, "Layout and theme").

export type Theme = "light" | "dark";

/** The localStorage key of the visitor's choice. Base.astro's inline script uses the same. */
export const THEME_KEY = "theme";

export function isTheme(value: unknown): value is Theme {
  return value === "light" || value === "dark";
}

/** The theme in use: the visitor's stored choice, else the system setting. */
export function effectiveTheme(stored: Theme | null, systemDark: boolean): Theme {
  return stored ?? (systemDark ? "dark" : "light");
}
