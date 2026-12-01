// Loaded synchronously ahead of the popup bundle so a dark popup never
// flashes light. Theme lives in localStorage because chrome.storage only
// reads back async; light is the default when nothing is saved.
try {
  const theme = localStorage.getItem("theme");
  if (theme) document.documentElement.dataset.theme = theme;
} catch {}
