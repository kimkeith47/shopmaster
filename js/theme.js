/* =====================================
   SHOPMASTER — DARK / LIGHT MODE
===================================== */

(() => {
  const KEY = "shopmaster-theme";

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);

    const button = document.querySelector("[data-theme-toggle]");

    if (button) {
      button.textContent =
        theme === "dark" ? "☀" : "☾";
    }

    localStorage.setItem(KEY, theme);
  }

  const savedTheme = localStorage.getItem(KEY) || "dark";
  applyTheme(savedTheme);

  document.addEventListener("click", event => {
    const button = event.target.closest("[data-theme-toggle]");

    if (!button) return;

    const current =
      document.documentElement.getAttribute("data-theme");

    applyTheme(current === "dark" ? "light" : "dark");
  });

  window.ShopMasterTheme = { applyTheme };
})();