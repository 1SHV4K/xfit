export function fixturePostUrl(button: HTMLElement) {
  return button
    .closest("article")
    ?.querySelector<HTMLAnchorElement>("a[data-post]")?.href;
}
