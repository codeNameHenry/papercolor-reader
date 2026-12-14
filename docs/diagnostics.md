# Developer contrast diagnostics

The read-only contrast analyzer is disabled by default. This keeps its full-page analysis and detailed console samples out of normal extension use. The reader still inspects page colors as needed to apply the selected theme.

To temporarily enable the analyzer for a local contrast investigation:

1. Open `chrome://extensions`, find PaperColor Reader, and open its service worker inspector.
2. In that inspector's console, run:

   ```js
   chrome.storage.sync.set({ diagnosticsEnabled: true });
   ```

3. Reload the page being investigated. The page's DevTools console will show a read-only summary and representative style samples.
4. Disable diagnostics and reload the page when finished:

   ```js
   chrome.storage.sync.set({ diagnosticsEnabled: false });
   ```

Diagnostic samples stay in the local browser console and are not transmitted. They may include element IDs, class names, roles, and rendered color values, so clear the console when working on a shared device. The analyzer is exploratory and does not guarantee WCAG conformance; its limitations are included in each report.
