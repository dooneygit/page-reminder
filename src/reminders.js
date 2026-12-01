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

// Durations are entered as a number plus a unit, and stored as minutes.
export const UNITS = {
  minutes: { label: "minutes", one: "minute", minutes: 1 },
  hours: { label: "hours", one: "hour", minutes: 60 },
  days: { label: "days", one: "day", minutes: 1440 },
  weeks: { label: "weeks", one: "week", minutes: 10080 },
};

export const DEFAULT_INTERVAL = { value: "1", unit: "days" };
export const DEFAULT_LEAD = { value: "3", unit: "days" };
export const SNOOZE_MINUTES = 60;

// Chrome ignores alarm periods under a minute in a packed extension.
export const toMinutes = ({ value, unit }) =>
  Math.max(1, Math.round((Number(value) || 1) * UNITS[unit].minutes));

export function formatMinutes(minutes) {
  for (const unit of ["weeks", "days", "hours"]) {
    const size = UNITS[unit].minutes;
    if (minutes >= size && minutes % size === 0) {
      const count = minutes / size;
      return `${count} ${count === 1 ? UNITS[unit].one : UNITS[unit].label}`;
    }
  }
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}

const KEY_PREFIX = "reminder:";
const ALARM_PREFIX = "reminder:";

// Reminders written before the interval became free-form carry one of the old
// frequency names instead of a minute count.
const LEGACY_MINUTES = { "3h": 180, daily: 1440, weekly: 10080 };

export const intervalOf = (reminder) =>
  reminder.intervalMinutes ?? LEGACY_MINUTES[reminder.frequency] ?? 1440;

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
    periodInMinutes: intervalOf(reminder),
  });
}

export async function getReminderByUrl(url) {
  const list = await listReminders();
  return list.find((r) => r.url === url) ?? null;
}

// With a deadline, the first notification waits until the lead window opens;
// inside the window (or with no deadline) it comes one interval from now.
// Notifications keep repeating past the deadline until the reminder is done.
function firstNotification({ intervalMinutes, deadline, leadMinutes }) {
  const nextInterval = Date.now() + intervalMinutes * 60000;
  if (!deadline) return nextInterval;
  const windowOpens = deadline - leadMinutes * 60000;
  // Never before the window opens, and never later than the deadline itself.
  return Math.max(windowOpens, Math.min(nextInterval, deadline));
}

export async function addReminder({
  url,
  title,
  favicon,
  note,
  intervalMinutes,
  deadline,
  leadMinutes,
}) {
  const reminder = {
    id: crypto.randomUUID(),
    url,
    title,
    favicon,
    note,
    intervalMinutes,
    deadline,
    leadMinutes,
    createdAt: Date.now(),
    nextAt: firstNotification({ intervalMinutes, deadline, leadMinutes }),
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
  return update(id, { nextAt: Date.now() + intervalOf(reminder) * 60000 });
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
      reminder.nextAt = Date.now() + intervalOf(reminder) * 60000;
      await save(reminder);
    }
    schedule(reminder);
  }
}
