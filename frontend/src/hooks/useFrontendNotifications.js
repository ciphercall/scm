import React, {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import useDemoNotifications from "./useDemoNotifications";
import { live, pcns, inboxItem } from "@/services/NotificationService";
import { connectNotifications } from "@/pcns/socket";
import { notifyError } from "@/lib/toast";

/**
 * Notification context for the SCM shell.
 *
 * `NotificationProvider` renders the live provider when
 * `VITE_PCNS_ENABLED === "true"` and a user is signed in, otherwise the static
 * demo inbox. Live mode talks to the embedded PCNS on this application's own
 * backend (`/api/v2/pcns/*`) and refreshes on tab visibility + `online`.
 *
 * `context.socket` decides whether realtime is used. When it is true the
 * provider opens the same-origin Reverb socket (`inbox.changed`) and polls
 * every 5 s until the socket is connected, then every 45 s as reconciliation.
 * When it is false it never opens a socket and polls every 15 s in the
 * foreground, 60 s while the tab is hidden.
 */
const Inbox = createContext(null);

const EMPTY = {
  notifications: [],
  unreadCount: 0,
  loading: false,
  error: false,
  nextCursor: null,
  context: null,
  revision: 0,
  refresh: () => {},
  markAsRead: async () => {},
  markAllAsRead: async () => {},
  open: async () => {},
};

function DemoProvider({ children }) {
  const user = useSelector((s) => s?.auth?.user ?? null);
  const value = useDemoNotifications(user);
  return createElement(Inbox.Provider, { value }, children);
}

function RemoteProvider({ user, children }) {
  const navigate = useNavigate();
  const [context, setContext] = useState(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState({
    notifications: [],
    unreadCount: 0,
    loading: true,
    error: false,
    nextCursor: null,
  });
  const failures = useRef(0);
  const refresh = useCallback(() => setRevision((n) => n + 1), []);
  const socketEnabled = context?.socket === true;

  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;
    pcns
      .getContext()
      .then((res) => {
        if (!cancelled) setContext(res?.data ?? res ?? null);
      })
      .catch(() => {
        if (!cancelled) setContext(null);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!user) return undefined;
    let stale = false;
    let timer;
    async function load() {
      if (typeof document !== "undefined" && document.hidden) {
        if (!stale) timer = setTimeout(refresh, socketEnabled ? 45000 : 60000);
        return;
      }
      try {
        const [page, count] = await Promise.all([
          pcns.getInbox(),
          pcns.getUnreadCount(),
        ]);
        if (stale) return;
        setState({
          notifications: (page?.data ?? []).map(inboxItem),
          unreadCount: Number(
            count?.data?.unread ?? count?.data?.unread_count ?? 0,
          ),
          loading: false,
          error: false,
          nextCursor: page?.next_cursor ?? null,
        });
        failures.current = 0;
      } catch {
        if (stale) return;
        setState((old) => ({ ...old, loading: false, error: true }));
        failures.current = Math.min(failures.current + 1, 4);
      }
      if (!stale) {
        const interval = socketEnabled
          ? socketConnected
            ? 45000
            : 5000
          : 15000;
        timer = setTimeout(refresh, interval * 2 ** failures.current);
      }
    }
    load();
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [revision, socketConnected, socketEnabled, user, refresh]);

  useEffect(() => {
    if (!user) return undefined;
    const visible = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("online", visible);
    let stop;
    if (socketEnabled) {
      stop = connectNotifications(visible, setSocketConnected);
    } else {
      setSocketConnected(false);
    }
    return () => {
      stop?.();
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("online", visible);
    };
  }, [user, refresh, socketEnabled]);

  const markAsRead = useCallback(
    async (id) => {
      try {
        await pcns.markAsRead(id);
        refresh();
      } catch {
        notifyError("Could not update notifications. Please try again.");
      }
    },
    [refresh],
  );

  const markAllAsRead = useCallback(
    async (filters = {}) => {
      try {
        await pcns.markAllAsRead(filters);
        refresh();
      } catch {
        notifyError("Could not update notifications. Please try again.");
      }
    },
    [refresh],
  );

  const open = useCallback(
    async (item) => {
      try {
        if (item.unread) {
          await pcns.markAsRead(item.id).catch(() => null);
        }
        if (item.routeKey && item.recordId) {
          const res = await pcns.resolveLink(item.routeKey, item.recordId);
          const path = res?.path ?? res?.data?.path;
          if (
            typeof path === "string" &&
            path.startsWith("/") &&
            !path.startsWith("//")
          ) {
            navigate(path);
          }
        }
        refresh();
      } catch (error) {
        notifyError(error, {
          fallback: "You no longer have access to this notification.",
        });
        refresh();
      }
    },
    [navigate, refresh],
  );

  return createElement(
    Inbox.Provider,
    {
      value: {
        ...state,
        enabled: true,
        context,
        revision,
        socketConnected,
        refresh,
        markAsRead,
        markAllAsRead,
        open,
      },
    },
    children,
  );
}

export function NotificationProvider({ children }) {
  const user = useSelector((s) => s?.auth?.user ?? null);
  if (!live || !user) {
    return createElement(DemoProvider, null, children);
  }
  return createElement(RemoteProvider, { user }, children);
}

export default function useFrontendNotifications() {
  return useContext(Inbox) || EMPTY;
}
