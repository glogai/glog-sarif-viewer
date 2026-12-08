
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <App />
    </StrictMode>
);

// The service worker is for production builds only. On the dev server it served Vite's module
// requests itself and a reload then failed on most of them (net::ERR_FAILED, blank page), so in
// development any worker left over from an earlier visit is removed instead.
if ('serviceWorker' in navigator && !import.meta.env.PROD) {
    navigator.serviceWorker.getRegistrations()
        .then(registrations => registrations.forEach(registration => registration.unregister()))
        .catch(() => { /* nothing registered */ });
} else if ('serviceWorker' in navigator) {
    // Register the service worker after the page has loaded
    window.addEventListener('load', () => {
        navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
            .catch(error => {
                console.error('ServiceWorker registration failed:', error);
            });
    });

    // When an updated service worker takes over an already controlled page, reload once so the
    // page runs the new build instead of the one it was loaded with. The open scan survives the
    // reload: it is kept in IndexedDB (see utils/scanStore.ts).
    const hadController = !!navigator.serviceWorker.controller;
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController || reloading) return;
        reloading = true;
        window.location.reload();
    });
}
