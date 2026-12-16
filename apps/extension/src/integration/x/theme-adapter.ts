import type { Preferences } from "@xbm/shared";
let appearance: Preferences["appearance"] = "auto";
export function setAppearance(value: Preferences["appearance"]) {
  appearance = value;
  document.querySelectorAll<HTMLElement>("x-bookmark-library,x-bookmark-picker,x-bookmark-dock")
    .forEach(host => host.dataset.appearance = value);
}
export function applyShadowStyles(shadow: ShadowRoot, css: string) {
  shadow.host.setAttribute("data-appearance",appearance);
  const style = document.createElement("style");
  style.textContent = css;
  shadow.append(style);
}
