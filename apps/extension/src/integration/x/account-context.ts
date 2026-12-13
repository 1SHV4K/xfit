// The global profile navigation link is a context hint supplied by the page.
export const profileSelector = 'a[data-testid="AppTabBar_Profile_Link"],nav a[aria-label="Profile"]';
export const loginSelector = 'a[data-testid="loginButton"]';

export function accountHint(doc: Document): string | null {
  const links = doc.querySelectorAll<HTMLAnchorElement>(profileSelector);
  if (doc.querySelector(loginSelector) || links.length !== 1) return null;
  const link = links[0]!;
  if (
    link.closest('article,[role="article"]') ||
    link.origin !== "https://x.com"
  )
    return null;
  return (
    /^\/([a-z0-9_]{1,15})\/?$/i.exec(link.pathname)?.[1]?.toLowerCase() ?? null
  );
}

export function accountSnapshot() {
  return (
    accountHint(document) ??
    (document.querySelector(loginSelector) ? ":signed-out" : ":unknown")
  );
}
