import { render } from 'preact';
import { describe, expect, it } from 'vitest';
import { Options } from './Options';

describe('Options', () => {
  it('renders a heading', () => {
    const root = document.createElement('div');
    render(<Options />, root);
    expect(root.querySelector('h1')?.textContent).toBe('ezCompare settings');
  });
});
