<p align="center"><img src="docs/banner.png" alt="Bon" /></p>

<p align="center">
  <a href="https://github.com/jdurzi/bon/releases"><img src="https://img.shields.io/github/v/release/jdurzi/bon?color=6e1f35" alt="Latest release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/jdurzi/bon?color=6e1f35" alt="MIT license" /></a>
</p>

Bon is a self-hosted web app for splitting bills. Scan a receipt, share the link, and everyone selects their own items and pays their share. Guests don't need an account.

<p align="center">
  <img src="docs/pick.png" width="30%" alt="Guest selecting items" />
  <img src="docs/pay.png" width="30%" alt="Guest paying their share" />
  <img src="docs/owner.png" width="30%" alt="Owner overview of payments" />
</p>

## Features

- Add a bill from a photo, scan, PDF or pasted text, enter the items by hand, or split a single amount
- OCR runs on your own server instead of through an LLM. Photos are not stored
- Share items between people, or pay as a couple
- bunq (EUR) and Revolut links open with the amount filled in. With Tikkie and other links, guests copy the amount
- IBAN, PayID or any other payment instructions, encrypted in the database
- A currency per bill
- Installable on the home screen on iOS and Android
- Light and dark mode
- Optional notifications when a guest says they paid
- Password sign-in for a single user, or OIDC for multiple users who each see only their own bills
- English and Dutch

Bon does not detect payments. Guests can tell you they paid, and you confirm it yourself.

## Installation

```yaml
services:
  bon:
    image: ghcr.io/jdurzi/bon:1
    restart: unless-stopped
    ports:
      - 127.0.0.1:3000:3000
    volumes:
      - data:/data
    environment:
      PUBLIC_URL: https://bon.example.com
      OWNER_NAME: Alex
      OWNER_PASSWORD: change-this-password

volumes:
  data:
```

[compose.yaml](compose.yaml) is a more complete example with OIDC and a read-only container. For Kubernetes, use the [Helm chart](charts/bon).

- Bon listens on port 3000 over HTTP. Use a reverse proxy for HTTPS.
- `PUBLIC_URL` must match the address in your browser, otherwise signing in fails with `Invalid origin`.
- The container runs as UID 1000. If you use a bind mount, make it writable: `chown 1000:1000 ./data`.
- Memory usage is 50 to 110 MB when idle and about 700 MB while reading a photo. Allow at least 768 MB, or set `PHOTOS=off`.
- Images are available for amd64 and arm64.

See [Configuration](docs/configuration.md) for all options.

## Updating

```bash
docker compose pull && docker compose up -d
```

Database migrations run on startup. Images are tagged with the major version (`1`), minor version (`1.4`), full version and `latest`. To downgrade, restore a backup from before the update.

## Backup

Everything is stored in `/data`: a SQLite database and two generated keys. Stop the container and copy the whole directory. To restore, put it back and start the container.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Built with TypeScript, Fastify, React and SQLite.

## License

[MIT](LICENSE). The bundled [PP-OCR](https://github.com/PaddlePaddle/PaddleOCR) models are licensed under Apache 2.0.
