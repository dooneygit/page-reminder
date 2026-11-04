# Page Reminder

A Chrome (Manifest V3) extension for setting recurring reminders on the page
you're on. React popup, built with Vite.

## Install

`npm install` → `npm run build`, then `chrome://extensions` → Developer mode →
Load unpacked → pick `dist/`.

`npm run dev` rebuilds `dist/` on change; reload the extension to pick it up.

## Layout

| Path | Role |
| --- | --- |
| `public/manifest.json` | extension manifest |
| `public/icons/` | icons, copied into `dist/` as-is |
| `src/background.js` | service worker: alarms in, notifications out |
| `src/reminders.js` | reminder store (storage + alarms), shared with the popup |
| `popup.html` + `src/popup/` | the toolbar popup (`App.jsx`, `main.jsx`, `popup.css`) |
| `scripts/make-icons.mjs` | regenerates `public/icons/` |

Entry filenames stay unhashed (`popup.html`, `background.js`) because
`manifest.json` points at them.

## How it works

Each reminder is a record in `chrome.storage.local` plus a repeating
`chrome.alarms` alarm at its frequency (every 3 hours, daily, or weekly), so
both the reminders and their schedules survive a browser restart. The popup
owns no state of its own: it messages the service worker, which owns the store.

Done deletes the reminder and clears its alarm. Snooze pushes the next
notification out an hour, leaving the repeat untouched.

Alarms that come due together fire in one wake-up, so the worker batches them
for half a second: one due reminder gets its own notification with Done and
Snooze buttons, several get a single "N pages need attention" notification that
opens the popup's list.
