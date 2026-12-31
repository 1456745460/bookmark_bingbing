(() => {
  const KEY_STORAGE = "startpage.privateKey";
  const root = document.documentElement;

  let saved = false;
  try {
    const theme = localStorage.getItem("startpage.theme");
    root.dataset.theme = theme === "light" || theme === "dark"
      ? theme
      : window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    saved = Boolean(localStorage.getItem(KEY_STORAGE)) && !sessionStorage.getItem("startpage.locked");
  } catch {
    /* storage unavailable: fall back to showing the lock screen */
  }
  if (!saved) return;

  // The lock screen stays hidden while app.js decrypts with the saved key.
  root.dataset.savedKey = "1";
  window.setTimeout(() => {
    if (root.dataset.savedKey === "1") delete root.dataset.savedKey;
  }, 5000);
})();
