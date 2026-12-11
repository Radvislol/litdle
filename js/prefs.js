// Applies the saved theme and colours before the page paints, so a chosen theme doesn't flash.
(() => {
  try {
    const s = JSON.parse(localStorage.getItem("litdle:settings")) || {}, r = document.documentElement;
    if (s.theme === "light" || s.theme === "dark") r.dataset.theme = s.theme;
    if (s.palette === "contrast") r.dataset.palette = "contrast";
  } catch { /* storage unavailable: defaults */ }
})();
