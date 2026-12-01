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
| `public/theme.js` | applies the saved light/dark choice before the popup paints |
| `src/background.js` | service worker: alarms in, notifications out |
| `src/reminders.js` | reminder store (sync storage + alarms), shared with the popup |
| `popup.html` + `src/popup/` | the toolbar popup (`App.jsx`, `main.jsx`, `icons.jsx`, `popup.css`) |
| `scripts/make-icons.mjs` | regenerates `public/icons/` |

Entry filenames stay unhashed (`popup.html`, `background.js`) because
`manifest.json` points at them.

## How it works

Each reminder is one `chrome.storage.sync` item, keyed `reminder:<id>`, plus a
repeating `chrome.alarms` alarm at its interval, so both the reminders and
their schedules survive a browser restart. The popup keeps no reminder state of
its own: it messages the service worker, which owns the store. Its one local
setting is the light/dark theme, in `localStorage`.

The interval is free-form — a number plus minutes, hours, days or weeks,
stored as `intervalMinutes` (Chrome ignores periods under a minute, so that is
the floor). A reminder may also carry a `deadline` and a `leadMinutes` window:
the first notification then waits until `deadline - leadMinutes`, and never
lands later than the deadline itself. Notifications keep repeating past a
missed deadline until the reminder is marked done. Reminders written before
the interval became free-form still carry one of the old frequency names
(`3h`, `daily`, `weekly`), which `intervalOf()` maps to minutes.

Sync storage carries the reminders to the user's other signed-in Chrome
profiles. Alarms don't sync, so the worker watches sync storage and gives each
arriving reminder a local alarm (and clears the alarm when one is deleted
elsewhere). One item per reminder keeps each inside sync's 8KB-per-item limit
and stops two devices editing different reminders from overwriting each
other; the remaining caps are 512 items, 100KB in total, and 120
writes/minute.

Done deletes the reminder and clears its alarm. Snooze pushes the next
notification out an hour, leaving the repeat untouched.

Alarms that come due together fire in one wake-up, so the worker batches them
for half a second: one due reminder gets its own notification with Done and
Snooze buttons, several get a single "N pages need attention" notification that
opens the popup's list.
