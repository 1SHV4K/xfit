// Inspect the real signed-out document. The candidate uses reserved .test and
// carries no post identifier. No request interception or response modification.
import { chromium } from "playwright-core";
const browser = await chromium.launch({
  executablePath: chromium.executablePath(),
});
try {
  const page = await browser.newPage();
  page.on("console", (m) => {
    if (/frame-src|Framing.*violates/i.test(m.text()))
      console.log(m.text().slice(0, 450));
  });
  for (const url of [
    "https://x.com/i/history",
    "https://x.com/i/jf/onboarding/web",
    "https://x.com/",
  ]) {
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 20000 });
      if (new URL(page.url()).origin === "https://x.com") break;
    } catch (e) {
      console.log(
        "Navigation",
        new URL(url).pathname,
        String(e.message).split("\n")[0],
      );
    }
  }
  if (new URL(page.url()).origin !== "https://x.com")
    console.log("No live X document available");
  else
    console.log(
      await page.evaluate(async () => {
        const url = new URL(location.href);
        const violation = await new Promise((resolve) => {
          window.addEventListener("securitypolicyviolation", (e) => {
            if (e.blockedURI.includes("renderer.test"))
              resolve({
                directive: e.effectiveDirective,
                disposition: e.disposition,
              });
          });
          const frame = document.createElement("iframe");
          frame.referrerPolicy = "no-referrer";
          frame.src = "https://renderer.test/";
          document.body.append(frame);
          setTimeout(() => {
            frame.remove();
            resolve(null);
          }, 4000);
        });
        return { path: url.pathname, violation };
      }),
    );
} finally {
  await browser.close();
}
