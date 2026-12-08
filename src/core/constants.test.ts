import { describe, expect, it } from 'vitest';
import { LOADED_MESSAGE } from './constants';

describe('constants', () => {
  it('has the loaded message the e2e test looks for', () => {
    expect(LOADED_MESSAGE).toBe('ezCompare loaded');
  });
});
