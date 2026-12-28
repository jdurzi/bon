import { describe, expect, it } from 'vitest';
import words from './fixture-ocr.json';
import { parseMoney } from './money';
import { parseBest, parseText, parseWords, type Word } from './parse-receipt';

const short = (p: ReturnType<typeof parseText>) =>
  p.lines.map((l) => [l.qty, l.name, l.cents, l.table]);

describe('parse receipt', () => {
  it('reads a tilted photo of an invented receipt completely', () => {
    const p = parseWords(words);
    expect(p.title).toBe('RESTAURANT DE PROEF');
    expect(p.totalCents).toBe(46850);
    expect(p.lines).toHaveLength(13);
    expect(p.lines.reduce((n, l) => n + l.cents, 0)).toBe(46850);
    expect(short(p)[7]).toEqual([2, 'Zalmfilet', 5700, false]);
    expect(short(p)[12]).toEqual([1, 'Fooi', 2500, true]);
  });
  it('reads unit prices, x marks, tax letters, discounts and thousands', () => {
    const p = parseText(
      '3x Bier 4,50 13,50 A\n2 x Fles Pinot Noir  € 78,00\nKorting 5,00\nSubtotaal 86,50\nTotaal € 1.086,50\nBTW 9% 7,14\nPinpas 1.086,50',
    );
    expect(short(p)).toEqual([
      [3, 'Bier', 1350, false],
      [2, 'Fles Pinot Noir', 7800, false],
      [1, 'Korting', -500, true],
    ]);
    expect(p.totalCents).toBe(108650);
  });
  it('reads a name with its price on the next row', () =>
    expect(short(parseText('Café\nKoffie verkeerd\n2 x 3,50  7,00\nTotaal 7,00'))).toEqual([
      [2, 'Koffie verkeerd', 700, false],
    ]));
  it('reads an Australian cafe, pub and supermarket', () => {
    const cafe = parseText(
      'The Example Cafe\nABN 12 345 678 901\nTAX INVOICE\n2 x Flat White   $9.00\n1 x Smashed Avo  A$24.50\nSubtotal  $33.50\nCard surcharge 1.5%  $0.50\nTOTAL  $34.00\nGST included  $3.09\nEFTPOS  $34.00',
    );
    expect(cafe).toMatchObject({ title: 'The Example Cafe', totalCents: 3400 });
    expect(short(cafe)).toEqual([
      [2, 'Flat White', 900, false],
      [1, 'Smashed Avo', 2450, false],
      [1, 'Card surcharge 1.5%', 50, true],
    ]);
    const pub = parseText(
      '2 Parma @ 28.00   56.00\nJug Lager   $24.00\nPublic holiday surcharge 15%  12.00\nIncl. GST  $8.36\nBalance Due  $92.00\nVisa Debit  $92.00',
    );
    expect(pub.totalCents).toBe(9200);
    expect(short(pub)).toEqual([
      [2, 'Parma', 5600, false],
      [1, 'Jug Lager', 2400, false],
      [1, 'Public holiday surcharge 15%', 1200, true],
    ]);
    const shop = parseText(
      '^Bananas\n 0.842 kg NET @ $3.50/kg   2.95\nMilk 2L   3.10\n#Dishwash Tabs   18.00\nSpecial Discount  -4.00\n4 SUBTOTAL  $20.05\nTOTAL  $20.05',
    );
    expect(shop.totalCents).toBe(2005);
    expect(short(shop)).toEqual([
      [1, 'Bananas', 295, false],
      [1, 'Milk 2L', 310, false],
      [1, 'Dishwash Tabs', 1800, false],
      [1, 'Special Discount', -400, true],
    ]);
  });
  it('uses prices per piece when only those add up', () =>
    expect(short(parseText('2 Bier 4,00\n1 Wijn 6,00\nTotaal 14,00'))).toEqual([
      [2, 'Bier', 800, false],
      [1, 'Wijn', 600, false],
    ]));
  it('joins copied text that lists names and prices apart', () => {
    const p = parseText('Eetcafé\n2 Bier\n1 Wijn\nTotaal\n8,00\n6,00\n14,00');
    expect(short(p)).toEqual([
      [2, 'Bier', 800, false],
      [1, 'Wijn', 600, false],
    ]);
    expect(p.totalCents).toBe(1400);
  });
  it('reads prices per piece, wrapped names, halves and an English-style total', () => {
    const p = parseText(
      'Restaurant\nRestaurant De Proef\nBon 12\n2 202 G1as Bubbels 15.00 75.00\n2 Glas Alcoholvrij 13.00 26.00\nBubbels\n1/2 Arrangement 6 48.00 192.00\ngangen\n7 Menu 6 Gangen 120.00 840.00\nFris 4.50\nTe betalen € 1,137.50\nGeen betaling ontvangen',
    );
    expect(p.title).toBe('Restaurant De Proef');
    expect(p.totalCents).toBe(113750);
    expect(short(p)).toEqual([
      [5, 'Glas Bubbels', 7500, false],
      [2, 'Glas Alcoholvrij Bubbels', 2600, false],
      [4, '1/2 Arrangement 6 gangen', 19200, false],
      [7, 'Menu 6 Gangen', 84000, false],
      [1, 'Fris', 450, false],
    ]);
  });
  it('keeps tightly printed rows apart and ignores stacked digits and dividers', () => {
    const box = (text: string, x: number, y: number, w = 100, h = 29): Word => ({
      text,
      x,
      y,
      w,
      h,
    });
    const rows = [
      ['Thee', '3.50', '21.00'],
      ['Kaas', '18.00', '72.00'],
      ['Fris', '4.50', '4.50'],
      ['Soep', '9.00', '18.00'],
    ];
    const words = rows.flatMap(([n, u, t], i) => [
      box(n!, 70, 100 + i * 20),
      box(u!, 290, 92 + i * 20, 50),
      box(t!, 370, 89 + i * 20, 60),
    ]);
    const p = parseBest([[box('64', 38, 100, 17, 51), box('二1二二', 40, 60, 300), ...words]]);
    expect(short(p)).toEqual([
      [6, 'Thee', 2100, false],
      [4, 'Kaas', 7200, false],
      [1, 'Fris', 450, false],
      [2, 'Soep', 1800, false],
    ]);
  });
  it('drops a first letter that was read twice', () =>
    expect(short(parseText('4H Hertenbiefstuk 134,00\nT Tiramisu 9,00\nTotaal 143,00'))).toEqual([
      [4, 'Hertenbiefstuk', 13400, false],
      [1, 'Tiramisu', 900, false],
    ]));
  it('adds a tip written under the total', () => {
    const p = parseText('Wijn 6,00\nTotaal 6,00\nFooi 1,00');
    expect(p.totalCents).toBe(700);
    expect(p.lines).toHaveLength(2);
  });
});

describe('money', () => {
  it.each([
    ['1.234,56', 123456],
    ['89,5', 8950],
    ['€ 1 200', 120000],
    ['-12,50', -1250],
    ['42', 4200],
    ['abc', null],
    ['$12.50', 1250],
    ['CHF 1,234.50', 123450],
    ['1x2', null],
    ['', null],
  ])('%s', (s, c) => expect(parseMoney(s)).toBe(c));
  it('returns only what the API accepts, and stays quick on odd text', () => {
    const { lines } = parseText(`65 Nasi speciaal 12,50\n${'Heel lang '.repeat(15)} 3,00`);
    expect(lines[0]).toMatchObject({ name: '65 Nasi speciaal', qty: 1, cents: 1250 });
    expect(lines[1]!.name.length).toBeLessThanOrEqual(80);
    const start = performance.now();
    parseText(`Koffie${' '.repeat(5000)}x`);
    expect(performance.now() - start).toBeLessThan(200);
  });
});
