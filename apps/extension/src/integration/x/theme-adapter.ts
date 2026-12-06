// Inherit the site's text color and color scheme on every repaint, including theme changes.
export function applyShadowStyles(shadow: ShadowRoot, css: string) {
  const style = document.createElement("style");
  style.textContent = css;
  shadow.append(style);
}
