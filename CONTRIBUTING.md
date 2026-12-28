# Contributing

Small fixes are welcome as a pull request. Please open an issue first for anything bigger.

```bash
npm install
npm run models   # only if you want to read photos
npm run dev      # http://localhost:5173
npm run seed     # adds an example dinner, while dev is running
```

Before you open a pull request, run `npm run check`, `npm test` and `npm run build && npm run test:e2e`. Don't use real receipts or bank accounts in tests.

## Releases

When a pull request that changes the app or the Helm chart is merged, its title decides the new version:

| Title | Version |
| --- | --- |
| `fix: …`, `perf: …` | 1.0.**1** |
| `feat: …` | 1.**1**.0 |
| `feat!: …`, for a change people have to act on | **2**.0.0 |
| `docs: …`, `test: …`, `refactor: …`, `build: …`, `ci: …`, `chore: …` | none |

Changing only documentation, tests or workflows never makes a release, whatever the title.
