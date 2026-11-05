// Reminder store: each reminder is its own chrome.storage.sync item, keyed
// `reminder:<id>`, and is backed by a repeating chrome.alarms alarm. Both
// survive browser restarts; sync storage also carries the reminders to the
// user's other signed-in Chrome profiles, where that profile's own
// ensureAlarms() gives them alarms.
//
// One item per reminder keeps each inside sync's 8KB-per-item limit (a
// reminder is a few hundred bytes) and means two devices editing different
// reminders no longer overwrite each other's list. The remaining caps are 512
// items, 100KB in total, and 120 writes/minute.

export const FREQUENCIES = {
  "3h": { label: "Every 3 hours", minutes: 180 },
  daily: { label: "Daily", minutes: 1440 },
  weekly: { label: "Weekly", minutes: 10080 },
};

export const DEFAULT_FREQUENCY = "daily";
export const SNOOZE_MINUTES = 60;

const KEY_PREFIX = "reminder:";
const ALARM_PREFIX = "reminder:";

const minutesOf = (frequency) => FREQUENCIES[frequency].minutes;

const storageKey = (id) => KEY_PREFIX + id;
const storageIdOf = (key) =>
  key.startsWith(KEY_PREFIX) ? key.slice(KEY_PREFIX.length) : null;

export const alarmName = (id) => ALARM_PREFIX + id;
export const reminderIdOf = (alarm) =>
  alarm.startsWith(ALARM_PREFIX) ? alarm.slice(ALARM_PREFIX.length) : null;

export async function listReminders() {
  const stored = await chrome.storage.sync.get(null);
  return Object.entries(stored)
    .filter(([key]) => key.startsWith(KEY_PREFIX))
    .map(([, reminder]) => reminder)
    .sort((a, b) => a.createdAt - b.createdAt);
}

async function getReminder(id) {
  const key = storageKey(id);
  return (await chrome.storage.sync.get(key))[key] ?? null;
}

async function save(reminder) {
  await chrome.storage.sync.set({ [storageKey(reminder.id)]: reminder });
}

async function update(id, changes) {
  const reminder = await getReminder(id);
  if (!reminder) return null;
  Object.assign(reminder, changes);
  await save(reminder);
  return reminder;
}

function schedule(reminder) {
  chrome.alarms.create(alarmName(reminder.id), {
    when: reminder.nextAt,
    periodInMinutes: minutesOf(reminder.frequency),
  });
}

export async function getReminderByUrl(url) {
  const list = await listReminders();
  return list.find((r) => r.url === url) ?? null;
}

export async function addReminder({ url, title, favicon, note, frequency }) {
  const reminder = {
    id: crypto.randomUUID(),
    url,
    title,
    favicon,
    note,
    frequency,
    createdAt: Date.now(),
    nextAt: Date.now() + minutesOf(frequency) * 60000,
  };
  await save(reminder);
  schedule(reminder);
  return reminder;
}

export async function completeReminder(id) {
  await chrome.storage.sync.remove(storageKey(id));
  await chrome.alarms.clear(alarmName(id));
}

export async function snoozeReminder(id) {
  const reminder = await update(id, {
    nextAt: Date.now() + SNOOZE_MINUTES * 60000,
  });
  if (reminder) schedule(reminder);
  return reminder;
}

// Called once a reminder has fired: the alarm repeats on its own, so this only
// records when the next notification is due.
export async function advanceReminder(id) {
  const reminder = await getReminder(id);
  if (!reminder) return null;
  return update(id, {
    nextAt: Date.now() + minutesOf(reminder.frequency) * 60000,
  });
}

// A reminder written on another device arrives here as a storage change with
// no alarm of its own, and one deleted there leaves ours behind, so mirror
// every change into this device's alarms.
export async function applyStorageChange(key, reminder) {
  const id = storageIdOf(key);
  if (!id) return;
  if (reminder) schedule(reminder);
  else await chrome.alarms.clear(alarmName(id));
}

// Alarms are dropped when the extension updates or reloads, so rebuild any
// that went missing while the reminders themselves stayed in storage.
export async function ensureAlarms() {
  for (const reminder of await listReminders()) {
    if (await chrome.alarms.get(alarmName(reminder.id))) continue;
    if (reminder.nextAt <= Date.now()) {
      reminder.nextAt = Date.now() + minutesOf(reminder.frequency) * 60000;
      await save(reminder);
    }
    schedule(reminder);
  }
}
