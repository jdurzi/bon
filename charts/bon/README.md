# Helm chart

```bash
kubectl create secret generic bon --from-literal=OWNER_PASSWORD=change-this-password

helm install bon oci://ghcr.io/jdurzi/charts/bon \
  --set env.PUBLIC_URL=https://bon.example.com \
  --set env.OWNER_NAME=Alex \
  --set existingSecret=bon
```

Set any [environment variable](../../docs/configuration.md) under `env`, and put sensitive ones in `existingSecret`. See [values.yaml](values.yaml) for ingress, storage and resources.

Bon uses SQLite and runs as a single replica. The persistent volume claim is kept when you uninstall the chart.
