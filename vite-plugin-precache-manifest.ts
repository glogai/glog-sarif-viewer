// Emits precache-manifest.json listing every built JS/CSS chunk, so public/sw.js can cache
// the hashed assets (including lazily loaded ones such as the PDF export libraries) for offline use.
import type { Plugin } from 'vite';

export default function precacheManifest(): Plugin {
  return {
    name: 'precache-manifest',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle)
        .filter((fileName) => /\.(js|css)$/.test(fileName))
        // Relative to the app's base; the service worker resolves them against its scope.
        .map((fileName) => fileName);

      this.emitFile({
        type: 'asset',
        fileName: 'precache-manifest.json',
        source: JSON.stringify(files),
      });
    },
  };
}
