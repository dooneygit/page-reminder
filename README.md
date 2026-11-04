# Page Reminder

A Chrome (Manifest V3) extension for setting recurring reminders on the page
you're on. Plain HTML/CSS/JS — no build step.

## Install

`chrome://extensions` → Developer mode → Load unpacked → pick this folder.

## Layout

| Path | Role |
| --- | --- |
| `manifest.json` | extension manifest |
| `background.js` | service worker: alarms in, notifications out |
| `reminders.js` | reminder store (storage + alarms), shared with the popup |
| `popup.html` / `popup.css` / `popup.js` | the toolbar popup |
| `scripts/make-icons.mjs` | regenerates `icons/` |

## How it works

Each reminder is a record in `chrome.storage.local` plus a repeating
`chrome.alarms` alarm at its frequency (every 3 hours, daily, or weekly), so
both the reminders and their schedules survive a browser restart. The popup
owns no state: it messages the service worker, which owns the store.

Done deletes the reminder and clears its alarm. Snooze pushes the next
notification out an hour, leaving the repeat untouched.

Alarms that come due together fire in one wake-up, so the worker batches them
for half a second: one due reminder gets its own notification with Done and
Snooze buttons, several get a single "N pages need attention" notification that
opens the popup's list.
