const test = require("node:test");
const assert = require("node:assert/strict");
const intelligence = require("../src/content/intelligence.js");

function colorStyle(overrides = {}) {
  return {
    color: "#222222",
    backgroundColor: "transparent",
    backgroundImage: "none",
    opacity: "1",
    mixBlendMode: "normal",
    filter: "none",
    backdropFilter: "none",
    textShadow: "none",
    display: "block",
    visibility: "visible",
    fontSize: "16px",
    fontWeight: "400",
    borderRadius: "0px",
    boxShadow: "none",
    borderStyle: "none",
    borderWidth: "0px",
    ...overrides
  };
}

class FakeElement {
  constructor(tagName, { attrs = {}, style = {}, text = "" } = {}) {
    this.nodeType = 1;
    this.tagName = tagName.toUpperCase();
    this.attributes = new Map(Object.entries(attrs));
    this.computedStyle = colorStyle(style);
    this.text = text;
    this.children = [];
    this.childNodes = text ? [{ nodeType: 3, textContent: text }] : [];
    this.parentElement = null;
    this.isContentEditable = attrs.contenteditable === "true";
    this.hidden = Object.hasOwn(attrs, "hidden");
    this.inert = Object.hasOwn(attrs, "inert");
    this.disabled = Object.hasOwn(attrs, "disabled");
    this.checked = Object.hasOwn(attrs, "checked");
    this.selected = Object.hasOwn(attrs, "selected");
  }

  get className() { return this.getAttribute("class"); }
  get textContent() { return this.text + this.children.map(child => child.textContent).join(""); }
  get isConnected() { return true; }
  hasAttribute(name) { return this.attributes.has(name); }
  getAttribute(name) { return this.attributes.has(name) ? this.attributes.get(name) : null; }
  matches() { return false; }
  append(child) {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }
  querySelectorAll() {
    const result = [];
    const visit = element => element.children.forEach(child => {
      result.push(child);
      visit(child);
    });
    visit(this);
    return result;
  }
}

function fakeDocument(root) {
  return { documentElement: root };
}

test("parses hex, RGB alpha, percentages, and HSL colors", () => {
  assert.deepEqual(intelligence.parseColor("#abc"), {
    r: 170 / 255, g: 187 / 255, b: 204 / 255, a: 1
  });
  assert.deepEqual(intelligence.parseColor("#11223380"), {
    r: 17 / 255, g: 34 / 255, b: 51 / 255, a: 128 / 255
  });
  assert.deepEqual(intelligence.parseColor("rgb(100% 0% 0% / 50%)"), {
    r: 1, g: 0, b: 0, a: 0.5
  });
  assert.deepEqual(intelligence.parseColor("hsl(60 100% 50%)"), {
    r: 1, g: 1, b: 0, a: 1
  });
  assert.equal(intelligence.parseColor("oklch(60% 0.2 40)"), null);
});

test("composites transparent layers and calculates WCAG luminance and contrast", () => {
  const halfBlack = intelligence.parseColor("rgba(0, 0, 0, 0.5)");
  const white = intelligence.parseColor("#fff");
  const composite = intelligence.compositeColors(halfBlack, white);
  assert.deepEqual(composite, { r: 0.5, g: 0.5, b: 0.5, a: 1 });
  assert.equal(intelligence.relativeLuminance(intelligence.parseColor("#000")), 0);
  assert.equal(intelligence.relativeLuminance(white), 1);
  assert.equal(intelligence.contrastRatio(intelligence.parseColor("#000"), white), 21);
});

test("classifies footer and nested lists, headings, links, surfaces, code, and controls", () => {
  const html = new FakeElement("html", { style: { backgroundColor: "#ffffff" } });
  const body = html.append(new FakeElement("body"));
  const footer = body.append(new FakeElement("footer"));
  const list = footer.append(new FakeElement("ul"));
  const item = list.append(new FakeElement("li", { text: "Footer links" }));
  const nested = item.append(new FakeElement("ul"));
  nested.append(new FakeElement("li", { text: "Nested item" }));
  const goldLink = item.append(new FakeElement("a", {
    attrs: { href: "#", class: "gold-link" },
    style: { color: "#c9a300" },
    text: "Pale gold link"
  }));
  const heading = body.append(new FakeElement("h2", { text: "Heading" }));
  const nav = body.append(new FakeElement("nav"));
  nav.append(new FakeElement("a", {
    attrs: { href: "/current", "aria-current": "page" }, text: "Current page"
  }));
  const figure = body.append(new FakeElement("figure"));
  figure.append(new FakeElement("figcaption", { text: "Figure caption" }));
  const table = body.append(new FakeElement("table"));
  table.append(new FakeElement("caption", { text: "Data table" }));
  const row = table.append(new FakeElement("tr"));
  row.append(new FakeElement("th", { text: "Column" }));
  row.append(new FakeElement("td", { text: "Value" }));
  const card = body.append(new FakeElement("div", {
    attrs: { class: "article-card" },
    style: { backgroundColor: "#f3f3f3", borderRadius: "8px" },
    text: "Card"
  }));
  const transparentPanel = body.append(new FakeElement("div", {
    attrs: { class: "panel" },
    style: { backgroundColor: "rgba(255,255,255,0.4)" },
    text: "Transparent panel"
  }));
  const pre = body.append(new FakeElement("pre", { text: "const x = 1;" }));
  pre.append(new FakeElement("code", { text: "const x = 1;" }));
  const form = body.append(new FakeElement("form", { text: "Email" }));
  form.append(new FakeElement("input", { attrs: { type: "text" } }));
  form.append(new FakeElement("button", { text: "Submit" }));
  const editor = body.append(new FakeElement("div", { attrs: { class: "CodeMirror" } }));
  editor.append(new FakeElement("span", { text: "const editorText = true;" }));

  const analyzer = intelligence.createDiagnostics(fakeDocument(html), element => element.computedStyle);
  const report = analyzer.scanDocument();

  assert.ok(report.roleCounts.footer >= 1);
  assert.ok(report.roleCounts["inside-footer"] >= 1);
  assert.ok(report.roleCounts["nested-list-item"] >= 1);
  assert.ok(report.roleCounts["heading-2"] >= 1);
  assert.ok(report.roleCounts.navigation >= 1);
  assert.ok(report.roleCounts.caption >= 1);
  assert.ok(report.roleCounts["table-header-cell"] >= 1);
  assert.ok(report.roleCounts["table-cell"] >= 1);
  assert.ok(report.roleCounts.link >= 1);
  assert.ok(report.roleCounts["card-candidate"] >= 1);
  assert.ok(report.roleCounts["surface-candidate"] >= 1);
  assert.ok(report.roleCounts["preformatted-code"] >= 1);
  assert.ok(report.roleCounts.control >= 1);
  assert.ok(report.samples.excluded.some(sample => sample.element === "pre"));
  assert.ok(report.exclusionCounts["code-editor-or-editable-region"] >= 1);
  assert.ok(report.samples.lowContrast.some(sample => sample.foreground === "#c9a300"));
  assert.ok(report.samples.uncertain.some(sample => sample.uncertaintyReasons.includes("no-opaque-background-in-ancestor-chain")) === false);
  assert.equal(goldLink.getAttribute("data-papercolor-text"), null);
  assert.equal(heading.getAttribute("data-papercolor-reading-area"), null);
  assert.equal(
    intelligence.analyzeElement(transparentPanel, element => element.computedStyle).effectiveBackground,
    "#ffffff"
  );
  assert.ok(card);
});

test("reports transparent backgrounds as unknown without an opaque ancestor", () => {
  const html = new FakeElement("html");
  const paragraph = html.append(new FakeElement("p", { text: "Unanchored surface" }));
  const result = intelligence.analyzeElement(paragraph, element => element.computedStyle);
  assert.equal(result.effectiveBackground, null);
  assert.equal(result.unknownBackground, true);
  assert.ok(result.uncertaintyReasons.includes("no-opaque-background-in-ancestor-chain"));
});

test("marks low contrast and unsupported rendering as uncertain", () => {
  const root = new FakeElement("html", { style: { backgroundColor: "#fff" } });
  const gold = root.append(new FakeElement("a", {
    attrs: { href: "#" }, style: { color: "#c9a300" }, text: "Gold"
  }));
  const gradientText = root.append(new FakeElement("p", {
    style: { color: "oklch(50% 0.2 30)" }, text: "Unknown syntax"
  }));
  const report = intelligence.createDiagnostics(fakeDocument(root), element => element.computedStyle).scanDocument();
  assert.ok(report.summary.elementsBelowContrastThreshold >= 1);
  assert.ok(report.samples.lowContrast.some(sample => sample.element === "a"));
  assert.ok(report.samples.uncertain.some(sample => sample.element === "p"));
  assert.equal(gold.getAttribute("data-papercolor-link"), null);
  assert.equal(gradientText.getAttribute("data-papercolor-text"), null);
});

test("updates aggregate counts when a dynamic subtree is removed", () => {
  const root = new FakeElement("html", { style: { backgroundColor: "#fff" } });
  const article = root.append(new FakeElement("article"));
  const paragraph = article.append(new FakeElement("p", { text: "Dynamic text" }));
  const analyzer = intelligence.createDiagnostics(fakeDocument(root), element => element.computedStyle);
  assert.equal(analyzer.scanDocument().roleCounts.paragraph, 1);
  article.children = [];
  analyzer.removeSubtree(paragraph);
  assert.equal(analyzer.getReport().roleCounts.paragraph, undefined);
});

