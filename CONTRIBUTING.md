# Contributing

Pull requests for small fixes are welcome. Please open an issue first to discuss larger changes.

## Development

Requires Node.js 24 or later.

```bash
npm ci
npm run models   # OCR models, only needed for reading photos
npm run dev      # http://localhost:5173
npm run seed     # adds an example bill, run this while dev is running
```

Run the checks before opening a pull request:

```bash
npx playwright install chromium-headless-shell   # once, for the end-to-end tests
npm run check
npm test
npm run build && npm run test:e2e
```

Do not use real receipts or bank details in tests.

## Releases

Merging a pull request that changes the app or the Helm chart creates a release. The version depends on the title of the pull request:

| Title | Version |
| --- | --- |
| `fix: ...`, `perf: ...` | Patch |
| `feat: ...` | Minor |
| `feat!: ...` (breaking change) | Major |
| `docs: ...`, `test: ...`, `refactor: ...`, `build: ...`, `ci: ...`, `chore: ...` | No release |

Changes to only documentation, tests or workflows do not create a release.
