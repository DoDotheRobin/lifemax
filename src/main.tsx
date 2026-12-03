import { render } from 'preact';
import './ui/theme.css';
import { App } from './ui/App';

// Ask the browser to keep the data (fewer automatic evictions). The answer does not matter.
try {
  navigator.storage?.persist?.().catch(() => undefined);
} catch {
  // not supported
}

render(<App />, document.getElementById('app')!);
