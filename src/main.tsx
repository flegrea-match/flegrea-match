import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import './index.css';
import { setupAppHeight } from './appHeight';
import { setupPwaAutoUpdate } from './pwaUpdate';
import { setupFirestoreNetworkResume } from './infrastructure/firebase/client';

// PWA da usare come app nativa: blocca pinch-zoom e double-tap zoom
// di Safari/iOS, lasciando attivi scroll verticale e tocchi normali.
for (const eventName of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(eventName, (event) => event.preventDefault(), {
    passive: false,
  });
}
document.addEventListener('dblclick', (event) => event.preventDefault(), {
  passive: false,
});

setupAppHeight();
setupPwaAutoUpdate();
setupFirestoreNetworkResume();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
