'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { validateMainPortfolio } = require('../../src/validators/portfolio.validator');
const { validatePublicPortfolioQuery } = require('../../src/validators/portfolio.validator');

test('accepts target university and faculty as unsigned INT strings', () => {
  const result = validateMainPortfolio({ title: 'Portfolio', universityId: '15', facultyId: '22' }, 'create');
  assert.equal(result.valid, true);
  assert.deepEqual(result.data, { title: 'Portfolio', visibility: 'private', universityId: '15', facultyId: '22' });
});

test('allows an unclassified portfolio and a university without a faculty', () => {
  assert.equal(validateMainPortfolio({ title: 'Portfolio' }, 'create').valid, true);
  assert.equal(validateMainPortfolio({ title: 'Portfolio', universityId: '15', facultyId: null }, 'create').valid, true);
});

test('rejects a faculty without its university and unsafe numeric IDs', () => {
  assert.equal(validateMainPortfolio({ title: 'Portfolio', facultyId: '22' }, 'create').valid, false);
  assert.equal(validateMainPortfolio({ title: 'Portfolio', universityId: 15 }, 'create').valid, false);
  assert.equal(validateMainPortfolio({ title: 'Portfolio', universityId: '4294967296' }, 'create').valid, false);
});

test('rejects client supplied ownership and authorization fields', () => {
  assert.equal(validateMainPortfolio({ title: 'Portfolio', userId: '9' }, 'create').valid, false);
  assert.equal(validateMainPortfolio({ title: 'Portfolio', role: 'admin' }, 'create').valid, false);
});

test('public portfolio directory accepts bounded search while retaining strict query validation', () => {
  assert.deepEqual(validatePublicPortfolioQuery({ q: '  scholarship  ', limit: '5' }), {
    valid: true, data: { limit: 5, cursor: null, q: 'scholarship' }
  });
  assert.equal(validatePublicPortfolioQuery({ q: 'x'.repeat(101) }).valid, false);
  assert.equal(validatePublicPortfolioQuery({ q: ['portfolio'] }).valid, false);
  assert.equal(validatePublicPortfolioQuery({ q: 'portfolio', debug: 'true' }).valid, false);
});
