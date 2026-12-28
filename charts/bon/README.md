# Helm chart

```bash
kubectl create secret generic bon --from-literal=OWNER_PASSWORD=...
helm install bon oci://ghcr.io/jdurzi/charts/bon --set existingSecret=bon \
  --set env.PUBLIC_URL=https://bon.example.com --set env.OWNER_NAME=Alex
```

See [values.yaml](values.yaml). `env` takes any [variable](../../docs/configuration.md); `existingSecret` is for the secret ones.

Single replica with `Recreate`, because of SQLite. The PVC is kept on uninstall.
