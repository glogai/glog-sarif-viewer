# Changelog

Notable changes to the SARIF Viewer. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [1.0.0] - Unreleased

First open-source release.

- Open SARIF 2.1.0 files by drop or file choice, or open the bundled demo scan; files are parsed
  in the browser and never uploaded.
- Findings list sorted by severity, with search, severity and tag filters, keyboard navigation
  and rendering that stays fast for thousands of findings.
- Finding detail with the code snippet, the write-up split into linked sections, and copy
  buttons; links to a finding through the URL.
- Scan overview with counts per severity, top weaknesses and the files with the most findings.
- Reports as PDF or Markdown: executive summary, technical details, OWASP Top 10:2021,
  CWE Top 25 (2024) and MITRE ATT&CK mappings.
- Works offline, installs as an app, keeps the last scan between visits, and adapts to phones.
