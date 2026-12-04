import { browser } from "wxt/browser";

/**
 * Sitios que la extensión necesita. En Firefox/Zen (MV3) no se conceden al instalar:
 * sin ellos el botón no aparece en leetcode.com.
 */
export const ORIGINS = ["*://leetcode.com/*", "http://127.0.0.1:27412/*"];

export function hasOrigins(): Promise<boolean> {
  return browser.permissions.contains({ origins: ORIGINS });
}

/** Tiene que llamarse desde un clic del usuario. */
export function requestOrigins(): Promise<boolean> {
  return browser.permissions.request({ origins: ORIGINS });
}
