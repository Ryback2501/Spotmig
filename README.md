# Spotmig

Spotmig copies a Spotify library from one account (SOURCE) to another (DESTINATION), entirely in
the browser. It is a static, installable web app with no backend, hosted on GitHub Pages. It never
modifies the SOURCE account. It is not affiliated with Spotify.

**Status:** early development. Spotify app setup, installation, privacy and a first-run checklist
will be documented here as those parts are built.

## Development

Requires Node 22.18 or later, the first 22.x version that runs TypeScript files directly.

| Task             | Command                                                       |
| ---------------- | ------------------------------------------------------------- |
| Install          | `npm ci`                                                      |
| Dev server       | `npm run dev`, then open `http://127.0.0.1:5173/`             |
| Lint and types   | `npm run lint`                                                |
| Unit tests       | `npm run test:unit`                                           |
| End-to-end tests | `npm run test:e2e` (Playwright, against the production build) |
| Production build | `npm run build`, output in `dist/`                            |

The dev server runs on `127.0.0.1` rather than `localhost`, because Spotify only accepts loopback IP
addresses as plain-HTTP redirect URIs.

The code has no comments: names, types and small functions explain it, and any other reasoning goes in
this file. `npm run lint` fails on a comment in any `.ts`, `.js`, `.mjs`, `.cjs`, `.json`, `.css` or
`.html` file and prints where it is. Other file types are not checked, and `.github/workflows/` is
exempt.

## License

[MIT](LICENSE)
