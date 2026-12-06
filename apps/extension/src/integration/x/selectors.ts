// Live X has no published extension DOM contract. These are fixture-backed candidates.
export const selectors = {
  column: 'main [data-testid="primaryColumn"]',
  heading: 'h1,h2,[role="heading"]',
  feed: 'section[aria-label*="Bookmarks" i], [role="region"][aria-label*="Bookmarks" i]',
  surroundingControls:
    'nav,[role="navigation"],input,[role="search"],[role="searchbox"]',
};
