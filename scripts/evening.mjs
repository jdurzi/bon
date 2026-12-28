// Lets everyone but the couple Anna and Bram pick through the API. Usage: node scripts/evening.mjs <bon id>
const base = 'http://localhost:5173',
  id = process.argv[2];
const call = async (method, path, body) => {
  const r = await fetch(base + path, {
    method,
    headers: { origin: base, ...(body && { 'content-type': 'application/json' }) },
    body: body && JSON.stringify(body),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`${path} ${JSON.stringify(j)}`);
  return j;
};
const b = await call('GET', `/api/bons/${id}`);
const u = `/api/b/${b.token}`;
const others = b.people.filter((p) => !['Anna', 'Bram'].includes(p.name));
const groups = [];
for (const p of others)
  groups.push([p, (await call('POST', `${u}/join`, { personIds: [p.id] })).groupId]);
let i = 0;
for (const l of b.lines.filter((x) => !x.table))
  for (let s = 0; s < l.qty; s++) {
    if (b.claims.some((c) => c.lineId === l.id && c.slot === s)) continue;
    const [p, g] = groups[i++ % groups.length];
    await call('POST', `${u}/${g}/claim`, { lineId: l.id, slot: s, personIds: [p.id], on: true });
  }
for (const [, g] of groups) await call('POST', `${u}/${g}/pay`);
