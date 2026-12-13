import { normalizePostUrl } from "../utils/post-url";
const quote = '[role="link"],blockquote,[data-testid="quoteTweet"]';
const header = '[data-testid="User-Name"]';

// Only an outer tweet's own author header can supply the primary timestamp.
// A clickable quote card can contain a second author header and timestamp.
export function inspectPrimary(article: HTMLElement) {
  if (
    !article.isConnected ||
    !article.matches("article") ||
    article.parentElement?.closest("article")
  )
    return { ref: null, reason: "disconnected or nested article" };
  const headers = [...article.querySelectorAll(header)].filter(
    (el) => el.closest("article") === article && !el.closest(quote),
  );
  if (!headers.length && article.matches('ul > li > [role="article"] > article')) {
    const candidates = Array.from(article.querySelectorAll<HTMLAnchorElement>('a[href*="/status/"]')).filter(a =>
      a.closest("article") === article && !a.parentElement?.closest(quote) &&
      a.origin === "https://x.com" && /^\/\w{1,15}\/status\/[1-9]\d{0,19}\/?$/.test(a.pathname));
    const link = candidates[0];
    if (link && candidates.length === 1)
      return {ref: { link, url: normalizePostUrl(link.origin + link.pathname) }, reason: null};
  }
  if (headers.length !== 1)
    return {
      ref: null,
      reason: headers.length
        ? "multiple primary author headers"
        : "no primary author header",
    };
  const links = [
    ...headers[0]!.querySelectorAll<HTMLAnchorElement>("a[href]"),
  ].filter((a) =>
    Array.from(a.querySelectorAll("time")).some(
      (time) =>
        time.closest("article") === article &&
        // X gives its primary timestamp anchor role="link" too.
        !a.parentElement?.closest(quote) &&
        !time.closest('blockquote,[data-testid="quoteTweet"]') &&
        time.closest(header) === headers[0],
    ),
  );
  if (links.length !== 1)
    return {
      ref: null,
      reason: links.length
        ? "multiple primary timestamps"
        : "no primary timestamp",
    };
  const link = links[0]!;
  try {
    return { ref: { link, url: normalizePostUrl(link.href) }, reason: null };
  } catch {
    return { ref: null, reason: "timestamp is not a post permalink" };
  }
}

export function primaryPermalink(article: HTMLElement) {
  return inspectPrimary(article).ref;
}
