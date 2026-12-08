import { describe, expect, it } from 'vitest';
import { defaultSettings, parseSettings } from './settings';

describe('settings', () => {
  it('has plan defaults', () => {
    expect(defaultSettings()).toEqual({
      zip: null,
      enabledStores: {
        amazon: true,
        walmart: true,
        target: true,
        bestbuy: true,
        ebay: true,
        costco: true,
      },
      autoCheckPrice: 25,
      autoExpandPercent: 5,
      autoExpandDollars: 10,
      defaultMode: 'same',
      conditions: ['new'],
      sellerFilter: true,
    });
  });

  it('keeps valid values and replaces invalid ones field by field', () => {
    const s = parseSettings({
      zip: '1234',
      autoCheckPrice: 50,
      defaultMode: 'nonsense',
      enabledStores: { walmart: false, target: 'no' },
    });
    expect(s.zip).toBeNull();
    expect(s.autoCheckPrice).toBe(50);
    expect(s.defaultMode).toBe('same');
    expect(s.enabledStores.walmart).toBe(false);
    expect(s.enabledStores.target).toBe(true);
    expect(s.enabledStores.amazon).toBe(true);
  });

  it('accepts a 5-digit zip', () => {
    expect(parseSettings({ zip: '02139' }).zip).toBe('02139');
  });

  it('survives garbage', () => {
    expect(parseSettings('garbage')).toEqual(defaultSettings());
    expect(parseSettings(null)).toEqual(defaultSettings());
  });
});
