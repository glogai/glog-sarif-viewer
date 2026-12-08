# User guide

The SARIF Viewer shows the results of a security scan saved as a SARIF 2.1.0 file. Everything
happens in your browser: the file is not uploaded anywhere.

## Opening a scan

- **Drop** a `.sarif` (or `.json`) file anywhere on the page, or select **Choose file**.
- **Open demo scan** on the welcome screen loads a scan of a small online bookstore
  written with security flaws on purpose, so you can try the viewer without a file of your own.
- Opening another file replaces the current scan. If a file is not valid SARIF, the viewer says
  why and keeps the scan that was open.
- The last opened scan is kept in your browser and comes back on your next visit, with the date
  it was saved. A very large scan that the browser cannot store is shown but not kept.

![Welcome screen](images/welcome.png)

## The findings list

The list on the left shows every finding, most severe first. Findings with the same title sit
together, so one issue found in several places reads as a group.

- **Search** matches the message, the rule id and the file path. Press `/` to jump to the search
  box and `Esc` to clear it.
- **Severity buttons** (Critical, High, Medium, Low and so on, with their counts) switch each
  level on or off.
- **Tags** filters by the scanner's tags, such as CWE ids or OWASP categories. A finding shows
  when it has any of the chosen tags.
- **Clear** removes all filters.
- The heading shows how many findings match, out of the total. When the scan contains exact
  duplicates (same rule, location, message and level), they are merged into one finding and the
  heading also shows the number of SARIF results.

Keyboard: the arrow keys (or `j` and `k`) move through the list, `Home` and `End` jump to the
first and last finding, and `Enter` or `Space` opens the selected one.

The divider between the list and the detail pane can be dragged, or moved with the arrow keys
when it has focus. The button at the left of the header hides and shows the list. The list
always starts open, at the width you last gave it.

## Scan overview

With a scan open and no finding selected, the right side shows the scan overview: the count per
severity, the most frequent weaknesses (CWE) and the files with the most findings. Select any of
them to filter the list to it. **Overview** in a finding's header returns here.

![Scan overview](images/overview.png)

## A finding

Selecting a finding shows its details:

- the severity, tags, title and location (`File.java:67:21`, with a button to copy it);
- **Code snippet**: the lines the scanner reported, numbered from the finding's line;
- the scanner's write-up, split into sections such as Description, Fix, Dependencies,
  Mitigation and References. The links under the location jump to each section.
- **Standalone Example (not your code)**, when the write-up has one, starts collapsed: it is a
  self-contained program that shows the weakness, not code from your project.

Code blocks have a copy button. **Previous** and **Next** in the header step through the findings
that match the current filters.

The address bar holds the open finding (`?f=...`), so you can bookmark or share a link to it. The
link opens the finding for anyone who has the same scan open in their viewer.

## Reports

**Export report** in the header builds a report from the findings the current filters show. The
menu says what it will cover ("Covers all 83 findings", or the filtered count).

| Report | What it contains |
|---|---|
| Executive summary | Counts per severity, the top risk categories, the top issues with where they are, their risk and how to fix them, recommended actions, and an appendix of every finding |
| Technical details | Every finding with its rule, location, tags, code snippet and full write-up |
| OWASP Top 10:2021 | Findings grouped by OWASP category, with the ones that do not map listed separately |
| CWE Top 25 (2024) | Findings grouped by weakness on the 2024 CWE Top 25 list |
| MITRE ATT&CK | Findings grouped by likely attack technique. Where the scan has no ATT&CK tags, techniques are inferred from each finding's CWE and are indicative. |

Each report downloads as a PDF or as Markdown. The framework mappings use the CWE ids and tags
in the scan; a finding without either cannot be mapped and is listed as such.

![Executive summary, first page](images/report-executive.png)

## Severity

SARIF files use one of two scales, and the viewer shows both with the same colours:

| Colour | Security scale | Standard SARIF level |
|---|---|---|
| Dark red | Critical | |
| Red | High | Error |
| Orange | Medium | Warning |
| Yellow | Low | Note |
| Blue | Informational | Info |

SARIF's level `none` shows as Info. When a result has no level of its own, the viewer uses the
rule's `security-severity` property: a score on GitHub's scale (9.0 and up Critical, 7.0 to 8.9
High, 4.0 to 6.9 Medium, below 4.0 Low, 0 Informational) or a level name. Without one, it uses
the rule's default level, and otherwise shows the result as a Warning, the SARIF default.

## Phones and offline use

On a phone the list and the finding take the whole screen in turn; the back button returns to
the list. The viewer works offline once it has been opened, and the browser can install it as an
app (**Install App** in the header, where the browser offers it).

| List | Finding |
|---|---|
| ![List on a phone](images/phone-list.png) | ![Finding on a phone](images/phone-finding.png) |
