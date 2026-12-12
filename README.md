# PaperColor Reader

PaperColor Reader makes webpages more comfortable to read with paper-inspired themes and optional focus controls.

## Features

- Ivory, sepia, night, and ancient paper themes.
- Focus mode with Original, Book, and Modern type choices.
- Adjustable text size, line spacing, and reading width.
- Settings saved with Chrome extension sync storage.
- Page text and colors are analyzed locally; PaperColor has no analytics or network requests.
- Optional developer contrast diagnostics are off by default; see [docs/diagnostics.md](docs/diagnostics.md).

## Install for development

1. Download or clone this repository.
2. Open `chrome://extensions` in Chrome or a Chromium-based browser.
3. Turn on **Developer mode**.
4. Choose **Load unpacked** and select the repository folder containing `manifest.json`.
5. Pin PaperColor Reader from the Extensions menu, open a regular webpage, then choose a theme.

The extension cannot run on browser-internal pages such as `chrome://extensions`, the Chrome Web Store, or some PDF viewers. Changes apply to regular HTTP and HTTPS pages.

## Build a release archive

Run `./scripts/package.sh`. The script creates `dist/papercolor-reader-<version>.zip`, which is the folder to upload to the Chrome Web Store. Screenshots for the listing must be captured from the real extension experience; the promotional image and icon are in `assets/`.

## Privacy and access

PaperColor needs access to HTTP and HTTPS pages so it can apply a reading theme to the pages the user visits. While enabled, it examines rendered text and colors in the current page and adds temporary styling. It does not collect or transmit page contents, URLs, or browsing history. The extension makes no network requests. Preferences are saved through `chrome.storage.sync` and may sync across the user's Chrome profile according to Chrome's sync settings.

See [PRIVACY.md](PRIVACY.md) for the policy source, [privacy.html](privacy.html) for the public web page to host, and [docs/release-checklist.md](docs/release-checklist.md) for the store release steps.

To publish the policy through GitHub Pages, follow [docs/publish-privacy-policy.md](docs/publish-privacy-policy.md). The workflow publishes only the policy page.

## Known limitations

Websites use many custom colors and layouts. Some page components may not match the selected theme perfectly, and PaperColor does not guarantee WCAG contrast compliance. Embedded frames, images, video, code editors, and image-based text are not fully recolored. Review a page after enabling the extension and switch it off if its colors or layout become harder to use.
