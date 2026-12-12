# Release checklist

## Prepared in this branch

- [x] Increment manifest version to 0.2.0 and align the popup version label.
- [x] Add 16 px, 48 px, and 128 px PNG icons.
- [x] Add a 440×280 store promotional image.
- [x] Add installation and package instructions.
- [x] Add a privacy policy draft and store listing copy.
- [x] Prepare a standalone `privacy.html` page for public hosting.
- [x] Add a GitHub Pages workflow that publishes only the privacy policy.
- [x] Disable automatic whole-page diagnostics unless explicitly enabled for development.
- [x] Add keyboard focus indicators and scrolling for the full popup.
- [x] Document imperfect contrast and supported limitations.

## Before uploading

- [x] Add the publisher contact to `PRIVACY.md`.
- [ ] Enable GitHub Pages with the GitHub Actions source, merge the workflow to `main`, verify the public policy URL, and use it in the store listing.
- [x] Capture real screenshots of the extension and themed pages (three 1280×800 images are in `assets/store/screenshots/`).
- [ ] Upload the selected screenshots to the Chrome Web Store listing.
- [ ] Manually review theme toggling, restoration when disabled, each theme, focus mode, typefaces, sliders, keyboard operation, and a long popup.
- [ ] Review behavior on several ordinary article pages and at least one page with dark, colorful, and interactive components. Record known contrast mismatches; do not claim WCAG compliance.
- [ ] Verify that all-site access is explained in the listing: PaperColor needs to run on pages where the user wants its theme.
- [ ] Complete the Chrome Web Store privacy disclosures and ensure they match the package and policy.
- [ ] Run the package script and inspect the archive contents before upload.
- [ ] Upload to the Chrome Web Store, submit for review, and publish only after reviewing the listing and privacy details.

Chrome Web Store submission requires store graphics and can receive additional review when an extension requests broad host access. Review outcomes and timing are controlled by Google; a prepared package does not guarantee approval.
