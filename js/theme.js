(function () {
  var storageKey = "theme";

  function getPreferred() {
    try {
      var saved = localStorage.getItem(storageKey);
      if (saved === "dark" || saved === "light") return saved;
    } catch (e) {}
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
  }

  applyTheme(getPreferred());

  window.__setSiteTheme = function (theme) {
    applyTheme(theme);
    try {
      localStorage.setItem(storageKey, theme);
    } catch (e) {}
  };
})();
