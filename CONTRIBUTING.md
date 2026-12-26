# Contributing to PrefixRay

The smallest useful change usually starts with a failing example. Good areas for contributions include projection, Unicode handling, safe output, request fixtures.

## Local loop

Use Node.js 20 or newer and Git. No dependency install is required.

```sh
npm test
npm run build
git diff --check
```

- Work in `src/`, `cli.js` and `test/`. Keep generated `docs/index.html` in sync with the sources. Include changes to generated examples in the same pull request.
- Keep the offline experience intact. Open the built file directly in a browser, try a narrow viewport, and check English and Chinese labels.
- For comparison changes, add a fixture with the expected byte offset and field path. Check that reports omit prompt text and that proposed edits keep message roles intact.
- Use synthetic examples. Avoid personal paths, repository secrets and raw production data in issues, tests and screenshots.
- For style-only changes, follow `.prettierrc.json`. Explain any new runtime dependency before introducing it.

For pull requests, install the pinned development tools with `npm ci --ignore-scripts`. Run `npm run test:types`, then `npm run test:browser` with Chrome installed. The browser checks use local fixtures and include automated axe scans. They do not replace a manual keyboard or assistive technology review.

Contributions are distributed under the [MIT license](LICENSE).
