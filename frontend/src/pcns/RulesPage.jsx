import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { pcns } from "@/services/NotificationService";
import { notifyError } from "@/lib/toast";
import useFrontendNotifications from "@/hooks/useFrontendNotifications";

const field =
  "mt-1 block w-full rounded-lg border border-slate-200 bg-transparent px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800";
const button =
  "rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:opacity-50 dark:border-slate-600";

function blankRule(def) {
  const conditions = {};
  Object.keys(def?.condition_fields || {}).forEach((key) => {
    conditions[key] = 0;
  });
  return {
    event_key: def?.event_key || "",
    enabled: false,
    priority: def?.default_priority || "high",
    company_id: null,
    sector_id: null,
    reminder_minutes: 0,
    escalate_minutes: 0,
    cooldown: 0,
    conditions,
    recipients: [{ kind: def?.recipient_kinds?.[0] || "approver", ref: null }],
    messages: {
      bn: { title: "", body: "" },
      en: { title: "", body: "" },
    },
  };
}

/**
 * `/notifications/rules` — rule editor driven entirely by the backend
 * `context.events` metadata (placeholders, condition fields, recipient kinds,
 * reminder support). Requires `notification.manage`.
 */
export default function RulesPage() {
  const { t } = useTranslation();
  const { context } = useFrontendNotifications();
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [record, setRecord] = useState("");
  const [preview, setPreview] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const events = context?.events || data?.events || [];
  const defs = useMemo(
    () => Object.fromEntries(events.map((e) => [e.event_key, e])),
    [events],
  );

  const load = () =>
    pcns
      .getRules()
      .then((res) => {
        setData(res);
        setForm((current) => {
          if (current) return current;
          const first = res?.rules?.[0];
          if (first) {
            return {
              ...first,
              conditions: first.conditions || {},
            };
          }
          return blankRule(events[0] || res?.events?.[0]);
        });
        return res;
      })
      .catch((e) => {
        setMessage("Cannot load rules");
        notifyError(e);
      });

  useEffect(() => {
    if (context?.manage) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [context?.manage]);

  if (!context) return <p className="p-4 text-sm">…</p>;
  if (!context.manage) {
    return (
      <p role="alert" className="p-4 text-sm">
        403 · Permission required (notification.manage)
      </p>
    );
  }
  if (!data || !form) return <p className="p-4 text-sm">{message || "…"}</p>;

  const defMeta = defs[form.event_key] || {
    condition_fields: {},
    recipient_kinds: ["role", "user", "requester", "approver"],
    placeholders: [],
    reminder_allowed: false,
  };

  function edit(row) {
    setForm({
      ...row,
      conditions: row?.conditions || {},
      recipients: row?.recipients?.length
        ? row.recipients
        : [{ kind: "approver", ref: null }],
    });
    setPreview(null);
    setDirty(false);
    setMessage("");
  }

  function update(diff) {
    setForm((current) => ({ ...current, ...diff }));
    setPreview(null);
    setDirty(true);
    setMessage("");
  }

  function selectEvent(eventKey) {
    const meta = defs[eventKey];
    setForm((current) => ({
      ...blankRule(meta),
      id: current?.id,
      version: current?.version,
      company_id: current?.company_id ?? null,
      sector_id: current?.sector_id ?? null,
    }));
    setPreview(null);
    setDirty(true);
    setMessage("");
  }

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const {
        id,
        version,
        event_key,
        company_id,
        sector_id,
        priority,
        enabled,
        cooldown,
        reminder_minutes,
        escalate_minutes,
        conditions,
        recipients,
        messages,
      } = form;
      const saved = await pcns.saveRule(
        {
          event_key,
          company_id,
          sector_id,
          priority,
          enabled,
          cooldown,
          reminder_minutes,
          escalate_minutes,
          conditions: conditions || {},
          recipients,
          messages,
          version,
        },
        id,
      );
      edit(saved);
      setMessage("Saved version " + saved.version);
      await load();
    } catch (err) {
      notifyError(err);
      setMessage("Not saved. Check fields and version.");
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    try {
      setPreview(await pcns.previewRule(form.id, record));
    } catch (err) {
      setPreview(null);
      notifyError(err);
    }
  }

  const replaceRecipient = (i, value) =>
    update({
      recipients: form.recipients.map((r, j) => (j === i ? value : r)),
    });

  const conditionFields = Object.entries(defMeta.condition_fields || {});
  const placeholders = defMeta.placeholders || [];

  return (
    <section className="pcns mx-auto max-w-6xl space-y-4 p-4 text-sm text-slate-800 dark:text-white">
      <Link to="/notifications" className="text-blue-600">
        ← {t("mainHeader.Inbox", "Inbox")}
      </Link>
      <h1 className="text-xl font-semibold dark:text-white">
        {t("mainHeader.Notification rules", "Notification rules")}
      </h1>
      <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
        <aside className="space-y-3">
          <button
            type="button"
            onClick={() => edit(blankRule(events[0]))}
            className={button + " w-full bg-blue-600 text-white"}
          >
            + New rule
          </button>
          {data.rules.map((r) => (
            <button
              type="button"
              key={r.id}
              onClick={() => edit(r)}
              className={
                "w-full rounded-xl border p-4 text-left " +
                (r.id === form.id
                  ? "border-blue-500 bg-blue-50 dark:bg-blue-950"
                  : "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800")
              }
            >
              <span className="block font-semibold">
                {r.messages?.en?.title || r.event_key}
              </span>
              <span className="mt-2 block text-xs">
                #{r.id} · v{r.version} · {r.enabled ? "Enabled" : "Disabled"}
              </span>
            </button>
          ))}
          <div className="rounded-xl bg-white p-4 dark:bg-slate-800">
            <strong>Outbox</strong>
            {data.paused && <p className="text-red-600">Paused</p>}
            {data.outbox.map((o) => (
              <p key={o.status}>
                {o.status} · {o.total}
              </p>
            ))}
            <details className="mt-4">
              <summary>Recent changes</summary>
              {data.audit.map((a) => (
                <p className="my-2 text-xs" key={a.id}>
                  #{a.rule_id} · v{a.version} · User {a.changed_by}
                  <br />
                  {a.changed_at}
                </p>
              ))}
            </details>
          </div>
        </aside>

        <form
          onSubmit={save}
          className="space-y-5 rounded-xl bg-white p-5 shadow-sm dark:bg-slate-800"
        >
          <h2 className="text-lg font-semibold dark:text-white">
            {form.event_key || "Select an event"}
          </h2>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="block">
              <span>Event</span>
              <select
                className={field}
                value={form.event_key}
                onChange={(e) => selectEvent(e.target.value)}
              >
                {events.map((e) => (
                  <option key={e.event_key} value={e.event_key}>
                    {e.label} · {e.event_key}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span>Priority</span>
              <select
                className={field}
                value={form.priority || "high"}
                onChange={(e) => update({ priority: e.target.value })}
              >
                {["low", "normal", "high", "critical"].map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span>Company</span>
              <select
                className={field}
                value={form.company_id ?? ""}
                onChange={(e) =>
                  update({
                    company_id: e.target.value ? Number(e.target.value) : null,
                    sector_id: null,
                  })
                }
              >
                <option value="">All (super admin only)</option>
                {(context.companies || [])
                  .filter((c) => /^[0-9]+$/.test(String(c.id)))
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · {c.id}
                    </option>
                  ))}
              </select>
            </label>
            <label className="block">
              <span>Sector</span>
              <select
                className={field}
                value={form.sector_id ?? ""}
                onChange={(e) =>
                  update({
                    sector_id: e.target.value ? Number(e.target.value) : null,
                  })
                }
              >
                <option value="">All sectors</option>
                {(data.sectors || [])
                  .filter((s) => !form.company_id || s.companyId === form.company_id)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} · {s.id}
                    </option>
                  ))}
              </select>
            </label>
          </div>

          {conditionFields.length > 0 && (
            <fieldset className="flex flex-wrap gap-4">
              <legend className="mb-2 font-semibold">Conditions</legend>
              {conditionFields.map(([key, meta]) => (
                <label key={key} className="block">
                  <span>{meta.label || key}</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    className={field}
                    value={form.conditions?.[key] ?? 0}
                    onChange={(e) =>
                      update({
                        conditions: {
                          ...(form.conditions || {}),
                          [key]: e.target.value,
                        },
                      })
                    }
                  />
                </label>
              ))}
            </fieldset>
          )}

          <fieldset>
            <legend className="mb-2 font-semibold">Recipients</legend>
            <div className="space-y-2">
              {form.recipients.map((r, i) => (
                <div key={i} className="flex flex-wrap items-end gap-2">
                  <label className="block">
                    <span>Kind</span>
                    <select
                      className={field}
                      value={r.kind}
                      onChange={(e) =>
                        replaceRecipient(i, { kind: e.target.value, ref: null })
                      }
                    >
                      {(defMeta.recipient_kinds || []).map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                  </label>
                  {r.kind === "role" && (
                    <label className="block">
                      <span>Role</span>
                      <select
                        className={field}
                        value={r.ref ?? ""}
                        onChange={(e) =>
                          replaceRecipient(i, { ...r, ref: Number(e.target.value) })
                        }
                      >
                        <option value="">Select role</option>
                        {(data.roles || []).map((role) => (
                          <option key={role.id} value={role.id}>
                            {role.name} · {role.id}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {r.kind === "user" && (
                    <label className="block">
                      <span>User</span>
                      <select
                        className={field}
                        value={r.ref ?? ""}
                        onChange={(e) =>
                          replaceRecipient(i, { ...r, ref: Number(e.target.value) })
                        }
                      >
                        <option value="">Select user</option>
                        {(data.users || []).map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} · {u.id}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {form.recipients.length > 1 && (
                    <button
                      type="button"
                      className={button}
                      onClick={() =>
                        update({
                          recipients: form.recipients.filter((_, j) => j !== i),
                        })
                      }
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                className={button}
                onClick={() =>
                  update({
                    recipients: [
                      ...form.recipients,
                      { kind: defMeta.recipient_kinds?.[0] || "approver", ref: null },
                    ],
                  })
                }
              >
                + Add recipient
              </button>
            </div>
          </fieldset>

          <div className="grid gap-4 md:grid-cols-3">
            <label className="block">
              <span>Reminder minutes</span>
              <input
                type="number"
                min="0"
                className={field}
                value={form.reminder_minutes ?? 0}
                disabled={!defMeta.reminder_allowed}
                onChange={(e) => update({ reminder_minutes: Number(e.target.value) })}
              />
            </label>
            <label className="block">
              <span>Escalate minutes</span>
              <input
                type="number"
                min="0"
                className={field}
                value={form.escalate_minutes ?? 0}
                disabled={!defMeta.reminder_allowed}
                onChange={(e) => update({ escalate_minutes: Number(e.target.value) })}
              />
            </label>
            <label className="block">
              <span>Cooldown minutes</span>
              <input
                type="number"
                min="0"
                className={field}
                value={form.cooldown ?? 0}
                onChange={(e) => update({ cooldown: Number(e.target.value) })}
              />
            </label>
          </div>

          <fieldset>
            <legend className="mb-2 font-semibold">
              Messages{" "}
              {placeholders.length > 0 && (
                <small>allowed: {placeholders.join(" ")}</small>
              )}
            </legend>
            <div className="grid gap-4 md:grid-cols-2">
              {["en", "bn"].map((locale) => (
                <div key={locale} className="space-y-2">
                  <label className="block">
                    <span>Title ({locale})</span>
                    <input
                      className={field}
                      value={form.messages?.[locale]?.title || ""}
                      onChange={(e) =>
                        update({
                          messages: {
                            ...form.messages,
                            [locale]: {
                              ...(form.messages?.[locale] || {}),
                              title: e.target.value,
                            },
                          },
                        })
                      }
                    />
                  </label>
                  <label className="block">
                    <span>Body ({locale})</span>
                    <textarea
                      rows={3}
                      className={field}
                      value={form.messages?.[locale]?.body || ""}
                      onChange={(e) =>
                        update({
                          messages: {
                            ...form.messages,
                            [locale]: {
                              ...(form.messages?.[locale] || {}),
                              body: e.target.value,
                            },
                          },
                        })
                      }
                    />
                  </label>
                </div>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={Boolean(form.enabled)}
                onChange={(e) => update({ enabled: e.target.checked })}
              />
              Enabled
            </label>
            <button
              type="submit"
              disabled={busy}
              className={button + " bg-blue-600 text-white"}
            >
              Save rule
            </button>
            {dirty && <span className="text-amber-600">Unsaved changes</span>}
            {message && <span>{message}</span>}
          </div>

          {form.id && (
            <div className="flex flex-wrap items-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-700">
              <label className="block">
                <span>Preview record ID</span>
                <input
                  className={field}
                  value={record}
                  onChange={(e) => setRecord(e.target.value)}
                />
              </label>
              <button type="button" onClick={test} className={button}>
                Preview
              </button>
              {preview && (
                <div className="w-full rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-900">
                  <p className="font-semibold">
                    Matches: {preview.matches ? "yes" : "no"} · Priority:{" "}
                    {preview.message?.priority}
                  </p>
                  <p>
                    EN: {preview.message?.title?.en} — {preview.message?.body?.en}
                  </p>
                  <p>
                    BN: {preview.message?.title?.bn} — {preview.message?.body?.bn}
                  </p>
                  <p className="mt-2">
                    Recipients:{" "}
                    {(preview.recipients || [])
                      .map((u) => `${u.name} (${u.id})`)
                      .join(", ") || "none"}
                  </p>
                </div>
              )}
            </div>
          )}
        </form>
      </div>
    </section>
  );
}
