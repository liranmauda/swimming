(function () {
  const KEY = "swim-theme";
  const media = window.matchMedia("(prefers-color-scheme: dark)");

  function choice() {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved === "light" || saved === "dark" || saved === "system") return saved;
    } catch (error) {
      return "dark";
    }
    return "dark";
  }

  function resolved(theme) {
    if (theme === "dark" || theme === "light") return theme;
    return media.matches ? "dark" : "light";
  }

  function apply(theme) {
    document.documentElement.dataset.theme = resolved(theme);
    for (const input of document.querySelectorAll('.theme input[name="theme"]')) {
      input.checked = input.value === theme;
    }
  }

  function remember(theme) {
    try {
      localStorage.setItem(KEY, theme);
    } catch (error) {
      /* The page still switches for this visit. */
    }
  }

  apply(choice());

  document.querySelector(".theme")?.addEventListener("change", (event) => {
    const theme = event.target.value;
    if (theme !== "light" && theme !== "dark" && theme !== "system") return;
    remember(theme);
    apply(theme);
  });

  media.addEventListener("change", () => {
    if (choice() === "system") apply("system");
  });
})();
