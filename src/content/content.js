(() => {
  const ROOT_CLASS = "papercolor-enabled";
  const FOCUS_CLASS = "papercolor-focus";

  const DEFAULT_SETTINGS = {
    enabled: true,
    theme: "ivory",
    focusMode: false
  };

  const VALID_THEMES = ["ivory", "sepia", "night"];

  function applySettings(settings) {
    const enabled = settings.enabled !== false;

    const theme = VALID_THEMES.includes(settings.theme)
      ? settings.theme
      : DEFAULT_SETTINGS.theme;

    const focusMode = settings.focusMode === true;

    document.documentElement.classList.toggle(
      ROOT_CLASS,
      enabled
    );

    document.documentElement.classList.toggle(
      FOCUS_CLASS,
      enabled && focusMode
    );

    document.documentElement.dataset.papercolorTheme =
      enabled ? theme : "";
  }

  async function initialize() {
    try {
      const settings = await chrome.storage.sync.get(
        DEFAULT_SETTINGS
      );

      applySettings(settings);
    } catch (error) {
      console.error("PaperColor could not load settings:", error);
    }
  }

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "sync") return;
    initialize();
  });

  initialize();
})();
