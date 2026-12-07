// This control exists only in the standalone side-panel experiment.
const openButton = document.createElement("button");
openButton.textContent = "Open public media test";
openButton.style.cssText = "position:fixed;right:8px;bottom:8px;z-index:9999";
openButton.onclick = async () => {
  if (location.pathname === "/i/history")
    await chrome.runtime.sendMessage({ type: "OPEN_PUBLIC_MEDIA_TEST" });
};
document.body.append(openButton);
