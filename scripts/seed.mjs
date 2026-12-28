// Fills a running dev server with an invented dinner for 7. Usage: node scripts/seed.mjs
const base = 'http://localhost:5173';
const call = async (method, path, body) => {
  const r = await fetch(base + path, {
    method,
    headers: { origin: base, 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`${path} ${JSON.stringify(j)}`);
  return j;
};
const items = [
  ['Brood met smeersels', 2, 1700, true],
  ['Carpaccio', 1, 1650],
  ['Garnalenkroketjes', 2, 3100],
  ['Bier van de tap', 3, 1350],
  ['Fles Pinot Noir', 1, 3900],
  ['Hertenbiefstuk', 4, 13400],
  ['Zalmfilet', 2, 5700],
  ['Risotto truffel', 1, 2650],
  ['Crème brûlée', 1, 1050],
  ['Tiramisu', 3, 3150],
  ['Koffie', 5, 1875],
  ['Fooi', 1, 2500, true],
];
const lines = items.map(([name, qty, cents, table], i) => ({
  id: `l${i}`,
  name,
  qty,
  cents,
  table: !!table,
}));
const people = ['Jordan', 'Anna', 'Bram', 'Cees', 'Dewi', 'Els', 'Finn'].map((name, i) => ({
  id: `p${i}`,
  name,
  color: i,
  owner: i === 0,
}));
const b = await call('POST', '/api/bons', {
  title: 'Restaurant De Proef',
  totalCents: lines.reduce((n, l) => n + l.cents, 0),
  payUrl: 'https://example.com/betaal',
  publish: true,
  lines,
  people,
});
console.log(`${base}/${b.id}\n${base}/b/${b.token}`);
