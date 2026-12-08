# Security policy

## Reporting a vulnerability

Please report security problems privately, not in a public issue. Use GitHub's private
vulnerability reporting: open the repository's **Security** tab and select
**Report a vulnerability**. If you cannot use it, email info@glog.ai.

Include what you found, how to reproduce it (a SARIF file that triggers it, if there is one) and
its impact as you see it. We aim to reply promptly and will keep you informed while we work on a
fix. We are happy to credit you in the advisory unless you prefer otherwise.

## Supported versions

Fixes are made on `main` and in the latest release.

## Scope

The viewer runs entirely in the browser and treats SARIF files as untrusted input. Of particular
interest:

- script injection through content in a SARIF file (messages, write-ups, snippets, paths);
- anything that sends a file's content, or part of it, off the user's machine;
- problems in the generated PDF or Markdown reports that could harm the people who open them.

Vulnerabilities in the scanned code that a SARIF file describes are out of scope: they belong to
the project that was scanned.
