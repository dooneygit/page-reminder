import { useCallback, useEffect, useState } from "react";
import {
  BellIcon,
  CheckIcon,
  GlobeIcon,
  MoonIcon,
  PlusIcon,
  SnoozeIcon,
  SunIcon,
} from "./icons.jsx";
import {
  DEFAULT_INTERVAL,
  DEFAULT_LEAD,
  UNITS,
  formatMinutes,
  intervalOf,
  toMinutes,
} from "../reminders.js";

const send = (type, data = {}) => chrome.runtime.sendMessage({ type, ...data });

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

const deadlineFormat = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function deadlineText(reminder) {
  if (!reminder.deadline) return null;
  const when = deadlineFormat.format(reminder.deadline);
  return reminder.deadline < Date.now()
    ? `Deadline passed ${when}`
    : `Deadline ${when}`;
}

function scheduleText(reminder) {
  return `Every ${formatMinutes(intervalOf(reminder))}`;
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

// Favicons go missing on new tabs and on pages that never served one.
function Favicon({ src }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) return <GlobeIcon className="favicon" />;
  return (
    <img
      className="favicon"
      src={src}
      alt=""
      onError={() => setBroken(true)}
    />
  );
}

function Actions({ id, onAct }) {
  return (
    <span className="actions">
      <button
        className="icon-btn done"
        title="Done"
        aria-label="Done"
        onClick={() => onAct("done", id)}
      >
        <CheckIcon />
      </button>
      <button
        className="icon-btn"
        title="Snooze 1 hour"
        aria-label="Snooze 1 hour"
        onClick={() => onAct("snooze", id)}
      >
        <SnoozeIcon />
      </button>
    </span>
  );
}

// Light stays the default; popup.html has already applied any saved choice.
function ThemeToggle() {
  const [theme, setTheme] = useState(
    () => document.documentElement.dataset.theme || "light",
  );
  const flip = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("theme", next);
    setTheme(next);
  };
  const label = theme === "dark" ? "Switch to light theme" : "Switch to dark theme";
  return (
    <button className="icon-btn theme" title={label} aria-label={label} onClick={flip}>
      {theme === "dark" ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}

function Meta({ reminder }) {
  const deadline = deadlineText(reminder);
  return (
    <span className="meta">
      <span>{scheduleText(reminder)}</span>
      {deadline && <span>{deadline}</span>}
      <span
        className={reminder.nextAt < Date.now() ? "badge overdue" : "badge"}
      >
        {dueText(reminder)}
      </span>
    </span>
  );
}

function Duration({ id, value, onChange }) {
  return (
    <span className="duration">
      <input
        id={id}
        type="number"
        min="1"
        value={value.value}
        onChange={(event) =>
          onChange({ ...value, value: event.target.value })
        }
      />
      <select
        value={value.unit}
        onChange={(event) => onChange({ ...value, unit: event.target.value })}
      >
        {Object.entries(UNITS).map(([unit, { label }]) => (
          <option key={unit} value={unit}>
            {label}
          </option>
        ))}
      </select>
    </span>
  );
}

function ReminderItem({ reminder, onAct }) {
  const open = () => {
    chrome.tabs.create({ url: reminder.url });
    window.close();
  };
  return (
    <li className="card item">
      <button className="link" title={reminder.url} onClick={open}>
        <Favicon src={reminder.favicon} />
        <div className="lines">
          <span className="title">{reminder.title}</span>
          {reminder.note && <span className="note">{reminder.note}</span>}
          <Meta reminder={reminder} />
        </div>
      </button>
      <Actions id={reminder.id} onAct={onAct} />
    </li>
  );
}

function AddForm({ onAdd }) {
  const [note, setNote] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [every, setEvery] = useState(DEFAULT_INTERVAL);
  const [deadline, setDeadline] = useState("");
  const [lead, setLead] = useState(DEFAULT_LEAD);

  const submit = async (event) => {
    event.preventDefault();
    const deadlineAt = deadline ? new Date(deadline).getTime() : null;
    await onAdd({
      note: note.trim(),
      intervalMinutes: toMinutes(every),
      deadline: deadlineAt,
      leadMinutes: deadlineAt ? toMinutes(lead) : null,
    });
    setNote("");
    setDeadline("");
  };

  return (
    <form onSubmit={submit}>
      <div className="field">
        <label htmlFor="note">Note</label>
        <button
          type="button"
          className="ghost"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Collapse" : "Expand"}
        </button>
      </div>
      <textarea
        id="note"
        placeholder="Note (optional)"
        rows={expanded ? 8 : 2}
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />

      <div className="field">
        <label htmlFor="interval">Remind me every</label>
        <Duration id="interval" value={every} onChange={setEvery} />
      </div>

      <div className="field">
        <label htmlFor="deadline">Deadline</label>
        <input
          id="deadline"
          type="datetime-local"
          value={deadline}
          onChange={(event) => setDeadline(event.target.value)}
        />
      </div>

      {deadline && (
        <div className="field">
          <label htmlFor="lead">Start reminding</label>
          <span className="row">
            <Duration id="lead" value={lead} onChange={setLead} />
            <span className="muted">before</span>
          </span>
        </div>
      )}

      <button type="submit" className="primary wide">
        <PlusIcon />
        Add reminder
      </button>
    </form>
  );
}

export default function App() {
  const [page, setPage] = useState(null);
  const [existing, setExisting] = useState(null);
  const [reminders, setReminders] = useState([]);

  const refresh = useCallback(async () => {
    const current = await currentPage();
    setPage(current);
    setExisting(current ? await send("byUrl", { url: current.url }) : null);
    const list = await send("list");
    setReminders(list.sort((a, b) => a.nextAt - b.nextAt));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const act = async (action, id) => {
    await send(action, { id });
    refresh();
  };

  const add = async (fields) => {
    await send("add", { reminder: { ...page, ...fields } });
    refresh();
  };

  return (
    <>
      <header className="app-header">
        <span className="brand-mark">
          <BellIcon />
        </span>
        <h1>Page Reminder</h1>
        <ThemeToggle />
      </header>

      {page && (
        <section>
          <div className="card">
            <div className="page">
              <Favicon src={page.favicon} />
              <span className="title">{page.title}</span>
            </div>

            {existing ? (
              <div className="status">
                <Meta reminder={existing} />
                <Actions id={existing.id} onAct={act} />
              </div>
            ) : (
              <AddForm onAdd={add} />
            )}
          </div>
        </section>
      )}

      <section className="list-section">
        <h2>
          Active
          {reminders.length > 0 && (
            <span className="count">{reminders.length}</span>
          )}
        </h2>
        {reminders.length === 0 ? (
          <div className="empty">
            <BellIcon />
            No active reminders yet.
          </div>
        ) : (
          <ul>
            {reminders.map((reminder) => (
              <ReminderItem key={reminder.id} reminder={reminder} onAct={act} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
