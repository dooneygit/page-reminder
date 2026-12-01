import { useCallback, useEffect, useState } from "react";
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

function Actions({ id, onAct }) {
  return (
    <span className="actions">
      <button onClick={() => onAct("done", id)}>Done</button>
      <button onClick={() => onAct("snooze", id)}>Snooze</button>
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
  const deadline = deadlineText(reminder);
  return (
    <li>
      <button className="link" title={reminder.url} onClick={open}>
        <img className="favicon" src={reminder.favicon ?? ""} alt="" />
        <div className="lines">
          <span className="title">{reminder.title}</span>
          {reminder.note && <span className="note">{reminder.note}</span>}
          <span className="due">
            {scheduleText(reminder)} · {deadline ? `${deadline} · ` : ""}
            <span className={reminder.nextAt < Date.now() ? "overdue" : ""}>
              {dueText(reminder)}
            </span>
          </span>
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
      {page && (
        <section id="current">
          <div className="page">
            <img className="favicon" src={page.favicon ?? ""} alt="" />
            <span className="title">{page.title}</span>
          </div>

          {existing ? (
            <div className="row">
              <span className="due">
                {[scheduleText(existing), deadlineText(existing), dueText(existing)]
                  .filter(Boolean)
                  .join(" · ")}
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
