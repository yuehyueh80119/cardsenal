// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchProducts, normName, normNumber } from './tcg-match.mjs';

const card = (n, ...e) => ({ n, s: n.toLowerCase(), e });
const prod = (id, name, num, rar) => ({ id, name, num, rar });

test('names: double-faced, tags and curly quotes are ignored', () => {
  assert.equal(normName('Fluvial Fatestone // Mocking Otter'), normName('Fluvial Fatestone'));
  assert.equal(normName('Silvie, Slime Sovereign (CSR)'), normName('Silvie, Slime Sovereign'));
  assert.equal(normName('Mirage’s Grave'), normName("Mirage's Grave"));
  assert.equal(normNumber('005B'), '5b');
  assert.equal(normNumber('14'), normNumber('014'));
});

test('set prefixes map to TCGplayer groups by majority, even with different codes', () => {
  const index = [card('Lavasoul Tiger', ['AMB', '111', 'u1', 2]), card('Arcane Sight', ['AMB', '242', 'u2', 2])];
  const groups = [
    { groupId: 1, abbr: 'AMB1E', products: [prod(10, 'Lavasoul Tiger', '111', 'Uncommon'), prod(11, 'Arcane Sight', '242', 'Uncommon'), prod(12, 'Booster Box')] },
    { groupId: 2, abbr: 'P', products: [prod(20, 'Lavasoul Tiger', '111', 'Promo')] },
  ];
  const { matches, prefixGroups } = matchProducts(index, groups);
  assert.equal(prefixGroups.get('AMB'), 1);
  assert.equal(matches.get('u1'), 10);
  assert.equal(matches.get('u2'), 11);
});

test('rarity picks between the normal and collector versions of one number', () => {
  const index = [card('Fabled Ruby Fatestone', ['HVN', '019', 'ur', 5], ['HVN', '019', 'csr', 7])];
  const groups = [
    {
      groupId: 1,
      abbr: 'HVN',
      products: [
        prod(1, 'Fabled Ruby Fatestone // Suzaku, Vermillion Phoenix (CSR)', '019', 'Collector Super Rare'),
        prod(2, 'Fabled Ruby Fatestone // Suzaku, Vermillion Phoenix', '019', 'Ultra Rare'),
        prod(3, 'Fabled Ruby Fatestone (Curio Foil)', '019', 'Ultra Rare'),
      ],
    },
  ];
  const { matches } = matchProducts(index, groups);
  assert.equal(matches.get('ur'), 2); // not the Curio Foil variant
  assert.equal(matches.get('csr'), 1);
});

test('cards not sold on TCGplayer stay unmatched', () => {
  const { matches, unmatched } = matchProducts([card('Ghost Card', ['P25', '999', 'x', 6])], [{ groupId: 1, abbr: 'P', products: [] }]);
  assert.equal(matches.size, 0);
  assert.equal(unmatched.length, 1);
});
