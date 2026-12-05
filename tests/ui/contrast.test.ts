import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/ui/theme.css', 'utf8');
function blockVars(block: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const m of block.matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    vars[m[1]] = m[2].toLowerCase();
  }
  return vars;
}

const lightBlock = /:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
const darkBlock =
  /@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';

const modes: Record<string, Record<string, string>> = {
  hell: blockVars(lightBlock),
  dunkel: blockVars(darkBlock),
};

function luminance(hex: string): number {
  const ch = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const pairs: [string, string][] = [
  ['fg', 'bg'],
  ['fg', 'surface'],
  ['on-accent', 'card'],
  ['on-accent', 'gold'],
  ['bg', 'fg'], // inverted surfaces: .primary, .done-btn[aria-pressed]
];

describe('Arena colour contrast (WCAG >= 7)', () => {
  for (const [mode, vars] of Object.entries(modes)) {
    it(`${mode}: --card and --gold are defined`, () => {
      expect(vars.card).toMatch(/^#/);
      expect(vars.gold).toMatch(/^#/);
    });
    for (const [a, b] of pairs) {
      it(`${mode}: ${a} on ${b} >= 7`, () => {
        expect(vars[a], a).toBeDefined();
        expect(vars[b], b).toBeDefined();
        expect(contrast(vars[a], vars[b])).toBeGreaterThanOrEqual(7);
      });
    }
  }
});

describe('Arena button styles', () => {
  it('.big.primary is inverted, not part of the gold .big rule', () => {
    expect(css).toMatch(/\.primary,\s*\.big\.primary\s*\{[^}]*background:\s*var\(--fg\)/);
    expect(css).not.toMatch(/\.big,\s*\.big\.primary/);
  });
  it('placeholder mascot features use the on-accent colour', () => {
    expect(css).toMatch(/\.murmelius-svg\s*\{[^}]*color:\s*var\(--on-accent\)/);
  });
});
