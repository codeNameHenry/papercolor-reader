(() => {
  const ROOT_CLASS = "papercolor-enabled";
  const FOCUS_CLASS = "papercolor-focus";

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

  const VALID_THEMES = ["ivory", "sepia", "night", "ancient"];
  const VALID_READING_STYLES = ["original", "book", "modern"];
  const NUMERIC_SETTINGS = {
    textSize: { min: 14, max: 24 },
    lineSpacing: { min: 1.4, max: 2.2 },
    readingWidth: { min: 600, max: 1000 }
  };

  const PROTECTED_SELECTOR = [
    "img", "picture", "video", "audio", "canvas",
    "svg", "iframe", "object", "embed",
    "pre", "code", "kbd", "samp",
    "input", "textarea", "select", "option",
    "button", "[role='button']",
    "[contenteditable='true']",
    "[data-papercolor-protect]"
  ].join(",");

  const TEXT_TAGS = new Set([
    "P", "SPAN", "DIV", "LI",
    "H1", "H2", "H3", "H4", "H5", "H6",
    "BLOCKQUOTE", "DT", "DD",
    "TH", "TD", "LABEL",
    "FIGCAPTION", "SUMMARY"
  ]);

  const OWNED_ATTRIBUTES = [
    "data-papercolor-surface",
    "data-papercolor-text",
    "data-papercolor-link",
    "data-papercolor-border",
    "data-papercolor-reading-area"
  ];

  let settings = { ...DEFAULT_SETTINGS };
  let observer = null;
  let enabled = false;
  let readingAreaUpdateQueued = false;
  const ownedAttributes = new Map(
    OWNED_ATTRIBUTES.map(attribute => [attribute, new Map()])
  );
  const headingColorSnapshots = new Map();
  const readingStyleSnapshots = new Map();
  const rootAttributeSnapshots = new Map();
  const rootClassSnapshots = new Map();
  const diagnosticAnalyzer = globalThis.PaperColorIntelligence.createDiagnostics(
    document,
    getComputedStyle,
    { maxSamples: 8 }
  );
  const diagnosticRefreshRoots = new Set();
  let diagnosticRefreshTimer = null;
  let diagnosticInitialized = false;
  let diagnosticListenersStarted = false;
  let lastDiagnosticSignature = "";

  function publishDiagnostics() {
    const report = diagnosticAnalyzer.getReport(settings.theme);
    const signature = JSON.stringify(report);
    if (signature === lastDiagnosticSignature) return;
    lastDiagnosticSignature = signature;

    console.groupCollapsed(`[PaperColor Reader] diagnostics — ${settings.theme}`);
    console.info("Summary", report.summary);
    console.table(Object.entries(report.roleCounts).map(([role, count]) => ({ role, count })));
    console.info("Representative analyzed colors", report.samples.analyzed);
    console.info("Insufficient contrast examples", report.samples.lowContrast);
    console.info("Unknown background examples", report.samples.unknownBackground);
    console.info("Uncertain analysis examples", report.samples.uncertain);
    console.info("Deliberately excluded examples", report.samples.excluded);
    console.info(report.note);
    console.groupEnd();
  }

  globalThis.PaperColorReaderDiagnostics = {
    getReport: () => diagnosticAnalyzer.getReport(settings.theme),
    refresh: () => {
      diagnosticAnalyzer.scanDocument();
      lastDiagnosticSignature = "";
      publishDiagnostics();
      return diagnosticAnalyzer.getReport(settings.theme);
    }
  };

  function queueDiagnosticRefresh(root) {
    if (!diagnosticInitialized || settings.diagnosticsEnabled !== true) return;
    if (!root) root = document.documentElement;
    if (root.nodeType === Node.TEXT_NODE) root = root.parentElement;
    if (!root || root.nodeType !== Node.ELEMENT_NODE) root = document.documentElement;

    for (const existing of diagnosticRefreshRoots) {
      if (existing === root || existing.contains(root)) return;
    }
    for (const existing of diagnosticRefreshRoots) {
      if (root.contains(existing)) diagnosticRefreshRoots.delete(existing);
    }
    diagnosticRefreshRoots.add(root);

    scheduleDiagnosticReport();
  }

  function scheduleDiagnosticReport() {
    if (diagnosticRefreshTimer) return;
    diagnosticRefreshTimer = setTimeout(() => {
      diagnosticRefreshTimer = null;
      const roots = [...diagnosticRefreshRoots];
      diagnosticRefreshRoots.clear();
      roots.forEach(changedRoot => {
        if (changedRoot.isConnected) diagnosticAnalyzer.refreshSubtree(changedRoot);
        else diagnosticAnalyzer.removeSubtree(changedRoot);
      });
      publishDiagnostics();
    }, 750);
  }

  function updateDiagnosticsForMutations(mutations) {
    if (!diagnosticInitialized || settings.diagnosticsEnabled !== true) return;
    let changed = false;
    for (const mutation of mutations) {
      if (mutation.type === "childList") {
        mutation.removedNodes.forEach(node => diagnosticAnalyzer.removeSubtree(node));
        // Refresh the parent as well as its current descendants. A text node
        // can be inserted or removed without any element being added, which
        // changes the parent's text classification and contrast sample.
        queueDiagnosticRefresh(mutation.target);
        if (mutation.addedNodes.length || mutation.removedNodes.length) changed = true;
      } else if (mutation.type === "characterData") {
        const parent = mutation.target.parentElement;
        queueDiagnosticRefresh(["STYLE", "SCRIPT"].includes(parent?.tagName)
          ? document.documentElement
          : parent);
        changed = true;
      } else if (mutation.type === "attributes") {
        const name = mutation.attributeName;
        if (name === "data-papercolor-theme") {
          queueDiagnosticRefresh(document.documentElement);
          changed = true;
        } else if ([
          "class", "style", "role", "aria-label", "aria-labelledby", "aria-current",
          "aria-expanded", "aria-pressed", "aria-selected", "aria-disabled", "aria-hidden",
          "aria-invalid", "aria-checked", "aria-haspopup", "aria-required", "aria-controls",
          "contenteditable", "disabled", "checked", "selected", "hidden", "inert", "readonly"
        ].includes(name)) {
          queueDiagnosticRefresh(mutation.target);
          changed = true;
        }
      }
    }
    if (changed) scheduleDiagnosticReport();
  }

  function parseColor(value) {
    const match = value.match(
      /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)/i
    );

    if (!match) return null;

    const rgb = match.slice(1, 4).map(Number);
    let alpha = match[4] === undefined ? 1 : parseFloat(match[4]);

    if (match[4]?.endsWith("%")) alpha /= 100;

    return {
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      a: alpha
    };
  }

  function isNeutral(color, tolerance = 40) {
    const values = [color.r, color.g, color.b];
    return Math.max(...values) - Math.min(...values) <= tolerance;
  }

  function isLightReadingSurface(color) {
    if (!color || color.a < 0.95) return false;

    const brightness = (color.r + color.g + color.b) / 3;

    return brightness >= 215 && isNeutral(color, 35);
  }

  function isReadableDarkText(color) {
    if (!color || color.a < 0.8) return false;

    const brightness = (color.r + color.g + color.b) / 3;

    return brightness <= 165 && isNeutral(color, 55);
  }

  function isProtected(element) {
    return element.matches(PROTECTED_SELECTOR) ||
      element.closest(PROTECTED_SELECTOR) !== null;
  }

  function mark(element, attribute) {
    const ownership = ownedAttributes.get(attribute);
    let snapshot = ownership.get(element);
    const currentValue = element.getAttribute(attribute);

    if (snapshot && currentValue !== "true") {
      snapshot = {
        hadAttribute: currentValue !== null,
        value: currentValue
      };
      ownership.set(element, snapshot);
    } else if (!snapshot) {
      if (currentValue === "true") return false;
      snapshot = {
        hadAttribute: currentValue !== null,
        value: currentValue
      };
      ownership.set(element, snapshot);
    }

    if (currentValue !== "true") element.setAttribute(attribute, "true");
    return true;
  }

  function applyHeadingColor(element) {
    if (!/^H[1-6]$/.test(element.tagName)) return;

    let snapshot = headingColorSnapshots.get(element);
    const currentColor = element.style.getPropertyValue("color");
    const currentPriority = element.style.getPropertyPriority("color");
    const paperColorIsApplied = currentColor === "var(--pc-text)" &&
      currentPriority === "important";

    if (!snapshot || !paperColorIsApplied) {
      snapshot = { value: currentColor, priority: currentPriority };
      headingColorSnapshots.set(element, snapshot);
    }

    if (
      element.style.getPropertyValue("color") !== "var(--pc-text)" ||
      element.style.getPropertyPriority("color") !== "important"
    ) {
      element.style.setProperty(
        "color",
        "var(--pc-text)",
        "important"
      );
    }
  }

  function restoreHeadingColors() {
    headingColorSnapshots.forEach((snapshot, element) => {
      if (
        element.style.getPropertyValue("color") !== "var(--pc-text)" ||
        element.style.getPropertyPriority("color") !== "important"
      ) return;

      if (snapshot.value) {
        element.style.setProperty("color", snapshot.value, snapshot.priority);
      } else {
        element.style.removeProperty("color");
      }
    });
    headingColorSnapshots.clear();
  }

  function setReadingProperty(element, property, value) {
    let snapshots = readingStyleSnapshots.get(element);
    if (!snapshots) {
      snapshots = new Map();
      readingStyleSnapshots.set(element, snapshots);
    }

    const currentValue = element.style.getPropertyValue(property);
    const currentPriority = element.style.getPropertyPriority(property);
    const previous = snapshots.get(property);

    if (!previous || currentValue !== previous.appliedValue ||
      currentPriority !== previous.appliedPriority) {
      snapshots.set(property, {
        originalValue: currentValue,
        originalPriority: currentPriority,
        appliedValue: value,
        appliedPriority: ""
      });
    } else {
      previous.appliedValue = value;
    }

    if (currentValue !== value || currentPriority !== "") {
      element.style.setProperty(property, value);
    }
  }

  function restoreReadingProperties(element) {
    const snapshots = readingStyleSnapshots.get(element);
    if (!snapshots) return;

    snapshots.forEach((snapshot, property) => {
      if (element.style.getPropertyValue(property) !== snapshot.appliedValue ||
        element.style.getPropertyPriority(property) !== snapshot.appliedPriority) return;

      if (snapshot.originalValue) {
        element.style.setProperty(property, snapshot.originalValue, snapshot.originalPriority);
      } else {
        element.style.removeProperty(property);
      }
    });
    readingStyleSnapshots.delete(element);
  }

  function restoreOwnedAttributes(attribute) {
    const ownership = ownedAttributes.get(attribute);
    ownership.forEach((snapshot, element) => {
      if (element.getAttribute(attribute) !== "true") return;
      if (snapshot.hadAttribute) {
        element.setAttribute(attribute, snapshot.value);
      } else {
        element.removeAttribute(attribute);
      }
    });
    ownership.clear();
  }

  function setRootAttribute(attribute, value) {
    const root = document.documentElement;
    const currentValue = root.getAttribute(attribute);
    let snapshot = rootAttributeSnapshots.get(attribute);

    if (!snapshot || currentValue !== snapshot.appliedValue) {
      snapshot = { originalValue: currentValue, appliedValue: value };
      rootAttributeSnapshots.set(attribute, snapshot);
    } else {
      snapshot.appliedValue = value;
    }

    if (currentValue !== value) root.setAttribute(attribute, value);
  }

  function setRootClass(className, enabledValue) {
    const root = document.documentElement;
    const currentValue = root.classList.contains(className);
    let snapshot = rootClassSnapshots.get(className);

    if (!snapshot || currentValue !== snapshot.appliedValue) {
      snapshot = { originalValue: currentValue, appliedValue: enabledValue };
      rootClassSnapshots.set(className, snapshot);
    } else {
      snapshot.appliedValue = enabledValue;
    }

    root.classList.toggle(className, enabledValue);
  }

  function restoreRootEffects() {
    const root = document.documentElement;
    rootAttributeSnapshots.forEach((snapshot, attribute) => {
      if (root.getAttribute(attribute) !== snapshot.appliedValue) return;
      if (snapshot.originalValue === null) root.removeAttribute(attribute);
      else root.setAttribute(attribute, snapshot.originalValue);
    });
    rootAttributeSnapshots.clear();

    rootClassSnapshots.forEach((snapshot, className) => {
      if (root.classList.contains(className) !== snapshot.appliedValue) return;
      root.classList.toggle(className, snapshot.originalValue);
    });
    rootClassSnapshots.clear();
  }

  function inspectElement(element) {
    if (!(element instanceof Element)) return;
    if (isProtected(element)) return;

    const style = getComputedStyle(element);

    // Detect bright, neutral backgrounds such as white reading panels.
    const background = parseColor(style.backgroundColor);

    if (isLightReadingSurface(background)) {
      mark(element, "data-papercolor-surface");
    }

    // Recolour neutral dark text without replacing colourful text.
    if (
      TEXT_TAGS.has(element.tagName) &&
      element.textContent.trim().length > 0
    ) {
      const textColor = parseColor(style.color);

      if (isReadableDarkText(textColor)) {
        mark(element, "data-papercolor-text");
        applyHeadingColor(element);
      }
    }

    // Links receive a consistent colour from the chosen theme.
    if (element.tagName === "A" && element.textContent.trim()) {
      mark(element, "data-papercolor-link");
    }

    // Recolour subtle borders on light reading surfaces.
    const borderColor = parseColor(style.borderTopColor);

    if (
      background &&
      isLightReadingSurface(background) &&
      borderColor &&
      isNeutral(borderColor, 35)
    ) {
      mark(element, "data-papercolor-border");
    }
  }

  function scanPage(root = document) {
    if (!enabled) return;

    if (root instanceof Element) {
      inspectElement(root);
    }

    if (root.querySelectorAll) {
      root.querySelectorAll("*").forEach(inspectElement);
    }
  }

  function removeOwnedStyles() {
    restoreHeadingColors();
    readingStyleSnapshots.forEach((_, element) => restoreReadingProperties(element));

    for (const attribute of OWNED_ATTRIBUTES) {
      restoreOwnedAttributes(attribute);
    }
    restoreRootEffects();
  }

  function findReadingArea() {
    const candidates = [
      "#mw-content-text",
      "article",
      "main article",
      "main",
      "[role='main']"
    ];

    for (const selector of candidates) {
      const elements = document.querySelectorAll(selector);

      for (const element of elements) {
        if (isProtected(element)) continue;

        const textLength = element.innerText.trim().length;

        if (textLength >= 400) {
          return element;
        }
      }
    }

    return null;
  }

  function updateReadingArea() {
    const readingArea = enabled && settings.focusMode === true
      ? findReadingArea()
      : null;
    const markerOwnership = ownedAttributes.get("data-papercolor-reading-area");

    if (readingArea && markerOwnership.has(readingArea) &&
      readingArea.getAttribute("data-papercolor-reading-area") === "true") {
      setReadingProperty(readingArea, "--pc-text-size", `${settings.textSize}px`);
      setReadingProperty(readingArea, "--pc-line-spacing", String(settings.lineSpacing));
      setReadingProperty(readingArea, "--pc-reading-width", `${settings.readingWidth}px`);
      return;
    }

    readingStyleSnapshots.forEach((_, element) => restoreReadingProperties(element));
    restoreOwnedAttributes("data-papercolor-reading-area");

    if (readingArea) {
      if (!mark(readingArea, "data-papercolor-reading-area")) return;
      setReadingProperty(readingArea, "--pc-text-size", `${settings.textSize}px`);
      setReadingProperty(readingArea, "--pc-line-spacing", String(settings.lineSpacing));
      setReadingProperty(readingArea, "--pc-reading-width", `${settings.readingWidth}px`);
    }
  }

  function validatedSettings(values) {
    const validated = { ...DEFAULT_SETTINGS, ...values };
    validated.diagnosticsEnabled = values.diagnosticsEnabled === true;

    for (const [key, bounds] of Object.entries(NUMERIC_SETTINGS)) {
      const value = values[key];
      validated[key] = typeof value === "number" && Number.isFinite(value) &&
        value >= bounds.min && value <= bounds.max
        ? value
        : DEFAULT_SETTINGS[key];
    }

    if (!VALID_THEMES.includes(validated.theme)) validated.theme = DEFAULT_SETTINGS.theme;
    if (!VALID_READING_STYLES.includes(validated.readingStyle)) {
      validated.readingStyle = DEFAULT_SETTINGS.readingStyle;
    }

    return validated;
  }

  function applySettings(nextSettings, options = {}) {
    const wasEnabled = enabled;
    const wasDiagnosticsEnabled = settings.diagnosticsEnabled === true;
    settings = validatedSettings(nextSettings);

    const theme = VALID_THEMES.includes(settings.theme)
      ? settings.theme
      : DEFAULT_SETTINGS.theme;

    enabled = settings.enabled !== false;

    setRootClass(ROOT_CLASS, enabled);
    setRootClass(FOCUS_CLASS, enabled && settings.focusMode === true);
    setRootAttribute("data-papercolor-theme", enabled ? theme : "");

    const readingStyle = VALID_READING_STYLES.includes(
      settings.readingStyle
    )
      ? settings.readingStyle
      : DEFAULT_SETTINGS.readingStyle;

    setRootAttribute(
      "data-papercolor-reading-style",
      enabled && settings.focusMode === true ? readingStyle : ""
    );

    if (enabled) {
      if (!wasEnabled || options.scanColors === true) scanPage();
      updateReadingArea();
    } else {
      removeOwnedStyles();
    }

    if (settings.diagnosticsEnabled) {
      if (!wasDiagnosticsEnabled && !diagnosticInitialized) {
        diagnosticAnalyzer.scanDocument();
        diagnosticInitialized = true;
        publishDiagnostics();
      }
      startDiagnosticListeners();
    }

  }

  function startDiagnosticListeners() {
    if (diagnosticListenersStarted) return;
    diagnosticListenersStarted = true;

    document.addEventListener("load", event => {
      const target = event.target;
      if (target?.tagName === "LINK" && /stylesheet/i.test(target.rel || "")) {
        queueDiagnosticRefresh(document.documentElement);
      }
    }, true);
    ["focusin", "focusout", "pointerover", "pointerout", "change"].forEach(eventName => {
      document.addEventListener(eventName, event => {
        const target = event.target?.nodeType === Node.ELEMENT_NODE
          ? event.target
          : event.target?.parentElement;
        queueDiagnosticRefresh(target);
      }, true);
    });
    window.addEventListener("resize", () => queueDiagnosticRefresh(document.documentElement));
    if (window.matchMedia) {
      window.matchMedia("(prefers-color-scheme: dark)").addEventListener?.(
        "change",
        () => queueDiagnosticRefresh(document.documentElement)
      );
    }
  }

  function queueReadingAreaUpdate() {
    if (readingAreaUpdateQueued) return;
    readingAreaUpdateQueued = true;

    requestAnimationFrame(() => {
      readingAreaUpdateQueued = false;
      if (enabled && settings.focusMode === true) updateReadingArea();
    });
  }

  function startObserver() {
    if (observer) return;

    observer = new MutationObserver(mutations => {
      updateDiagnosticsForMutations(mutations);
      if (!enabled) return;

      for (const mutation of mutations) {
        if (mutation.type === "characterData") {
          queueReadingAreaUpdate();
        }

        if (mutation.type === "childList") {
          queueReadingAreaUpdate();
          mutation.addedNodes.forEach(node => {
            if (node.nodeType === Node.ELEMENT_NODE) {
              scanPage(node);
            }
          });
        }

        if (
          mutation.type === "attributes" &&
          mutation.target instanceof Element
        ) {
          if (mutation.attributeName === "class") {
            if (mutation.target === document.documentElement) {
              const extensionClasses = new Set([ROOT_CLASS, FOCUS_CLASS]);
              const previousClasses = new Set((mutation.oldValue || "").split(/\s+/).filter(Boolean));
              const currentClasses = new Set(mutation.target.classList);
              extensionClasses.forEach(className => {
                previousClasses.delete(className);
                currentClasses.delete(className);
              });
              if (
                previousClasses.size === currentClasses.size &&
                [...previousClasses].every(className => currentClasses.has(className))
              ) continue;
            }
            scanPage(mutation.target);
          } else if (mutation.attributeName === "style") {
            inspectElement(mutation.target);
          }
        }
      }
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
      attributeFilter: [
        "class", "style", "role", "aria-label", "aria-labelledby", "aria-current",
        "aria-expanded", "aria-pressed", "aria-selected", "aria-disabled", "aria-hidden",
        "aria-invalid", "aria-checked", "aria-haspopup", "aria-required", "aria-controls",
        "contenteditable", "disabled", "checked", "selected", "hidden", "inert", "readonly",
        "data-papercolor-theme"
      ],
      attributeOldValue: true
    });

  }

  async function initialize() {
    try {
      const stored = await chrome.storage.sync.get(
        DEFAULT_SETTINGS
      );

      applySettings(stored);
    } catch (error) {
      console.error(
        "PaperColor could not load settings:",
        error
      );
    }
  }

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "sync") return;
    const nextSettings = { ...settings };
    for (const [key, change] of Object.entries(changes)) {
      nextSettings[key] = change.newValue;
    }
    applySettings(nextSettings, { scanColors: Object.hasOwn(changes, "theme") });
  });

  chrome.runtime.onMessage.addListener(message => {
    if (message?.type !== "papercolor:live-reading-settings" ||
      !message.settings || typeof message.settings !== "object") return;

    const updates = {};
    for (const key of Object.keys(NUMERIC_SETTINGS)) {
      if (Object.hasOwn(message.settings, key)) updates[key] = message.settings[key];
    }
    if (Object.keys(updates).length === 0) return;

    settings = validatedSettings({ ...settings, ...updates });
    if (enabled && settings.focusMode === true) updateReadingArea();
  });

  startObserver();
  initialize();
})();
