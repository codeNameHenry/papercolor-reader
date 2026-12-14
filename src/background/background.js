const DEFAULT_SETTINGS = {
  enabled: true,
  theme: "ivory",
  focusMode: false,
  readingStyle: "original",
  textSize: 16,
  lineSpacing: 1.75,
  readingWidth: 820,
  diagnosticsEnabled: false
};

chrome.runtime.onInstalled.addListener(async () => {
  try {
    const stored = await chrome.storage.sync.get(
      Object.keys(DEFAULT_SETTINGS)
    );

    const missingSettings = {};

    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
      if (stored[key] === undefined) {
        missingSettings[key] = value;
      }
    }

    if (Object.keys(missingSettings).length > 0) {
      await chrome.storage.sync.set(missingSettings);
    }

    console.log("PaperColor Reader settings initialized.");
  } catch (error) {
    console.error("PaperColor initialization failed:", error);
  }
});
