chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (
    msg.type !== "OPEN_PUBLIC_MEDIA_TEST" ||
    sender.id !== chrome.runtime.id ||
    !sender.tab?.id ||
    new URL(sender.url).pathname !== "/i/history" ||
    new URL(sender.url).origin !== "https://x.com"
  )
    return;
  chrome.sidePanel.open({ tabId: sender.tab.id }).then(
    () => reply(true),
    () => reply(false),
  );
  return true;
});
