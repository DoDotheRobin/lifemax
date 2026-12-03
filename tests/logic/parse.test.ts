import { describe, it, expect } from 'vitest';
import { parseNumber, formatKg, parseDuration, formatDuration, pacePerKm } from '../../src/logic/parse';

describe('parseNumber', () => {
  it('accepts comma and point', () => {
    expect(parseNumber('62,5')).toBe(62.5);
    expect(parseNumber('62.5')).toBe(62.5);
    expect(parseNumber('  60 ')).toBe(60);
  });
  it('accepts zero', () => {
    expect(parseNumber('0')).toBe(0);
  });
  it('rejects invalid input', () => {
    for (const s of ['', '   ', 'abc', '-5', '1,2,3', '1e3', ',', '.']) {
      expect(parseNumber(s), s).toBeNull();
    }
  });
});

describe('formatKg', () => {
  it('uses comma and drops trailing zeros', () => {
    expect(formatKg(62.5)).toBe('62,5 kg');
    expect(formatKg(60)).toBe('60 kg');
    expect(formatKg(61.25)).toBe('61,25 kg');
  });
});

describe('parseDuration', () => {
  it('parses minutes, M:SS and H:MM:SS', () => {
    expect(parseDuration('25')).toBe(1500);
    expect(parseDuration('25:30')).toBe(1530);
    expect(parseDuration('1:02:15')).toBe(3735);
    expect(parseDuration(' 25:30 ')).toBe(1530);
  });
  it('rejects invalid input', () => {
    for (const s of ['25:75', '', 'abc', '-5', '1:75:00', '1:2:3:4', '25:', ':30', '-1:30']) {
      expect(parseDuration(s), s).toBeNull();
    }
  });
});

describe('formatDuration', () => {
  it('formats under and over one hour', () => {
    expect(formatDuration(1530)).toBe('25:30');
    expect(formatDuration(3735)).toBe('1:02:15');
    expect(formatDuration(65)).toBe('1:05');
  });
});

describe('pacePerKm', () => {
  it('formats pace', () => {
    expect(pacePerKm(5, 1500)).toBe('5:00 /km');
    expect(pacePerKm(5, 1530)).toBe('5:06 /km');
  });
  it('returns en dash for zero or negative distance', () => {
    expect(pacePerKm(0, 1500)).toBe('–');
    expect(pacePerKm(-1, 1500)).toBe('–');
  });
});
