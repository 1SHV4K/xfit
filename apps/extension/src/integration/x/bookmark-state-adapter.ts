export function isSavedFixtureButton(
  target: EventTarget | null,
): target is HTMLButtonElement {
  return (
    target instanceof HTMLButtonElement &&
    target.matches('[data-mock-bookmark][aria-pressed="true"]')
  );
}
