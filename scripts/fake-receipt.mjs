// Draws an invented restaurant receipt as a slightly bad phone photo, for trying the OCR.
// Usage: node scripts/fake-receipt.mjs out.jpg

import { writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';

const rows = [
  ['2', 'Brood met smeersels', '17,00'],
  ['1', 'Carpaccio', '16,50'],
  ['2', 'Garnalenkroketjes', '31,00'],
  ['3', 'Bier van de tap', '13,50'],
  ['2', 'Fles Pinot Noir', '78,00'],
  ['1', 'Crème brûlée', '10,50'],
  ['4', 'Hertenbiefstuk', '134,00'],
  ['2', 'Zalmfilet', '57,00'],
  ['1', 'Risotto truffel', '26,50'],
  ['5', 'Koffie', '18,75'],
  ['1', 'Café Dokkumer', '9,25'],
  ['3', 'Tiramisu', '31,50'],
];
const W = 1500,
  H = 2000;
const c = createCanvas(W, H),
  g = c.getContext('2d');
g.fillStyle = '#5b4636';
g.fillRect(0, 0, W, H);
g.translate(W / 2, H / 2);
g.rotate(0.025);
g.translate(-W / 2, -H / 2);
g.fillStyle = '#efece4';
g.fillRect(300, 80, 900, 1840);
g.fillStyle = '#33312e';
g.textBaseline = 'top';
const font = (s, b = '') => (g.font = `${b} ${s}px "Courier New"`);
const right = (t, y) => g.fillText(t, 1150 - g.measureText(t).width, y);
font(52, 'bold');
g.fillText('RESTAURANT DE PROEF', 420, 140);
font(32);
g.fillText('Grote Markt 1, Groningen', 500, 215);
g.fillText('Tafel 14   25-12-2026 21:43', 350, 290);
let y = 390;
font(36);
for (const [q, n, p] of rows) {
  g.fillText(q, 350, y);
  g.fillText(n, 420, y);
  right(p, y);
  y += 74;
}
y += 20;
g.fillText('Fooi', 420, y);
right('25,00', y);
y += 90;
font(46, 'bold');
g.fillText('TOTAAL', 350, y);
right('EUR 468,50', y);
y += 90;
font(30);
g.fillText('BTW 9%  over 312,00', 350, y);
right('25,76', y);
y += 55;
g.fillText('PIN', 350, y);
right('468,50', y);
y += 75;
g.fillText('Bedankt en tot ziens!', 480, y);
const shade = g.createLinearGradient(300, 0, 1200, 1900);
shade.addColorStop(0, 'rgba(0,0,0,0)');
shade.addColorStop(1, 'rgba(0,0,0,.42)');
g.fillStyle = shade;
g.fillRect(0, 0, W, H);
const small = createCanvas(W * 0.7, H * 0.7),
  s = small.getContext('2d');
s.filter = 'blur(0.7px)';
s.drawImage(c, 0, 0, W * 0.7, H * 0.7);
writeFileSync(process.argv[2], small.toBuffer('image/jpeg', 62));
