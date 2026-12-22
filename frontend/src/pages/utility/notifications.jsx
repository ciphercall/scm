import React, { useState, useEffect } from "react";
import {
  BellIcon,
  CheckIcon,
  InboxIcon,
} from "@heroicons/react/24/outline";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import "./notifications.css";
import Item from "@/pcns/Item";
import useFrontendNotifications from "@/hooks/useFrontendNotifications";
import { live, pcns, inboxItem } from "@/services/NotificationService";

const limit = 20;

/**
 * Full inbox: All/Unread toggle, priority filter, mark-read/read-all and
 * cursor pagination. Falls back to the provider page when no filter/cursor is
 * active; in demo mode (`VITE_PCNS_ENABLED !== "true"`) the provider rows are
 * used and the page is labelled "Demo".
 */
export default function NotificationPage() {
  const { t } = useTranslation();
  const inbox = useFrontendNotifications();
  const [unread, filter] = useState(false);
  const [priority, select] = useState("");
  const [history, move] = useState([]);
  const cursor = history.at(-1);
  const [page, setPage] = useState({});
  const custom = live && Boolean(cursor || unread || priority);
  const key = JSON.stringify([cursor, unread, priority]);

  useEffect(() => {
    if (!custom) return undefined;
    let stale = false;
    pcns
      .getInbox({
        cursor,
        priority: priority || undefined,
        unread: unread || undefined,
        limit,
      })
      .then((result) => {
        if (!stale) {
          setPage({
            key,
            notifications: (result.data ?? []).map(inboxItem),
            next: result.next_cursor,
          });
        }
      })
      .catch(() => {
        if (!stale) setPage({ key, error: true, notifications: [] });
      });
    return () => {
      stale = true;
    };
  }, [custom, key, cursor, priority, unread, inbox.revision]);

  const current = custom
    ? page.key === key
      ? page
      : { loading: true, notifications: [] }
    : inbox;
  const rows = (current.notifications || []).filter(
    (row) => (!unread || row.unread) && (!priority || priority === row.priority),
  );

  return (
    <section className="pcns">
      <div className="pcns-panel">
        <header>
          <span className="pcns-icon">
            <BellIcon />
          </span>
          <h1>{t("mainHeader.Notifications", "Notifications")}</h1>
          <span className="pcns-count" aria-live="polite">
            {inbox.unreadCount} unread
          </span>
          {!live && <span className="pcns-demo">Demo</span>}
        </header>
        <div className="pcns-tools">
          <div className="pcns-switch">
            {["All", "Unread"].map((label, i) => (
              <button
                key={label}
                type="button"
                aria-pressed={unread === Boolean(i)}
                onClick={() => {
                  filter(Boolean(i));
                  move([]);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <select
            aria-label="Priority"
            value={priority}
            onChange={(e) => {
              select(e.target.value);
              move([]);
            }}
          >
            <option value="">All priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="normal">Normal</option>
            <option value="low">Low</option>
          </select>
          {inbox.unreadCount > 0 && (
            <button
              type="button"
              className="pcns-read"
              onClick={() => inbox.markAllAsRead()}
            >
              <CheckIcon />
              {t("mainHeader.Mark all read", "Mark all read")}
            </button>
          )}
          {inbox.context?.manage && (
            <Link to="/notifications/rules" className="pcns-read">
              {t("mainHeader.Notification rules", "Notification rules")}
            </Link>
          )}
        </div>
        {current.error && (
          <button
            type="button"
            className="pcns-message"
            onClick={() => inbox.refresh()}
          >
            Inbox unavailable. Retry
          </button>
        )}
        {current.loading ? (
          <p className="pcns-message">Loading…</p>
        ) : (
          !current.error &&
          !rows.length && (
            <p className="pcns-message">
              <InboxIcon />
              No matching notifications.
            </p>
          )
        )}
        {rows.map((item) => (
          <Item key={item.id} item={item} />
        ))}
        {(history.length > 0 || current.next) && (
          <div className="pcns-tools">
            {history.length > 0 && (
              <button type="button" onClick={() => move(history.slice(0, -1))}>
                Previous
              </button>
            )}
            {current.next && (
              <button
                type="button"
                onClick={() => move([...history, current.next])}
              >
                Next
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
