// DailyTrack Application Entry Point

import { store } from './store.js';
import { UIController } from './ui.js';

function bootstrap() {
  const ui = new UIController(store);

  // Re-render whenever store updates
  store.subscribe(() => {
    ui.render();
  });

  // Initial render
  ui.render();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
