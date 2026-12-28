# Configuration

Settings are environment variables. To read one from a file, such as a Docker secret, add `_FILE` to its name.

| Variable | Default | |
| --- | --- | --- |
| `PUBLIC_URL` | | The address people open. Required |
| `OWNER_NAME` | | Your name, as guests see it. With `oidc`, only needed if your provider doesn't send one |
| `OWNER_PASSWORD` | | Required with a password. At least 8 characters |
| `DEFAULT_LANGUAGE` | `en` | `en` or `nl`. Visitors can switch |
| `CURRENCY` | `EUR` | A code such as `USD` or `GBP` |
| `NUMBER_FORMAT` | `auto` | `auto` follows the visitor's device. `nl-NL` shows 78,50 to everyone, `en-GB` shows 78.50 |
| `PHOTOS` | `on` | `off` turns off OCR, which needs about 700 MB of memory while it reads. PDFs that contain text still work |
| `TRUST_PROXY` | private networks | Addresses of your reverse proxy, or `none` |
| `AUTH_SECRET` | generated | Signs the sessions |
| `BANK_KEY` | generated | Encrypts saved bank details, 64 hex characters |
| `PORT` | `3000` | |
| `LOG_LEVEL` | `info` | |

## Signing in with OpenID Connect

| Variable | Default | |
| --- | --- | --- |
| `AUTH` | `password` | `password`, `oidc` or `none` |
| `OWNER_EMAILS` | | Required. Who may sign in, separated by commas, or `*` for everyone your provider lets in. People only see their own bills |
| `OIDC_ISSUER` | | Required, from your provider |
| `OIDC_CLIENT_ID` | | Required, from your provider |
| `OIDC_CLIENT_SECRET` | | Required, from your provider |
| `OIDC_NAME` | | The name on the sign-in button |
| `OIDC_PROVIDER_ID` | `oidc` | The last part of the callback address |

The callback address is `PUBLIC_URL/api/auth/callback/oidc`.

Your provider has to mark the email address as verified. Authentik doesn't do that by default.

If you switch from a password to `oidc`, your bills go to the first address in `OWNER_EMAILS`.

## No sign-in

With `AUTH=none`, anyone who can open Bon can change every bill, so keep it behind a VPN or your own login page. Guests still need `/b/*`, `/api/b/*` and `/assets/*`.

## Backups

Back up the whole `/data` volume. It has the database and two generated keys. If you saved an IBAN and lose `bank.key`, Bon won't start and the bank details can't be recovered.

Your IBAN and account name are encrypted in the database. Everything else in it is readable. The key is in the same volume, so set `BANK_KEY_FILE` to a file somewhere else if you want them apart. When you move an existing key, copy it exactly.

## Guest links

Anyone with the link can pick for anyone on that bill and see where to send the money. They can't mark payments as received or open your other bills.
