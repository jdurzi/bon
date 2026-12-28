<p align="center"><img src="docs/banner.png" alt="Bon" /></p>

<p align="center">
  <a href="https://github.com/jdurzi/bon/releases"><img src="https://img.shields.io/github/v/release/jdurzi/bon?color=6e1f35" alt="Latest release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/jdurzi/bon?color=6e1f35" alt="MIT license" /></a>
</p>

Scan a receipt and split it between two or more people. You send the group one link, and everyone taps what they had and sees what they owe you. Only you need to sign in.

It works for dinner or groceries, and also for something like concert tickets, where all you have is an amount.

<p align="center">
  <img src="docs/pick.png" width="30%" alt="A guest picks what they had" />
  <img src="docs/pay.png" width="30%" alt="A guest sees what to pay" />
  <img src="docs/owner.png" width="30%" alt="The owner sees who has paid" />
</p>

Bon uses good old OCR (PP-OCR on ONNX Runtime) on your own server, instead of passing your data through some LLM. Photos are never written to disk. It misreads a line now and then, so check it before you share the link.

- Input: photo, scan, PDF, pasted text, typed lines or a single amount
- Shared items, and couples who pay together
- Fills in the amount on bunq (euros only) and Revolut links. Tikkie doesn't support that, so guests copy it
- Shows your IBAN for bank transfers, encrypted at rest
- Late additions after someone has paid: they pay the difference
- English and Dutch, any currency with two decimals

Payments aren't verified. You mark people as paid yourself.

## Run it

```bash
curl -O https://raw.githubusercontent.com/jdurzi/bon/main/compose.yaml
# set PUBLIC_URL, OWNER_NAME and OWNER_PASSWORD
docker compose up -d
```

Put it behind a reverse proxy that does TLS. All state is in `/data` (SQLite and the generated keys).

The image is distroless, runs as non-root and supports amd64 and arm64. It idles at about 60 MB of memory and peaks around 700 MB while reading a photo. `PHOTOS=off` disables that.

OIDC and the other environment variables are in [docs/configuration.md](docs/configuration.md). There is also a [Helm chart](charts/bon).

## Development

Node 24, TypeScript, Fastify, SQLite with Drizzle, and React. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). The bundled [PP-OCR](https://github.com/PaddlePaddle/PaddleOCR) models are Apache 2.0.
