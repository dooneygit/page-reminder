import { DEFAULT_FREQUENCY, FREQUENCIES } from "../reminders.js";

const send = (type, data = {}) => chrome.runtime.sendMessage({ type, ...data });

const el = (id) => document.getElementById(id);
const currentSection = el("current");
const addForm = el("add-form");
const statusRow = el("current-status");
const frequency = el("frequency");
const note = el("note");
const list = el("list");
const empty = el("empty");

const MINUTE = 60000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function relative(ms) {
  if (ms >= DAY) return `${Math.round(ms / DAY)}d`;
  if (ms >= HOUR) return `${Math.round(ms / HOUR)}h`;
  return `${Math.max(1, Math.round(ms / MINUTE))}m`;
}

function dueText(reminder) {
  const delta = reminder.nextAt - Date.now();
  return delta < 0
    ? `Overdue by ${relative(-delta)}`
    : `Due in ${relative(delta)}`;
}

function describe(reminder) {
  return `${FREQUENCIES[reminder.frequency].label} · ${dueText(reminder)}`;
}

function actionButtons(id) {
  const actions = document.createElement("span");
  actions.className = "actions";
  for (const [action, label] of [
    ["done", "Done"],
    ["snooze", "Snooze"],
  ]) {
    const button = document.createElement("button");
    button.textContent = label;
    button.addEventListener("click", async () => {
      await send(action, { id });
      render();
    });
    actions.append(button);
  }
  return actions;
}

function reminderItem(reminder) {
  const item = document.createElement("li");

  const link = document.createElement("button");
  link.className = "link";
  link.title = reminder.url;
  link.addEventListener("click", () => {
    chrome.tabs.create({ url: reminder.url });
    window.close();
  });

  const favicon = document.createElement("img");
  favicon.className = "favicon";
  favicon.src = reminder.favicon ?? "";
  favicon.alt = "";

  const lines = document.createElement("div");
  lines.className = "lines";
  const title = document.createElement("span");
  title.className = "title";
  title.textContent = reminder.title;
  lines.append(title);
  if (reminder.note) {
    const noteLine = document.createElement("span");
    noteLine.className = "note";
    noteLine.textContent = reminder.note;
    lines.append(noteLine);
  }
  const due = document.createElement("span");
  due.className = reminder.nextAt < Date.now() ? "due overdue" : "due";
  due.textContent = dueText(reminder);
  lines.append(due);

  link.append(favicon, lines);
  item.append(link, actionButtons(reminder.id));
  return item;
}

async function currentPage() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url?.startsWith("http")) return null;
  return {
    url: tab.url,
    title: tab.title || tab.url,
    favicon: tab.favIconUrl,
  };
}

async function renderCurrent(page) {
  if (!page) {
    currentSection.hidden = true;
    return;
  }
  currentSection.hidden = false;
  el("current-favicon").src = page.favicon ?? "";
  el("current-title").textContent = page.title;

  const existing = await send("byUrl", { url: page.url });
  addForm.hidden = Boolean(existing);
  statusRow.hidden = !existing;
  if (existing) {
    el("current-due").textContent = describe(existing);
    statusRow.querySelector(".actions").replaceWith(actionButtons(existing.id));
  }
}

async function render() {
  const page = await currentPage();
  await renderCurrent(page);

  const reminders = await send("list");
  reminders.sort((a, b) => a.nextAt - b.nextAt);
  list.replaceChildren(...reminders.map(reminderItem));
  empty.hidden = reminders.length > 0;
}

for (const [value, { label }] of Object.entries(FREQUENCIES)) {
  const option = document.createElement("option");
  option.value = value;
  option.textContent = label;
  frequency.append(option);
}
frequency.value = DEFAULT_FREQUENCY;

addForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const page = await currentPage();
  if (!page) return;
  await send("add", {
    reminder: { ...page, note: note.value.trim(), frequency: frequency.value },
  });
  note.value = "";
  render();
});

render();
