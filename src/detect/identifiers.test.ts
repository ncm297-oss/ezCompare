import { describe, expect, it } from 'vitest';
import { gtinToUpc, normalizeGtin, normalizeMpn, parsePrice } from './identifiers';

describe('normalizeGtin', () => {
  it.each([
    ['027242044739', '00027242044739'], // UPC-A
    ['0027242044739', '00027242044739'], // EAN-13 with leading zero
    ['4006381333931', '04006381333931'], // EAN-13
    ['00027242044739', '00027242044739'], // GTIN-14
    ['873000039', null], // 9 digits is not a GTIN length
    ['0 27242 04473 9', '00027242044739'], // spaces as printed on a barcode
    [27242044739, null], // number lost its leading zero: 11 digits
  ])('%s -> %s', (input, expected) => {
    expect(normalizeGtin(input)).toBe(expected);
  });

  it('accepts GTIN-8', () => {
    expect(normalizeGtin('96385074')).toBe('00000096385074');
  });

  it('rejects a bad check digit', () => {
    expect(normalizeGtin('027242044731')).toBeNull();
  });

  it('rejects all zeros, empty and non-strings', () => {
    expect(normalizeGtin('000000000000')).toBeNull();
    expect(normalizeGtin('')).toBeNull();
    expect(normalizeGtin(null)).toBeNull();
    expect(normalizeGtin({ gtin: '027242044739' })).toBeNull();
  });
});

describe('gtinToUpc', () => {
  it('returns the 12-digit UPC when there is one', () => {
    expect(gtinToUpc('00027242044739')).toBe('027242044739');
    expect(gtinToUpc('04006381333931')).toBeNull();
  });
});

describe('normalizeMpn', () => {
  it('trims and collapses whitespace', () => {
    expect(normalizeMpn('  WH1000XM6/B \n')).toBe('WH1000XM6/B');
  });
  it.each(['', 'N/A', 'na', 'Does not apply', 'none'])('treats %j as missing', (v) => {
    expect(normalizeMpn(v)).toBeNull();
  });
});

describe('parsePrice', () => {
  it.each([
    [79, 79],
    ['89.99', 89.99],
    ['$1,299.99', 1299.99],
    ['USD 34.00', 34],
    [12.345, 12.35],
  ])('%j -> %j', (input, expected) => {
    expect(parsePrice(input)).toBe(expected);
  });
  it.each([0, -5, 'free', '', null, Number.NaN])('rejects %j', (v) => {
    expect(parsePrice(v)).toBeNull();
  });
});
