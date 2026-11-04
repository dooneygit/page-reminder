// Reminder store: reminders live in chrome.storage.local, each backed by a
// repeating chrome.alarms alarm. Both survive browser restarts.

export const FREQUENCIES = {
  "3h": { label: "Every 3 hours", minutes: 180 },
  daily: { label: "Daily", minutes: 1440 },
  weekly: { label: "Weekly", minutes: 10080 },
};

export const DEFAULT_FREQUENCY = "daily";
export const SNOOZE_MINUTES = 60;

const KEY = "reminders";
const ALARM_PREFIX = "reminder:";

const minutesOf = (frequency) => FREQUENCIES[frequency].minutes;

export const alarmName = (id) => ALARM_PREFIX + id;
export const reminderIdOf = (alarm) =>
  alarm.startsWith(ALARM_PREFIX) ? alarm.slice(ALARM_PREFIX.length) : null;

export async function listReminders() {
  const stored = await chrome.storage.local.get(KEY);
  return stored[KEY] ?? [];
}

async function save(list) {
  await chrome.storage.local.set({ [KEY]: list });
}

async function update(id, changes) {
  const list = await listReminders();
  const reminder = list.find((r) => r.id === id);
  if (!reminder) return null;
  Object.assign(reminder, changes);
  await save(list);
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
  const list = await listReminders();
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
  list.push(reminder);
  await save(list);
  schedule(reminder);
  return reminder;
}

export async function completeReminder(id) {
  const list = await listReminders();
  await save(list.filter((r) => r.id !== id));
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
  const list = await listReminders();
  const reminder = list.find((r) => r.id === id);
  if (!reminder) return null;
  reminder.nextAt = Date.now() + minutesOf(reminder.frequency) * 60000;
  await save(list);
  return reminder;
}

// Alarms are dropped when the extension updates or reloads, so rebuild any
// that went missing while the reminders themselves stayed in storage.
export async function ensureAlarms() {
  const list = await listReminders();
  for (const reminder of list) {
    if (await chrome.alarms.get(alarmName(reminder.id))) continue;
    if (reminder.nextAt <= Date.now()) {
      reminder.nextAt = Date.now() + minutesOf(reminder.frequency) * 60000;
    }
    schedule(reminder);
  }
  await save(list);
}
