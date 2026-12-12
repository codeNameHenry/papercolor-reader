/* Shared, read-only semantic and color diagnostics for PaperColor themes. */
(function attachPaperColorIntelligence(root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.PaperColorIntelligence = api;
})(globalThis, function createPaperColorIntelligence() {
  const CONTROL_TAGS = new Set([
    "BUTTON", "INPUT", "SELECT", "TEXTAREA", "OPTION", "SUMMARY"
  ]);
  const CODE_TAGS = new Set(["PRE", "CODE", "KBD", "SAMP"]);
  const MEDIA_TAGS = new Set([
    "IMG", "PICTURE", "VIDEO", "AUDIO", "CANVAS", "SVG",
    "IFRAME", "OBJECT", "EMBED"
  ]);
  const HIDDEN_TAGS = new Set(["HEAD", "SCRIPT", "STYLE", "TEMPLATE", "META", "LINK"]);
  const SEMANTIC_TAGS = new Set([
    "H1", "H2", "H3", "H4", "H5", "H6", "P", "UL", "OL", "MENU", "LI",
    "NAV", "FOOTER", "HEADER", "MAIN", "ARTICLE", "ASIDE", "SECTION", "A",
    "BLOCKQUOTE", "Q", "CITE", "TABLE", "CAPTION", "TR", "TH", "TD", "PRE",
    "CODE", "KBD", "SAMP", "IMG", "PICTURE", "VIDEO", "AUDIO", "CANVAS", "SVG",
    "IFRAME", "OBJECT", "EMBED", "BUTTON", "INPUT", "SELECT", "TEXTAREA", "OPTION",
    "SUMMARY", "FORM", "FIGCAPTION", "LABEL", "DL", "DT", "DD"
  ]);
  const CONTROL_ROLES = new Set([
    "button", "checkbox", "combobox", "listbox", "menuitem",
    "menuitemcheckbox", "menuitemradio", "option", "radio", "scrollbar",
    "searchbox", "slider", "spinbutton", "switch", "tab", "textbox"
  ]);
  const INTERACTIVE_REGION_ROLES = new Set([
    "application", "dialog", "grid", "menu", "menubar", "tablist", "toolbar", "tree"
  ]);
  const LANDMARK_ROLES = {
    banner: "banner", complementary: "complementary", contentinfo: "footer",
    form: "form", main: "main", navigation: "navigation", region: "region",
    search: "search"
  };
  const EDITOR_CLASS_NAMES = new Set([
    "monaco-editor", "codemirror", "cm-editor", "ace_editor", "xterm", "terminal"
  ]);
  const SAMPLE_BUCKETS = ["analyzed", "lowContrast", "unknownBackground", "uncertain", "excluded"];

  function parseAlpha(value) {
    if (value === undefined) return 1;
    const parsed = value.trim().endsWith("%")
      ? parseFloat(value) / 100
      : parseFloat(value);
    return Number.isFinite(parsed) ? Math.min(1, Math.max(0, parsed)) : null;
  }

  function parseColor(input) {
    if (typeof input !== "string") return null;
    const value = input.trim().toLowerCase();
    if (value === "transparent") return { r: 0, g: 0, b: 0, a: 0 };

    const hex = value.match(/^#([\da-f]{3,8})$/i);
    if (hex) {
      let digits = hex[1];
      if (digits.length === 3 || digits.length === 4) {
        digits = [...digits].map(character => character + character).join("");
      }
      if (digits.length !== 6 && digits.length !== 8) return null;
      return {
        r: parseInt(digits.slice(0, 2), 16) / 255,
        g: parseInt(digits.slice(2, 4), 16) / 255,
        b: parseInt(digits.slice(4, 6), 16) / 255,
        a: digits.length === 8 ? parseInt(digits.slice(6, 8), 16) / 255 : 1
      };
    }

    const rgb = value.match(/^rgba?\((.*)\)$/);
    if (rgb) {
      const parts = rgb[1].replace(/,/g, " ").replace(/\//g, " /").trim().split(/\s+/);
      const slash = parts.indexOf("/");
      const channels = slash < 0 ? parts : parts.slice(0, slash);
      const alphaToken = slash >= 0 ? parts[slash + 1] : channels.length === 4 ? channels.pop() : undefined;
      if (channels.length !== 3) return null;
      const components = channels.map(channel => {
        const number = parseFloat(channel);
        return Number.isFinite(number)
          ? Math.min(1, Math.max(0, channel.endsWith("%") ? number / 100 : number / 255))
          : null;
      });
      const alpha = parseAlpha(alphaToken);
      return components.includes(null) || alpha === null
        ? null
        : { r: components[0], g: components[1], b: components[2], a: alpha };
    }

    const hsl = value.match(/^hsla?\((.*)\)$/);
    if (hsl) {
      const parts = hsl[1].replace(/,/g, " ").replace(/\//g, " /").trim().split(/\s+/);
      const slash = parts.indexOf("/");
      const channels = slash < 0 ? parts : parts.slice(0, slash);
      const alphaToken = slash >= 0 ? parts[slash + 1] : channels.length === 4 ? channels.pop() : undefined;
      if (channels.length !== 3 || !channels[1].endsWith("%") || !channels[2].endsWith("%")) return null;
      const hue = parseFloat(channels[0]);
      const saturation = Math.min(1, Math.max(0, parseFloat(channels[1]) / 100));
      const lightness = Math.min(1, Math.max(0, parseFloat(channels[2]) / 100));
      const alpha = parseAlpha(alphaToken);
      if (![hue, saturation, lightness, alpha].every(Number.isFinite)) return null;
      const h = ((hue % 360) + 360) % 360 / 360;
      const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
      const section = h * 6;
      const x = chroma * (1 - Math.abs(section % 2 - 1));
      const match = section < 1 ? [chroma, x, 0]
        : section < 2 ? [x, chroma, 0]
          : section < 3 ? [0, chroma, x]
            : section < 4 ? [0, x, chroma]
              : section < 5 ? [x, 0, chroma]
                : [chroma, 0, x];
      const m = lightness - chroma / 2;
      return { r: match[0] + m, g: match[1] + m, b: match[2] + m, a: alpha };
    }

    // Unknown CSS color syntaxes stay unknown; they are never guessed.
    return null;
  }

  function compositeColors(foreground, background) {
    if (!foreground || !background) return null;
    const alpha = foreground.a + background.a * (1 - foreground.a);
    if (alpha <= 0) return { r: 0, g: 0, b: 0, a: 0 };
    return {
      r: (foreground.r * foreground.a + background.r * background.a * (1 - foreground.a)) / alpha,
      g: (foreground.g * foreground.a + background.g * background.a * (1 - foreground.a)) / alpha,
      b: (foreground.b * foreground.a + background.b * background.a * (1 - foreground.a)) / alpha,
      a: alpha
    };
  }

  function relativeLuminance(color) {
    if (!color || color.a < 1) return null;
    const linear = channel => channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
    return 0.2126 * linear(color.r) + 0.7152 * linear(color.g) + 0.0722 * linear(color.b);
  }

  function contrastRatio(first, second) {
    const l1 = relativeLuminance(first);
    const l2 = relativeLuminance(second);
    if (l1 === null || l2 === null) return null;
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  function colorToHex(color) {
    if (!color) return null;
    const byte = channel => Math.round(channel * 255).toString(16).padStart(2, "0");
    return `#${byte(color.r)}${byte(color.g)}${byte(color.b)}`;
  }

  function colorForReport(color) {
    if (!color) return null;
    if (color.a >= 1) return colorToHex(color);
    const channel = value => Math.round(value * 255);
    return `rgba(${channel(color.r)}, ${channel(color.g)}, ${channel(color.b)}, ${Number(color.a.toFixed(3))})`;
  }

  function getAttribute(element, name) {
    return element?.getAttribute?.(name) || "";
  }

  function hasAttribute(element, name) {
    return Boolean(element?.hasAttribute?.(name));
  }

  function classTokens(element) {
    const value = element?.className?.baseVal ?? element?.className ?? getAttribute(element, "class");
    return String(value || "").split(/\s+/).filter(Boolean);
  }

  function hasText(element) {
    return typeof element?.textContent === "string" && element.textContent.trim().length > 0;
  }

  function tagOf(element) {
    return String(element?.tagName || "").toUpperCase();
  }

  function roleOf(element) {
    return getAttribute(element, "role").trim().toLowerCase().split(/\s+/)[0] || "";
  }

  function isEditorRoot(element) {
    return element?.isContentEditable === true || getAttribute(element, "contenteditable") === "true" ||
      classTokens(element).some(token => EDITOR_CLASS_NAMES.has(token.toLowerCase()));
  }

  function nodeIsInert(element) {
    for (let node = element; node; node = node.parentElement) {
      if (node.inert === true || hasAttribute(node, "inert")) return true;
    }
    return false;
  }

  function exclusionFor(element) {
    for (let node = element; node; node = node.parentElement) {
      const tag = tagOf(node);
      const role = roleOf(node);
      if (isEditorRoot(node)) return { excluded: true, reason: "code-editor-or-editable-region" };
      if (CODE_TAGS.has(tag)) return { excluded: true, reason: "code-or-preformatted-content" };
      if (MEDIA_TAGS.has(tag) || role === "img" || role === "video") {
        return { excluded: true, reason: "media-region" };
      }
      if (CONTROL_TAGS.has(tag) || CONTROL_ROLES.has(role)) {
        return { excluded: true, reason: "interactive-control" };
      }
      if (tag === "FORM" || role === "form" || INTERACTIVE_REGION_ROLES.has(role)) {
        return { excluded: true, reason: "complex-interactive-region" };
      }
    }
    return { excluded: false, reason: null };
  }

  function matchesState(element, selector) {
    try {
      return Boolean(element.matches?.(selector));
    } catch {
      return false;
    }
  }

  function classifyElement(element) {
    const tag = tagOf(element);
    const role = roleOf(element);
    const presentational = role === "none" || role === "presentation";
    const semanticTag = presentational ? "" : tag;
    const roles = [];
    const states = [];
    const classificationReasons = [];
    const add = value => { if (value && !roles.includes(value)) roles.push(value); };

    if (/^H[1-6]$/.test(semanticTag)) {
      add("heading");
      add(`heading-${semanticTag.slice(1)}`);
    }
    if (semanticTag === "P") add("paragraph");
    if (["UL", "OL", "MENU"].includes(semanticTag) || role === "list") add("list");
    if (semanticTag === "LI" || role === "listitem") add("list-item");
    if (semanticTag === "NAV" || role === "navigation") add("navigation");
    if (semanticTag === "FOOTER" || role === "contentinfo") add("footer");
    if (semanticTag === "HEADER" || role === "banner") add("header");
    if (semanticTag === "MAIN" || role === "main") add("main");
    if (semanticTag === "ARTICLE") add("article");
    if (semanticTag === "ASIDE" || role === "complementary") add("complementary");
    if (semanticTag === "SECTION" || role === "region") add("region");
    if ((!role && semanticTag === "A" && getAttribute(element, "href")) || role === "link") add("link");
    if (["BLOCKQUOTE", "Q", "CITE"].includes(semanticTag)) add("quotation");
    if (semanticTag === "TABLE" || role === "table") add("table");
    if (semanticTag === "CAPTION") add("table-caption");
    if (semanticTag === "TR" || role === "row") add("table-row");
    if (semanticTag === "TH" || role === "columnheader" || role === "rowheader") add("table-header-cell");
    if (semanticTag === "TD" || role === "cell" || role === "gridcell") add("table-cell");
    if (CODE_TAGS.has(semanticTag)) add(semanticTag === "PRE" ? "preformatted-code" : "inline-code");
    if (MEDIA_TAGS.has(semanticTag) || role === "img" || role === "video") add("media");
    if (CONTROL_TAGS.has(semanticTag) || CONTROL_ROLES.has(role)) add("control");
    if (semanticTag === "FORM" || role === "form") add("form-region");
    if (role === "heading") {
      add("heading");
      const level = Number(getAttribute(element, "aria-level"));
      if (level >= 1 && level <= 6) add(`heading-${level}`);
    }
    if (role) add(`aria-role:${role}`);
    if (Object.hasOwn(LANDMARK_ROLES, role)) add(LANDMARK_ROLES[role]);
    if (semanticTag === "FIGCAPTION") add("caption");
    if (semanticTag === "LABEL") add("label");
    if (semanticTag === "DL") add("description-list");
    if (semanticTag === "DT") add("description-term");
    if (semanticTag === "DD") add("description-detail");

    let listAncestorCount = 0;
    let inNavigation = false;
    let inFooter = false;
    for (let parent = element?.parentElement; parent; parent = parent.parentElement) {
      const parentTag = tagOf(parent);
      const parentRole = roleOf(parent);
      if ((!["none", "presentation"].includes(parentRole) && ["UL", "OL", "MENU"].includes(parentTag)) || parentRole === "list") {
        listAncestorCount += 1;
      }
      if (parentTag === "NAV" || parentRole === "navigation") inNavigation = true;
      if (parentTag === "FOOTER" || parentRole === "contentinfo") inFooter = true;
    }
    if (listAncestorCount > 1 && (semanticTag === "LI" || role === "listitem")) add("nested-list-item");
    if (inNavigation) add("inside-navigation");
    if (inFooter) add("inside-footer");

    if (isEditorRoot(element)) add("code-editor-or-editable-region");
    const classNames = classTokens(element).join(" ").toLowerCase();
    const id = getAttribute(element, "id").toLowerCase();
    if (/\b(card|panel|tile|widget|callout)\b/.test(`${classNames} ${id}`)) {
      add("card-candidate");
      classificationReasons.push("card-inferred-from-class-or-id-hint");
    }
    if (presentational) {
      classificationReasons.push("aria-presentational-role");
    } else if (!SEMANTIC_TAGS.has(tag) && !role) {
      classificationReasons.push("generic-element-role-inferred");
    }
    if (hasAttribute(element, "disabled") || element.disabled) states.push("disabled");
    if (hasAttribute(element, "aria-current") && getAttribute(element, "aria-current") !== "false") states.push("current");
    if (getAttribute(element, "aria-expanded")) states.push(`expanded:${getAttribute(element, "aria-expanded")}`);
    if (getAttribute(element, "aria-pressed")) states.push(`pressed:${getAttribute(element, "aria-pressed")}`);
    if (getAttribute(element, "aria-selected")) states.push(`selected:${getAttribute(element, "aria-selected")}`);
    if (getAttribute(element, "aria-disabled") === "true") states.push("aria-disabled");
    if (getAttribute(element, "aria-invalid") === "true") states.push("aria-invalid");
    if (getAttribute(element, "aria-checked")) states.push(`aria-checked:${getAttribute(element, "aria-checked")}`);
    if (getAttribute(element, "aria-haspopup")) states.push(`aria-haspopup:${getAttribute(element, "aria-haspopup")}`);
    if (getAttribute(element, "aria-hidden") === "true") states.push("aria-hidden");
    if (getAttribute(element, "aria-required") === "true") states.push("aria-required");
    if (nodeIsInert(element)) states.push("inert");
    if (hasAttribute(element, "readonly")) states.push("readonly");
    if (element.checked) states.push("checked");
    if (element.selected) states.push("selected");
    if (matchesState(element, ":hover")) states.push("hover");
    if (matchesState(element, ":focus")) states.push("focus");
    if (semanticTag === "A" || role === "link") states.push("visited-state-not-read-by-script");

    const exclusion = exclusionFor(element);
    return {
      roles: roles.length ? roles : ["unclassified"],
      states,
      classificationUncertain: classificationReasons.length > 0,
      classificationReasons,
      ...exclusion
    };
  }

  function pathHint(element) {
    const tag = tagOf(element).toLowerCase() || "element";
    const id = getAttribute(element, "id");
    const classes = classTokens(element).slice(0, 2).join(".");
    return `${tag}${id ? `#${id.slice(0, 48)}` : ""}${classes ? `.${classes.slice(0, 48)}` : ""}`;
  }

  function effectiveBackground(element, getComputedStyle) {
    const chain = [];
    const reasons = [];
    let backgroundImageUncertain = false;
    for (let node = element; node; node = node.parentElement) {
      chain.push(node);
      const style = getComputedStyle(node);
      if (parseFloat(style.opacity ?? "1") < 1) reasons.push("opacity-group");
      if (style.mixBlendMode && style.mixBlendMode !== "normal") reasons.push("mix-blend-mode");
      if (style.filter && style.filter !== "none") reasons.push("filter-effect");
      if (style.backdropFilter && style.backdropFilter !== "none") reasons.push("backdrop-filter");
    }

    let background = { r: 0, g: 0, b: 0, a: 0 };
    for (let index = chain.length - 1; index >= 0; index -= 1) {
      const style = getComputedStyle(chain[index]);
      const hasBackgroundImage = style.backgroundImage && style.backgroundImage !== "none";
      if (hasBackgroundImage) backgroundImageUncertain = true;
      const layer = parseColor(style.backgroundColor || "transparent");
      if (!layer) {
        reasons.push("unsupported-background-color-syntax");
        continue;
      }
      background = compositeColors(layer, background);
      if (layer.a >= 0.999 && !hasBackgroundImage) backgroundImageUncertain = false;
    }

    if (backgroundImageUncertain) reasons.push("background-image-or-gradient");
    if (background.a < 1) reasons.push("no-opaque-background-in-ancestor-chain");
    const uniqueReasons = [...new Set(reasons)];
    return {
      color: uniqueReasons.length === 0 && background.a === 1 ? background : null,
      observedColor: background,
      uncertain: uniqueReasons.length > 0,
      reasons: uniqueReasons
    };
  }

  function analyzeElement(element, getComputedStyle) {
    const classification = classifyElement(element);
    const style = getComputedStyle(element);
    const tag = tagOf(element);
    let notRendered = HIDDEN_TAGS.has(tag);
    for (let node = element; node && !notRendered; node = node.parentElement) {
      const ancestorStyle = getComputedStyle(node);
      notRendered = node.hidden === true || hasAttribute(node, "hidden") ||
        ancestorStyle.display === "none" || parseFloat(ancestorStyle.opacity ?? "1") === 0 ||
        ancestorStyle.contentVisibility === "hidden";
    }
    notRendered = notRendered || style.visibility === "hidden" || style.visibility === "collapse" ||
      style.contentVisibility === "hidden";
    if (notRendered) {
      classification.roles.push("not-rendered");
      classification.excluded = true;
      classification.reason = "not-rendered";
    }
    const foreground = parseColor(style.color);
    const background = effectiveBackground(element, getComputedStyle);
    const reasons = [...background.reasons];
    if (!foreground) reasons.push("unsupported-foreground-color-syntax");

    let renderedForeground = null;
    let contrast = null;
    if (foreground && background.color) {
      renderedForeground = foreground.a < 1
        ? compositeColors(foreground, background.color)
        : foreground;
      contrast = contrastRatio(renderedForeground, background.color);
    }

    const fontSize = parseFloat(style.fontSize || "16");
    const fontWeight = style.fontWeight === "bold" ? 700 : parseFloat(style.fontWeight || "400");
    const isLargeText = fontSize >= 24 || (fontSize >= 18.67 && fontWeight >= 700);
    const minimumRatio = isLargeText ? 3 : 4.5;
    const directText = Array.from(element.childNodes || []).some(node =>
      node.nodeType === 3 && typeof node.textContent === "string" && node.textContent.trim()
    );
    const textBearingTags = /^(P|LI|A|SPAN|H[1-6]|BLOCKQUOTE|Q|CITE|TH|TD|CAPTION|FIGCAPTION|LABEL|DT|DD|SUMMARY|CODE|PRE|BUTTON|OPTION)$/;
    const aggregateContainers = /^(HTML|BODY|HEAD|MAIN|ARTICLE|NAV|FOOTER|HEADER|ASIDE|SECTION|DIV|UL|OL|MENU|TABLE|FORM)$/;
    const hasVisibleText = !notRendered && hasText(element) &&
      (textBearingTags.test(tag) || (aggregateContainers.test(tag) && directText));
    const styleLooksLikeSurface = (parseColor(style.backgroundColor || "transparent")?.a || 0) > 0 ||
      (style.borderRadius && style.borderRadius !== "0px") ||
      (style.boxShadow && style.boxShadow !== "none") ||
      (style.borderStyle && style.borderStyle !== "none" && parseFloat(style.borderWidth || "0") > 0) ||
      (style.backgroundImage && style.backgroundImage !== "none");
    if (styleLooksLikeSurface && !classification.roles.includes("surface-candidate")) {
      classification.roles.push("surface-candidate");
      classification.classificationUncertain = true;
      classification.classificationReasons.push("surface-inferred-from-visual-style");
    }
    const uncertainReasons = [...new Set([
      ...reasons,
      ...classification.classificationReasons
    ])];
    if (!classification.excluded && hasVisibleText && style.textShadow && style.textShadow !== "none") {
      uncertainReasons.push("text-shadow-not-modeled");
    }

    return {
      classification,
      foreground: colorForReport(foreground),
      foregroundAlpha: foreground ? Number(foreground.a.toFixed(3)) : null,
      effectiveBackground: background.color ? colorToHex(background.color) : null,
      renderedForeground: renderedForeground ? colorToHex(renderedForeground) : null,
      contrastRatio: contrast === null ? null : Number(contrast.toFixed(3)),
      minimumContrastRatio: minimumRatio,
      insufficientContrast: !classification.excluded && hasVisibleText && contrast !== null && contrast < minimumRatio,
      unknownBackground: !classification.excluded && hasVisibleText && background.color === null,
      uncertain: uncertainReasons.length > 0,
      uncertaintyReasons: [...new Set(uncertainReasons)],
      hasVisibleText,
      fontSize: Number.isFinite(fontSize) ? fontSize : null,
      fontWeight: Number.isFinite(fontWeight) ? fontWeight : style.fontWeight || null
    };
  }

  function createDiagnostics(document, getComputedStyle, options = {}) {
    const maxSamples = Number.isInteger(options.maxSamples) ? Math.max(1, options.maxSamples) : 8;
    const records = new WeakMap();
    let styleCache = new WeakMap();
    const roleCounts = new Map();
    const exclusionCounts = new Map();
    const samples = Object.fromEntries(SAMPLE_BUCKETS.map(bucket => [bucket, []]));
    let totalElements = 0;
    let excludedElements = 0;
    let uncertainElements = 0;
    let unknownBackgroundElements = 0;
    let insufficientContrastElements = 0;
    let analyzedTextElements = 0;
    let nextSampleId = 1;

    function addCount(map, key, amount) {
      if (!key) return;
      const next = (map.get(key) || 0) + amount;
      if (next <= 0) map.delete(key);
      else map.set(key, next);
    }

    function removeRecord(element) {
      const record = records.get(element);
      if (!record) return;
      totalElements -= 1;
      record.roles.forEach(role => addCount(roleCounts, role, -1));
      if (record.exclusionReason) {
        excludedElements -= 1;
        addCount(exclusionCounts, record.exclusionReason, -1);
      }
      if (record.uncertain) uncertainElements -= 1;
      if (record.unknownBackground) unknownBackgroundElements -= 1;
      if (record.insufficientContrast) insufficientContrastElements -= 1;
      if (record.hasVisibleText && !record.exclusionReason) analyzedTextElements -= 1;
      for (const sample of record.samples) {
        samples[sample.bucket] = samples[sample.bucket].filter(item => item.id !== sample.id);
      }
      records.delete(element);
    }

    function makeSample(element, result, id) {
      return {
        id,
        element: pathHint(element),
        roles: result.classification.roles,
        states: result.classification.states,
        foreground: result.foreground,
        effectiveBackground: result.effectiveBackground,
        renderedForeground: result.renderedForeground,
        contrastRatio: result.contrastRatio,
        minimumContrastRatio: result.minimumContrastRatio,
        insufficientContrast: result.insufficientContrast,
        unknownBackground: result.unknownBackground,
        exclusionReason: result.classification.reason,
        classificationUncertain: result.classification.classificationUncertain,
        classificationReasons: result.classification.classificationReasons,
        uncertaintyReasons: result.uncertaintyReasons
      };
    }

    function addSample(bucket, element, result, record) {
      if (samples[bucket].length >= maxSamples) return;
      const id = nextSampleId++;
      samples[bucket].push(makeSample(element, result, id));
      record.samples.push({ bucket, id });
    }

    function analyze(element) {
      if (!element || element.nodeType !== 1) return;
      removeRecord(element);
      const result = analyzeElement(element, cachedComputedStyle);
      const roles = result.classification.roles.length
        ? result.classification.roles
        : ["unclassified"];
      const record = {
        roles,
        exclusionReason: result.classification.excluded ? result.classification.reason : null,
        uncertain: result.uncertain,
        unknownBackground: result.unknownBackground,
        insufficientContrast: result.insufficientContrast,
        hasVisibleText: result.hasVisibleText,
        samples: []
      };
      records.set(element, record);
      totalElements += 1;
      roles.forEach(role => addCount(roleCounts, role, 1));
      if (record.exclusionReason) {
        excludedElements += 1;
        addCount(exclusionCounts, record.exclusionReason, 1);
        addSample("excluded", element, result, record);
      }
      if (record.uncertain) {
        uncertainElements += 1;
        addSample("uncertain", element, result, record);
      }
      if (record.unknownBackground) {
        unknownBackgroundElements += 1;
        addSample("unknownBackground", element, result, record);
      }
      if (record.insufficientContrast) {
        insufficientContrastElements += 1;
        addSample("lowContrast", element, result, record);
      }
      if (record.hasVisibleText && !record.exclusionReason) analyzedTextElements += 1;
      if (record.hasVisibleText && !record.exclusionReason) {
        addSample("analyzed", element, result, record);
      }
    }

    function cachedComputedStyle(element) {
      let style = styleCache.get(element);
      if (!style) {
        style = getComputedStyle(element);
        styleCache.set(element, style);
      }
      return style;
    }

    function walk(root, callback) {
      if (!root) return;
      if (root.nodeType === 1) callback(root);
      root.querySelectorAll?.("*").forEach(callback);
    }

    function scanDocument() {
      styleCache = new WeakMap();
      walk(document.documentElement, analyze);
      return getReport();
    }

    function scanSubtree(root) {
      styleCache = new WeakMap();
      walk(root, analyze);
      return getReport();
    }

    function removeSubtree(root) {
      walk(root, removeRecord);
      return getReport();
    }

    function refreshSubtree(root) {
      styleCache = new WeakMap();
      walk(root, analyze);
      return getReport();
    }

    function getReport(theme = "unknown") {
      return {
        theme,
        mode: "diagnostic-only; no appearance changes made by the intelligence analyzer",
        note: "Read-only analysis. Computed colors reflect the page as rendered, including existing PaperColor styling. Shadow roots, separate iframe documents, pseudo-element text, and pixel-dependent backgrounds cannot be fully inspected.",
        summary: {
          elementsClassified: totalElements,
          textElementsWithContrastChecked: analyzedTextElements,
          elementsExcluded: excludedElements,
          elementsWithUncertainAnalysis: uncertainElements,
          elementsWithUnknownEffectiveBackground: unknownBackgroundElements,
          elementsBelowContrastThreshold: insufficientContrastElements
        },
        roleCounts: Object.fromEntries([...roleCounts.entries()].sort(([a], [b]) => a.localeCompare(b))),
        exclusionCounts: Object.fromEntries([...exclusionCounts.entries()].sort(([a], [b]) => a.localeCompare(b))),
        samples: Object.fromEntries(SAMPLE_BUCKETS.map(bucket => [bucket, samples[bucket].map(({ id, ...sample }) => sample)]))
      };
    }

    return { scanDocument, scanSubtree, removeSubtree, refreshSubtree, getReport };
  }

  return {
    parseColor,
    compositeColors,
    relativeLuminance,
    contrastRatio,
    classifyElement,
    effectiveBackground,
    analyzeElement,
    createDiagnostics
  };
});
