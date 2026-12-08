# Glog.AI SARIF Viewer

A fast, private viewer for [SARIF](https://docs.oasis-open.org/sarif/sarif/v2.1.0/os/sarif-v2.1.0-os.html) security scan results.
Open a `.sarif` file in the browser, filter thousands of findings, read each finding's write-up
and fix, and export reports as PDF or Markdown. Files are parsed in your browser and never
uploaded.

![A finding with its code snippet and write-up](docs/images/finding.png)

## Features

- **Open any SARIF 2.1.0 file**: drop it anywhere on the page or choose it. A demo scan of a
  deliberately vulnerable sample bookstore (Java, TypeScript and Python) is one click away.
- **Find what matters**: findings are sorted by severity, with search across messages, rule ids
  and paths, severity filters and tag filters (CWE, OWASP and others). Long scans stay fast: only
  the rows in view are rendered.
- **Read the finding**: the code snippet with line numbers, then the scanner's write-up split into
  sections (description, fix, dependencies, mitigation, references, example) with links to each.
- **Scan overview**: counts per severity, the most common weaknesses and the files with the most
  findings; each one filters the list.
- **Share a finding**: the open finding is in the URL, so a link opens it directly.
- **Reports**: executive summary, technical details, OWASP Top 10:2021, CWE Top 25 (2024) and
  MITRE ATT&CK mappings, as PDF or Markdown, for the whole scan or the current filter.
- **Works offline and on phones**: installable as an app, the last scan comes back on the next
  visit, and the layout adapts to small screens.
- **Accessible**: keyboard operable throughout, screen reader labels, and colours that meet
  WCAG AA contrast.

| Scan overview | Phone | Executive report |
|---|---|---|
| ![Scan overview](docs/images/overview.png) | ![Finding on a phone](docs/images/phone-finding.png) | ![Executive summary PDF](docs/images/report-executive.png) |

## Privacy

The viewer is a static web app. SARIF files are read with the browser's File API and parsed in
the page; nothing is sent to a server. The last opened scan is kept in the browser's IndexedDB
so it comes back on the next visit; opening another file replaces it. The app loads no
analytics or third-party scripts.

## Quick start

Requirements: [Node.js](https://nodejs.org/) 22.12 or later.

```sh
npm ci
npm run dev
```

Then open http://localhost:8081 and choose a SARIF file, or open the demo scan.

To build the static app:

```sh
npm run build      # writes dist/
npm run preview    # serves dist/ on http://localhost:4173
```

`dist/` can be served by any static file host. To serve it from a sub-path, build with that
path as the base, for example `npm run build -- --base=/sarif-viewer/` for
`https://example.github.io/sarif-viewer/`. Serve it over HTTPS (or from `localhost`) so the
offline cache and app install work.

The [user guide](docs/user-guide.md) explains the views, filters and report types.

## Development

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload on port 8081 (local only; add `-- --host` to test from another device) |
| `npm run build` | Production build into `dist/`, including `third-party-notices.txt` |
| `npm run lint` | ESLint |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Browser tests (Playwright; run `npx playwright install chromium` once) |
| `npm run notices` | Rebuilds and refreshes `THIRD-PARTY-NOTICES.txt` |

The app is React 19, TypeScript, Vite, Tailwind CSS 4 and Radix UI. The main parts:

- `src/utils/sarifParser.ts`: SARIF to findings (severity mapping, exact duplicates merged).
- `src/pages/Index.tsx`: the page; `src/components/`: list, detail, overview, export menu.
- `src/utils/*Report.ts`, `exportUtils.ts`, `pdfKit.ts`: the reports.
- `src/utils/frameworkMappings.ts`: CWE to OWASP Top 10, CWE Top 25 and ATT&CK.
- `public/sw.js`: the offline cache.

## Contributing

Bug reports, ideas and pull requests are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md)
and follow the [code of conduct](CODE_OF_CONDUCT.md). To report a vulnerability, see
[SECURITY.md](SECURITY.md) instead of opening a public issue.

## License

Copyright 2025-2026 GLOG.AI d.o.o. Licensed under the [Apache License 2.0](LICENSE); see
[NOTICE](NOTICE).

The app bundles open-source packages under their own licenses, listed in
[THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt). The Glog.AI name, logos and the brand asset files in `public/` are trademarks, not licensed under the Apache License 2.0; see [TRADEMARKS.md](TRADEMARKS.md).
