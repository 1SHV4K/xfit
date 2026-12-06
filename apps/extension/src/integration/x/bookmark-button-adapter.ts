import { isSavedFixtureButton } from "./bookmark-state-adapter";
import { fixturePostUrl } from "./post-context-adapter";
// Test build only. The fixture emits an acknowledgement after its mock save succeeds.
export function observeFixtureSave(
  open: (anchor: HTMLElement, url: string) => void,
) {
  function saved(event: Event) {
    const button = event.target;
    if (!isSavedFixtureButton(button)) return;
    const url = fixturePostUrl(button);
    if (url) open(button, url);
  }
  document.addEventListener("fixture-save-confirmed", saved);
  return () => document.removeEventListener("fixture-save-confirmed", saved);
}
