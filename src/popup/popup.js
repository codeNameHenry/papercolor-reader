const DEFAULT_SETTINGS = {
  enabled: true,
  theme: "ivory",
  focusMode: false
};

const enabledControl = document.getElementById("enabled");
const focusControl = document.getElementById("focusMode");
const themeControls = document.querySelectorAll('input[name="theme"]');
const status = document.getElementById("status");

function showStatus(message) {
  status.textContent = message;
}

async function saveSetting(key, value) {
  try {
    await chrome.storage.sync.set({ [key]: value });
    showStatus("Preferences saved");
  } catch (error) {
    console.error("PaperColor could not save settings:", error);
    showStatus("Could not save preferences");
  }
}

async function initializePopup() {
  try {
    const settings = await chrome.storage.sync.get(DEFAULT_SETTINGS);

    enabledControl.checked = settings.enabled !== false;
    focusControl.checked = settings.focusMode === true;

    const selectedTheme = [...themeControls].find(
      control => control.value === settings.theme
    );

    (selectedTheme || themeControls[0]).checked = true;

    showStatus("Preferences ready");
  } catch (error) {
    console.error("PaperColor could not load settings:", error);
    showStatus("Could not load preferences");
  }
}

enabledControl.addEventListener("change", () => {
  saveSetting("enabled", enabledControl.checked);
});

focusControl.addEventListener("change", () => {
  saveSetting("focusMode", focusControl.checked);
});

themeControls.forEach(control => {
  control.addEventListener("change", () => {
    if (control.checked) {
      saveSetting("theme", control.value);
    }
  });
});

initializePopup();
