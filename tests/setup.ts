// jsdom has no matchMedia. Default every test to the installed Home Screen app
// (display-mode: standalone); browser-mode tests override this.
export function stubDisplayMode(standalone: boolean): void {
  window.matchMedia = (query: string) =>
    ({
      matches: standalone && query === '(display-mode: standalone)',
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
}

stubDisplayMode(true);
