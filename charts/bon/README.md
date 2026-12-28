# Helm chart

Copy [values.yaml](values.yaml), fill in `PUBLIC_URL` and `OWNER_NAME`, then:

```bash
kubectl create secret generic bon --from-literal=OWNER_PASSWORD=change-this-password
helm install bon oci://ghcr.io/jdurzi/charts/bon --values values.yaml --set existingSecret=bon
```

`env` takes all the [settings](../../docs/configuration.md). Keep passwords in the secret.

There is always one pod, because the database is a file. The volume stays when you uninstall.
