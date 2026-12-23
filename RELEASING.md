# Releasing

This extension is published to the Visual Studio Code Marketplace from GitHub
Actions. A version tag pushed to `main` triggers `.github/workflows/release.yml`,
which validates, runs the regression tests, and runs `vsce publish`.

## One-time setup: Trusted Publishing

The workflow signs in with GitHub's OIDC token, so no publishing token is stored.
The Marketplace must trust this repository first:

1. Open <https://marketplace.visualstudio.com/manage> and select the `namesmt` publisher.
2. Select **Trusted Publishing**, expand **Create**, and enter:
   - **Policy name:** anything, e.g. `blade-php release`
   - **Repository owner:** `NamesMT`
   - **Repository:** `blade-php`
   - **Workflow:** `release.yml`
   - **Environment:** leave empty
3. Select **Create**.

See the [VS Code publishing docs](https://code.visualstudio.com/api/working-with-extensions/publishing-extension).

## Cutting a release

1. Bump the version in `package.json` and add a `CHANGELOG.md` entry under `[Unreleased]`.
2. Commit and push to `main`.
3. Tag the release — the tag **must** match `v<package.json version>`:

   ```bash
   git tag v0.3.0
   git push origin v0.3.0
   ```

4. The `Release` workflow runs `vsce publish`. Watch it:

   ```bash
   gh run watch
   ```

If the tag and `package.json` version disagree, the workflow fails on purpose
before publishing.

## Local equivalents

```bash
npm run validate   # JSON + grammar compile check
npm test           # grammar tokenization regression test
npm run package    # build a .vsix locally (no marketplace access needed)
```
