# Contributing

Small fixes are welcome as a pull request. For anything bigger, open an issue first: Bon stays small on purpose.

1. Branch from `main`, for example `fix/rounding` or `feat/new-link`.
2. Run `npm run check`, `npm test`, and `npm run build && npm run test:e2e`.
3. Never use a real receipt or bank account in tests.

The title of a pull request decides the next version:

| Title | Release |
| --- | --- |
| `fix: …` or `perf: …` | 1.0.**1** |
| `feat: …` | 1.**1**.0 |
| `feat!: …` (something people have to change) | **2**.0.0 |
| `docs: …`, `test: …`, `refactor: …`, `build: …`, `ci: …`, `chore: …` | none |
