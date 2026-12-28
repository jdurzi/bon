![Bon: split the bill, everyone pays their part](docs/banner.png)

Scan a receipt, share one link, and everyone taps what they had. Bon works out who pays what, to the cent. Your guests need no app and no account.

<p align="center">
  <img src="docs/pick.png" width="30%" alt="Tap what you had" />
  <img src="docs/pay.png" width="30%" alt="Pay your part" />
  <img src="docs/owner.png" width="30%" alt="See who has paid" />
</p>

- Start from a photo, a scan, a PDF, pasted text, typed lines, or one amount
- Share items, or pay together as a couple
- Fills in the amount on bunq.me (in euros) and Revolut, and copies it for Tikkie or any other link
- Add your IBAN for people who would rather make a bank transfer
- Forgot something after paying? Add it and pay the difference
- Photos are read on your own server and never stored
- English and Dutch

## Run it

Download [`compose.yaml`](compose.yaml), change the address, name and password, then:

```bash
docker compose up -d
```

Put a reverse proxy with https in front; on another machine, change `127.0.0.1` in the ports. Everything is kept in the `/data` volume. The image has no shell and does not run as root.

On Kubernetes, with your settings in [`values.yaml`](charts/bon/values.yaml):

```bash
kubectl create secret generic bon --from-literal=OWNER_PASSWORD=change-this-password
helm install bon oci://ghcr.io/jdurzi/charts/bon --values values.yaml --set existingSecret=bon
```

## Settings

| Variable | Default | |
| --- | --- | --- |
| `PUBLIC_URL` | | The address people open. Required |
| `AUTH` | `password` | `password`, `oidc`, or `none` |
| `OWNER_NAME` | | Guests see who they pay. With `oidc`, only for a provider that sends no name |
| `OWNER_PASSWORD` | | For `password`; at least 8 characters |
| `OWNER_EMAILS` | | For `oidc`: who may sign in, comma-separated, or `*` for everyone your provider lets in. Each person sees only their own bills |
| `OIDC_ISSUER`<br>`OIDC_CLIENT_ID`<br>`OIDC_CLIENT_SECRET` | | From your provider. The callback is `PUBLIC_URL/api/auth/callback/oidc`. The provider has to say the email address is verified, which Authentik does not do by default |
| `OIDC_NAME` | | Shown on the sign-in button |
| `OIDC_PROVIDER_ID` | `oidc` | The last part of the callback |
| `DEFAULT_LANGUAGE` | `en` | `en` or `nl`. Everyone can switch |
| `CURRENCY` | `EUR` | A code such as `USD` or `GBP` |
| `NUMBER_FORMAT` | `auto` | `auto` follows each visitor's own device. Or one for everyone, such as `nl-NL` (78,50) or `en-GB` (78.50) |
| `PHOTOS` | `on` | `off` turns off photo reading, which needs about 700 MB of memory while it works. A PDF with text in it still works. The rest uses about 60 MB |
| `TRUST_PROXY` | private networks | Addresses of your reverse proxy, or `none` |
| `BANK_KEY` | made for you | Encrypts saved bank details. Use `BANK_KEY_FILE` for a mounted secret |
| `AUTH_SECRET` | made for you | Signs the sessions |
| `PORT`, `LOG_LEVEL` | `3000`, `info` | |

Add `_FILE` to a name to read it from a file, for Docker secrets.

With `AUTH=none`, everyone who can open Bon can change every bill. Only use it behind a VPN or your own login page. To let guests in there, open only `/b/*`, `/api/b/*` and `/assets/*`.

Your bills stay yours when you switch between a password and `oidc`; with several `OWNER_EMAILS`, the first one gets them.

Anyone with a guest link can pick for anyone on that bill, so share it only with the people on it. Guests cannot confirm payments or see your other bills.

## Bank details and backups

Bon encrypts the saved IBAN and account holder's name together with AES-256-GCM. Each save uses a fresh nonce and binds the record to the owner. Payment links and receipt contents remain readable in SQLite. Use HTTPS and treat the guest link as private. Anyone with it can select a payer and see the transfer details once the amount is fixed.

By default Bon generates a separate key in `/data/bank.key` with owner-only permissions. This protects a copy of the database alone. Anyone with both the volume and the key can read the details. For stronger separation, mount a secret outside the data volume and set `BANK_KEY_FILE` to its path. For a new installation, generate 32 random bytes as 64 hex characters with `openssl rand -hex 32`. To move an existing installation to a secret, use the exact contents of its current key file, verify the restart, then remove the redundant volume copy.

**Back up the key separately and securely.** Losing it makes encrypted details unrecoverable. Bon refuses to start if it cannot authenticate them. Changing `AUTH_SECRET` does not change the bank key.

Before upgrading, make a protected backup. On first startup Bon encrypts existing bank details and clears the old columns. Earlier backups and snapshots can still contain plaintext. To roll back, restore the matching pre-upgrade backup. Finish unsaved browser drafts before upgrading, since Bon cannot safely assign older local drafts to an owner.

## Development

```bash
npm install
npm run models   # only for reading photos
npm run dev      # http://localhost:5173
npm run seed     # an example dinner, while dev is running
```

`npm run check`, `npm test` and `npm run test:e2e` (after `npm run build`) check everything.

## License

[MIT](LICENSE) © Jordan Durzi. Text recognition by [PP-OCR](https://github.com/PaddlePaddle/PaddleOCR) (Apache 2.0).
