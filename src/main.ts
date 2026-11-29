import './ui/styles.css';
import { openStore } from './storage/db';
import { App } from './ui/app';

const root = document.getElementById('app');
if (!root) throw new Error('#app missing');

openStore()
  .then((db) => new App(root).start(db))
  .catch((e: unknown) => {
    root.textContent = `Could not open local storage (IndexedDB): ${String(e)}`;
  });
