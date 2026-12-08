# Contributing

Thank you for helping improve the SARIF Viewer. Bug reports, ideas, documentation fixes and code
are all welcome.

## Before you start

- **Bugs and ideas**: open an issue using one of the templates. Include a small SARIF file that
  shows the problem when you can, with anything sensitive removed.
- **Security problems**: do not open a public issue; see [SECURITY.md](SECURITY.md).
- **Larger changes**: open an issue first, so we can agree on the approach before you put time
  into it.

## Setting up

You need Node.js 22.12 or later.

```sh
npm ci
npm run dev                         # http://localhost:8081
npx playwright install chromium     # once, for the browser tests
```

## Making a change

1. Fork the repository and create a branch from `main`. A public fork is a modified version:
   follow [TRADEMARKS.md](TRADEMARKS.md) and remove the Glog.AI branding before you host or
   distribute it.
2. Keep the change focused: one fix or feature per pull request.
3. Add or update tests: unit tests next to the code (`*.test.ts`, Vitest) and browser tests in
   `e2e/` (Playwright) for behaviour you can see.
4. Run the checks the CI runs:

   ```sh
   npm run lint
   npx tsc --noEmit -p tsconfig.app.json
   npm test
   npm run test:e2e
   npm run build
   ```

5. If you add, remove or upgrade a dependency that ends up in the app, run `npm run notices` and
   commit the updated `THIRD-PARTY-NOTICES.txt`. New dependencies need a license compatible with
   the Apache License 2.0 (MIT, BSD, ISC, Apache-2.0 and similar).
6. Update the [user guide](docs/user-guide.md) and the README when you change what users see.

### Code style

- TypeScript without `any`; ESLint must pass with no problems.
- Comments explain why, not what.
- Keep the app accessible: every control usable by keyboard, with a label, and text that meets
  WCAG AA contrast.
- SARIF files are untrusted input. The parser must not assume any field exists or has the
  expected type.

## Sign your commits (DCO)

Contributions are accepted under the [Apache License 2.0](LICENSE). We use the
[Developer Certificate of Origin](https://developercertificate.org/) instead of a contributor
license agreement: by signing off a commit you certify that you wrote it, or otherwise have the
right to submit it under the project's license. Add the sign-off with `git commit -s`, which
appends:

```
Signed-off-by: Your Name <your.email@example.com>
```

Pull requests with unsigned commits cannot be merged.

## Pull requests

Describe what changes for the user and how you tested it, and link the issue it addresses.
Screenshots help for visible changes. A maintainer will review it; please be patient, and expect
questions or suggestions before it is merged.
