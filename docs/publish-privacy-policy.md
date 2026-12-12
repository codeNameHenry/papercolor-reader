# Publish the privacy policy

The repository includes a GitHub Pages workflow at `.github/workflows/publish-privacy.yml`. It publishes only `privacy.html` (as both the home page and `/privacy.html`), so it does not publish the extension source tree or screenshots as the website artifact.

## One-time GitHub setup

1. Push the PaperColor branch and merge it into `main`.
2. In the repository on GitHub, open **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. After `main` has the workflow, open **Actions** and confirm **Publish PaperColor privacy policy** completes successfully.
5. Check the deployment URL shown on the workflow run. For this repository it is expected to be `https://codenamehenry.github.io/papercolor-reader/privacy.html`.
6. Open that URL in a private browser window and confirm the policy and contact address render, then add the URL to the Chrome Web Store privacy-policy field.

GitHub Pages requires a public repository on GitHub Free; private-repository Pages availability depends on the account plan. The Pages site itself is public. Do not change repository visibility just to enable this page without reviewing what that would expose. GitHub's documentation describes the publishing source setup and plan availability: [publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).
