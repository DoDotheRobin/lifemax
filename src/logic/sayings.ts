/** Daily sayings of Murmelius Maximus: short, grand and funny, never reproachful. */
export const SAYINGS: string[] = [
  'Ave, Robin! Die Arena wartet.',
  'Murmelius ist bereit. Du auch?',
  'Heute wird gestemmt.',
  'Ein Murmeltier, ein Helm, eine Hantel.',
  'Die Menge tobt. Nur noch nicht hörbar.',
  'Ruhm kommt Satz für Satz.',
  'Schild hoch, Hantel greifen!',
  'Auch Legenden fangen mit einem Satz an.',
  'Robin der Gewaltige betritt die Arena!',
  'Jeder Satz zählt, jede Wiederholung glänzt.',
];

function dayNumber(date: Date): number {
  // Local calendar day, independent of the time of day.
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
}

/** The same calendar day always gives the same saying. */
export function sayingOfDay(date: Date): string {
  return SAYINGS[dayNumber(date) % SAYINGS.length];
}
