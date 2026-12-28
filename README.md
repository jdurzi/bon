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

Bon uses good old OCR on your own server, instead of passing your data through some LLM, and it doesn't keep the photo. It misreads a line now and then, so check it before you share the link.

- Takes photos, scans, PDFs and pasted text. You can also type the lines yourself.
- Items can be shared, and couples can pay together.
- bunq (euros only) and Revolut links open with the amount filled in. Tikkie doesn't allow that, so people copy it.
- You can add your IBAN for bank transfers.
- Someone who forgot something can add it later and pay the difference.
- English and Dutch.

Bon can't see your bank account. You mark people as paid yourself.

## Run it

```bash
curl -O https://raw.githubusercontent.com/jdurzi/bon/main/compose.yaml
```

Put your address, name and password in `compose.yaml`, then start it:

```bash
docker compose up -d
```

You need a reverse proxy with https in front of it. Your bills are in the `/data` volume, so back that up.

You can also sign in with Authentik, Authelia, Keycloak, Pocket ID or another OpenID Connect provider. That and the other settings are in [docs/configuration.md](docs/configuration.md). For Kubernetes there is a [Helm chart](charts/bon).

## Contributing

Bug reports and small fixes are welcome, see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). The text recognition is [PP-OCR](https://github.com/PaddlePaddle/PaddleOCR) (Apache 2.0).
