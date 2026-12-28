# Configuration

Bon is configured with environment variables. Add `_FILE` to any variable to read its value from a file, for example `OWNER_PASSWORD_FILE=/run/secrets/bon_password`.

| Variable | Default | Description |
| --- | --- | --- |
| `PUBLIC_URL` | | **Required.** URL of your instance. Subpaths are not supported |
| `AUTH` | `password` | `password` for a single user, `oidc` for multiple users, or `none` |
| `OWNER_NAME` | | Your name, shown to guests. **Required** unless you use OIDC |
| `OWNER_PASSWORD` | | **Required** for `password`. At least 8 characters |
| `DEFAULT_LANGUAGE` | `en` | `en` or `nl`. Users can switch |
| `CURRENCY` | `EUR` | ISO 4217 code for the first bill of a new user. After that, Bon suggests the currencies they use and are paid in. Currencies without two decimals, such as JPY, are not supported |
| `NUMBER_FORMAT` | `auto` | `auto` uses the browser's locale. Set a locale such as `nl-NL` to use one format for everyone |
| `PHOTOS` | `on` | `off` disables OCR. PDFs that contain text still work |
| `NOTIFICATIONS` | `on` | `off` removes the option for everyone, see [Notifications](#notifications) |
| `TRUST_PROXY` | private networks | IP addresses or ranges of your reverse proxy, comma-separated, or `none` |
| `AUTH_SECRET` | generated | Secret for signing sessions. At least 32 characters |
| `BANK_KEY` | generated | Key for encrypting payment details. 64 hex characters (`openssl rand -hex 32`) |
| `PORT` | `3000` | |
| `LOG_LEVEL` | `info` | |

## OIDC

Set `AUTH=oidc` and create a client with this redirect URI:

```
https://bon.example.com/api/auth/callback/oidc
```

| Variable | Default | Description |
| --- | --- | --- |
| `OIDC_ISSUER` | | **Required.** Issuer URL |
| `OIDC_CLIENT_ID` | | **Required** |
| `OIDC_CLIENT_SECRET` | | **Required** |
| `OWNER_EMAILS` | | **Required.** Email addresses that can sign in, comma-separated, or `*` for all users |
| `OIDC_NAME` | | Provider name on the sign-in button |
| `OIDC_PROVIDER_ID` | `oidc` | Last part of the redirect URI |

Bon only accepts users with `email_verified: true`. Authentik returns `false` by default since 2025.10, see [their documentation](https://docs.goauthentik.io/add-secure-apps/providers/oauth2/verify-email-address/).

If you switch from a password to OIDC, existing bills are assigned to the first address in `OWNER_EMAILS`.

## No authentication

With `AUTH=none`, anyone who can access Bon can manage all bills. Only use this behind a VPN or an authenticating proxy. If you use a proxy, allow `/b/*`, `/api/b/*` and `/assets/*` without authentication so guest links keep working.

## Notifications

Signed-in users can turn on notifications in Bon's settings. They are off until someone does, and guests never get them. Bon sends one when a guest taps "I've paid", or when a guest opened a payment link or copied the payment details and said nothing for 5 minutes. Bon does not check whether the money arrived.

- Requires HTTPS. On iPhone and iPad, Bon also has to be on the home screen
- The server needs outbound access to the push service of the browser: `*.push.apple.com`, `fcm.googleapis.com`, `*.push.services.mozilla.com` or `*.notify.windows.com`
- The text is encrypted for the receiving device; the push service cannot read it
- Signing out or changing the password stops them
- If `AUTH_SECRET` changes, a device gets notifications again after opening Bon once

## Security

- Guest links contain a random 128-bit token. Anyone with the link can select items for anyone on that bill and see its payment details. Guests cannot confirm payments or access other bills.
- Saved payment details (links, IBANs, PayIDs and account names) are encrypted with AES-256-GCM. The rest of the database is not encrypted, including payment links that belong to a single bill, such as Tikkie.
- The encryption key is stored in `/data/bank.key`. To keep it separate from the database, use `BANK_KEY_FILE`. If payment details are saved and the key is lost, they cannot be recovered and Bon will not start.

## Health check

`GET /health` returns `200` when Bon and its database are available. The image has a built-in health check.
