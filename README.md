# Page Reminder

A Chrome (MV3) extension whose UI is built with Next.js.

## Layout

| Path | Role |
| --- | --- |
| `app/popup/page.tsx` | the popup, exported to `out/popup.html` |
| `app/page.tsx` | spare full page, exported to `out/index.html` |
| `public/manifest.json` | extension manifest |
| `public/background.js` | service worker |
| `public/content.js` | content script |
| `scripts/postbuild.mjs` | makes the static export MV3-loadable |

Anything in `public/` is copied to the extension root verbatim, so the plain
extension scripts live there rather than going through the Next build.

## Build

```
npm run build   # next build (static export) + postbuild
npm run lint    # tsc --noEmit
```

Then load `out/` via `chrome://extensions` → Developer mode → Load unpacked.

`npm run dev` serves the pages at <http://localhost:3000/popup> for fast UI
iteration, but `chrome.*` APIs are undefined there — only the built extension
has them.

## Why the postbuild step

Two things in a Next static export are incompatible with MV3:

1. Chrome reserves root paths starting with `_`, so `out/_next/` is renamed to
   `out/next/` and references are rewritten.
2. The extension CSP forbids inline `<script>`, and the export inlines the RSC
   payload, so each inline script is written to `out/next/inline/` and replaced
   with a `src=` tag in document order.
