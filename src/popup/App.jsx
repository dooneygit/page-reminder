import { useCallback, useEffect, useState } from "react";
import { DEFAULT_FREQUENCY, FREQUENCIES } from "../reminders.js";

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

async function currentPage() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url?.startsWith("http")) return null;
  return {
    url: tab.url,
    title: tab.title || tab.url,
    favicon: tab.favIconUrl,
  };
}

function Actions({ id, onAct }) {
  return (
    <span className="actions">
      <button onClick={() => onAct("done", id)}>Done</button>
      <button onClick={() => onAct("snooze", id)}>Snooze</button>
    </span>
  );
}

function ReminderItem({ reminder, onAct }) {
  const open = () => {
    chrome.tabs.create({ url: reminder.url });
    window.close();
  };
  return (
    <li>
      <button className="link" title={reminder.url} onClick={open}>
        <img className="favicon" src={reminder.favicon ?? ""} alt="" />
        <div className="lines">
          <span className="title">{reminder.title}</span>
          {reminder.note && <span className="note">{reminder.note}</span>}
          <span className={reminder.nextAt < Date.now() ? "due overdue" : "due"}>
            {dueText(reminder)}
          </span>
        </div>
      </button>
      <Actions id={reminder.id} onAct={onAct} />
    </li>
  );
}

function AddForm({ onAdd }) {
  const [note, setNote] = useState("");
  const [frequency, setFrequency] = useState(DEFAULT_FREQUENCY);

  const submit = async (event) => {
    event.preventDefault();
    await onAdd({ note: note.trim(), frequency });
    setNote("");
  };

  return (
    <form onSubmit={submit}>
      <input
        id="note"
        type="text"
        placeholder="Note (optional)"
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      <div className="row">
        <select
          id="frequency"
          value={frequency}
          onChange={(event) => setFrequency(event.target.value)}
        >
          {Object.entries(FREQUENCIES).map(([value, { label }]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <button type="submit" className="primary">
          Add reminder
        </button>
      </div>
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
      {page && (
        <section id="current">
          <div className="page">
            <img className="favicon" src={page.favicon ?? ""} alt="" />
            <span className="title">{page.title}</span>
          </div>

          {existing ? (
            <div className="row">
              <span className="due">
                {FREQUENCIES[existing.frequency].label} · {dueText(existing)}
              </span>
              <Actions id={existing.id} onAct={act} />
            </div>
          ) : (
            <AddForm onAdd={add} />
          )}
        </section>
      )}

      <section id="list-section">
        <h2>Active reminders</h2>
        <ul>
          {reminders.map((reminder) => (
            <ReminderItem key={reminder.id} reminder={reminder} onAct={act} />
          ))}
        </ul>
        {reminders.length === 0 && <p className="empty">No active reminders.</p>}
      </section>
    </>
  );
}
