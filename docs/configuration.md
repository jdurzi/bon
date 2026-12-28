# Configuration

Everything is an environment variable. Each one also has a `_FILE` variant for mounted secrets.

| Variable | Default | |
| --- | --- | --- |
| `PUBLIC_URL` | | Required. No path, Bon needs its own (sub)domain |
| `AUTH` | `password` | `password`, `oidc` or `none` |
| `OWNER_NAME` | | Shown to guests. Optional with `oidc` |
| `OWNER_PASSWORD` | | For `password`, at least 8 characters |
| `DEFAULT_LANGUAGE` | `en` | `en` or `nl` |
| `CURRENCY` | `EUR` | ISO code of a currency with two decimals |
| `NUMBER_FORMAT` | `auto` | `auto` follows the browser. Or a locale such as `nl-NL` |
| `PHOTOS` | `on` | `off` disables OCR. PDFs with a text layer still work |
| `TRUST_PROXY` | private networks | Proxy addresses, or `none` |
| `AUTH_SECRET` | generated | Session signing key, at least 32 characters |
| `BANK_KEY` | generated | AES-256 key for saved bank details, 64 hex characters |
| `PORT` | `3000` | |
| `LOG_LEVEL` | `info` | |

## OIDC

| Variable | Default | |
| --- | --- | --- |
| `OIDC_ISSUER`<br>`OIDC_CLIENT_ID`<br>`OIDC_CLIENT_SECRET` | | Required |
| `OWNER_EMAILS` | | Required. Comma-separated allowlist, or `*`. Owners only see their own bills |
| `OIDC_NAME` | | Label on the sign-in button |
| `OIDC_PROVIDER_ID` | `oidc` | Last segment of the callback |

Redirect URI: `PUBLIC_URL/api/auth/callback/oidc`

The `email_verified` claim has to be true. Authentik sends false by default.

When you switch from `password` to `oidc`, existing bills go to the first address in `OWNER_EMAILS`.

## AUTH=none

Anyone who can reach Bon can edit every bill, so put your own auth in front. Guests need `/b/*`, `/api/b/*` and `/assets/*`.

## Data and keys

`/data` holds `bon.db`, `secret` (sessions) and `bank.key`. Only the IBAN and account name are encrypted (AES-256-GCM). Keep `BANK_KEY_FILE` outside the volume if you want the key separate from the database.

If you lose the bank key while an IBAN is saved, Bon refuses to start and the details are gone.

## Guest links

The link holds a 128-bit random token and is the only credential. Whoever has it can pick for anyone on that bill and see the payment details, but can't confirm payments or reach other bills.
