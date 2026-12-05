import { readFileSync } from 'node:fs';
import { fireEvent, render } from '@testing-library/preact';
import { describe, expect, it } from 'vitest';
import { Murmelius } from '../../src/ui/Murmelius';

describe('Murmelius', () => {
  it('renders the png and falls back to svg on error', () => {
    const { container, getByText } = render(<Murmelius pose="jubeln" say="Ave!" />);
    const img = container.querySelector('img')!;
    expect(img.getAttribute('src')).toContain('maskottchen/jubeln.png');
    expect(container.querySelector('.murmelius--jubeln')).not.toBeNull();
    fireEvent.error(img);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')).not.toBeNull();
    expect(getByText('Ave!')).toBeTruthy();
  });
});

describe('theme.css animations', () => {
  const css = readFileSync('src/ui/theme.css', 'utf8');
  it('never loops and respects reduced motion', () => {
    expect(css).not.toContain('infinite');
    expect(css).toContain('prefers-reduced-motion: reduce');
    expect(css).toContain('animation: none');
  });
});
