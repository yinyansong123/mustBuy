import { render } from 'preact';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/typography.css';
import { App } from './App';
import { setupPwaUpdates } from './pwa';

const root = document.getElementById('app');
if (root) {
  render(<App />, root);
}

setupPwaUpdates();
