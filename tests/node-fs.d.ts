// @types/node is not installed; declare just what the contrast test needs.
declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string;
}
