const DEFAULT_SETTINGS = {
  enabled: true,
  theme: "ivory",
  focusMode: false,
  readingStyle: "original",
  textSize: 16,
  lineSpacing: 1.75,
  readingWidth: 820
};

const enabledControl = document.getElementById("enabled");
const focusControl = document.getElementById("focusMode");
const themeControls = document.querySelectorAll('input[name="theme"]');
const readingStyleControls = document.querySelectorAll(
  'input[name="readingStyle"]'
);
const status = document.getElementById("status");
const rangeSettings = {
  textSize: { min: 14, max: 24, fallback: 16, format: value => `${value} px` },
  lineSpacing: { min: 1.4, max: 2.2, fallback: 1.75, format: value => Number(value).toFixed(2) },
  readingWidth: { min: 600, max: 1000, fallback: 820, format: value => `${value} px` }
};
const persistedRangeValues = { ...DEFAULT_SETTINGS };
let pendingRangeSettings = {};
let rangeSaveTimer = null;
let rangeWriteInProgress = false;
let pendingLiveSettings = {};
let liveUpdateScheduled = false;

function validRangeValue(key, value) {
  const { min, max, fallback } = rangeSettings[key];
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max
    ? value
    : fallback;
}

function updateRangeDisplay(key, value) {
  const control = document.getElementById(key);
  const safeValue = validRangeValue(key, value);
  control.value = String(safeValue);
  document.getElementById(`${key}Value`).value = rangeSettings[key].format(safeValue);
}

function showStatus(message) {
  status.textContent = message;
}

async function saveSetting(key, value) {
  try {
    await chrome.storage.sync.set({ [key]: value });
    if (Object.hasOwn(rangeSettings, key)) persistedRangeValues[key] = value;
    showStatus("Preferences saved");
    return true;
  } catch (error) {
    console.error("PaperColor could not save settings:", error);
    showStatus("Could not save preferences");
    return false;
  }
}

function queueLiveReadingSettings(values) {
  Object.assign(pendingLiveSettings, values);
  if (liveUpdateScheduled) return;
  liveUpdateScheduled = true;

  requestAnimationFrame(async () => {
    liveUpdateScheduled = false;
    const settings = pendingLiveSettings;
    pendingLiveSettings = {};

    try {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      if (tab?.id !== undefined) {
        await chrome.tabs.sendMessage(tab.id, {
          type: "papercolor:live-reading-settings",
          settings
        });
      }
    } catch {
      // The active tab may not have an extension content script (for example, a chrome:// page).
    }
  });
}

function removeUnchangedPendingValues() {
  for (const [key, value] of Object.entries(pendingRangeSettings)) {
    if (persistedRangeValues[key] === value) delete pendingRangeSettings[key];
  }
}

function scheduleRangeSave() {
  clearTimeout(rangeSaveTimer);
  rangeSaveTimer = null;
  if (!rangeWriteInProgress) removeUnchangedPendingValues();
  if (Object.keys(pendingRangeSettings).length === 0) return;

  rangeSaveTimer = setTimeout(() => {
    rangeSaveTimer = null;
    flushPendingRangeSettings();
  }, 1100);
}

async function flushPendingRangeSettings() {
  if (rangeWriteInProgress) return;
  removeUnchangedPendingValues();

  const changes = pendingRangeSettings;
  pendingRangeSettings = {};
  if (Object.keys(changes).length === 0) return;

  let writeSucceeded = false;
  rangeWriteInProgress = true;
  try {
    await chrome.storage.sync.set(changes);
    Object.assign(persistedRangeValues, changes);
    writeSucceeded = true;
    showStatus("Preferences saved");
  } catch (error) {
    console.error("PaperColor could not save reading controls:", error);
    showStatus("Could not save reading controls. Try moving a slider again.");

    // Keep failed values for a later user-triggered retry, unless a newer value exists.
    pendingRangeSettings = { ...changes, ...pendingRangeSettings };
    clearTimeout(rangeSaveTimer);
    rangeSaveTimer = null;
  } finally {
    rangeWriteInProgress = false;
  }

  if (!writeSucceeded) return;

  removeUnchangedPendingValues();
  if (Object.keys(pendingRangeSettings).length === 0) {
    clearTimeout(rangeSaveTimer);
    rangeSaveTimer = null;
  } else if (!rangeSaveTimer) {
    // The debounce elapsed during the write, so flush the newest batch now.
    flushPendingRangeSettings();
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

    const selectedReadingStyle = [...readingStyleControls].find(
      control => control.value === settings.readingStyle
    );

    (selectedReadingStyle || readingStyleControls[0]).checked = true;

    for (const key of Object.keys(rangeSettings)) {
      updateRangeDisplay(key, settings[key]);
      persistedRangeValues[key] = validRangeValue(key, settings[key]);
    }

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

readingStyleControls.forEach(control => {
  control.addEventListener("change", () => {
    if (control.checked) {
      saveSetting("readingStyle", control.value);
    }
  });
});

for (const key of Object.keys(rangeSettings)) {
  document.getElementById(key).addEventListener("input", event => {
    const value = Number(event.currentTarget.value);
    updateRangeDisplay(key, value);
    queueLiveReadingSettings({ [key]: value });
    pendingRangeSettings[key] = value;
    scheduleRangeSave();
  });
}

initializePopup();
