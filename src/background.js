import {
  addReminder,
  advanceReminder,
  applyStorageChange,
  completeReminder,
  ensureAlarms,
  getReminderByUrl,
  listReminders,
  reminderIdOf,
  snoozeReminder,
} from "./reminders.js";

const ICON = "icons/icon128.png";
const SINGLE_PREFIX = "notify:";
const GROUP_ID = "due-group";
// Alarms that come due together fire in the same wake-up, a few ms apart, so
// collect them briefly before deciding between one notification and a group.
const BATCH_MS = 500;

const DONE = 0;
const SNOOZE = 1;

let pending = [];
let batchTimer = null;

chrome.runtime.onInstalled.addListener(ensureAlarms);
chrome.runtime.onStartup.addListener(ensureAlarms);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "sync") return;
  for (const [key, { newValue }] of Object.entries(changes)) {
    applyStorageChange(key, newValue);
  }
});

chrome.alarms.onAlarm.addListener((alarm) => {
  const id = reminderIdOf(alarm.name);
  if (!id) return;
  pending.push(id);
  clearTimeout(batchTimer);
  batchTimer = setTimeout(notifyDue, BATCH_MS);
});

async function notifyDue() {
  const due = pending;
  pending = [];
  const list = await listReminders();
  const reminders = due
    .map((id) => list.find((r) => r.id === id))
    .filter(Boolean);
  if (reminders.length === 0) return;

  for (const reminder of reminders) await advanceReminder(reminder.id);

  if (reminders.length === 1) {
    const [reminder] = reminders;
    chrome.notifications.create(SINGLE_PREFIX + reminder.id, {
      type: "basic",
      iconUrl: ICON,
      title: reminder.title,
      message: reminder.note || reminder.url,
      buttons: [{ title: "Done" }, { title: "Snooze 1h" }],
    });
    return;
  }

  chrome.notifications.create(GROUP_ID, {
    type: "basic",
    iconUrl: ICON,
    title: `${reminders.length} pages need attention`,
    message: reminders.map((r) => r.title).join(", "),
  });
}

const notifiedId = (notificationId) =>
  notificationId.startsWith(SINGLE_PREFIX)
    ? notificationId.slice(SINGLE_PREFIX.length)
    : null;

function openUrl(url) {
  chrome.tabs.create({ url });
}

async function openReminderList() {
  try {
    await chrome.action.openPopup();
  } catch {
    openUrl(chrome.runtime.getURL("popup.html"));
  }
}

chrome.notifications.onClicked.addListener(async (notificationId) => {
  chrome.notifications.clear(notificationId);
  if (notificationId === GROUP_ID) {
    await openReminderList();
    return;
  }
  const id = notifiedId(notificationId);
  const reminder = (await listReminders()).find((r) => r.id === id);
  if (reminder) openUrl(reminder.url);
});

chrome.notifications.onButtonClicked.addListener((notificationId, button) => {
  const id = notifiedId(notificationId);
  if (!id) return;
  chrome.notifications.clear(notificationId);
  if (button === DONE) completeReminder(id);
  else if (button === SNOOZE) snoozeReminder(id);
});

const handlers = {
  list: () => listReminders(),
  byUrl: ({ url }) => getReminderByUrl(url),
  add: ({ reminder }) => addReminder(reminder),
  done: ({ id }) => completeReminder(id),
  snooze: ({ id }) => snoozeReminder(id),
};

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const handler = handlers[message.type];
  if (!handler) return false;
  handler(message).then(sendResponse);
  return true;
});
