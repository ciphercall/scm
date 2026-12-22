import { pcns } from "@/services/NotificationService";

/**
 * Dependency-free Pusher-protocol client for Laravel Reverb.
 *
 * The server returns {url, key, channel, token, user_id}; tokens are short
 * lived and never contain the hub service secret. Reconnect uses exponential
 * backoff and polling continues regardless of socket state, so realtime is
 * only ever a hint.
 */
export function connectNotifications(refresh, onConnectionChange = () => {}) {
  let stopped = false;
  let socket;
  let retry;
  let timer;
  let failures = 0;
  let live = false;

  function setLive(state) {
    if (live !== state) {
      live = state;
      onConnectionChange(state);
    }
  }

  function later() {
    if (stopped) return;
    setLive(false);
    clearTimeout(timer);
    clearTimeout(retry);
    retry = setTimeout(connect, Math.min(60000, 1500 * 2 ** failures++));
  }

  async function connect() {
    if (stopped) return;
    try {
      const cfg = await pcns.getSocketToken();
      if (stopped) return;
      if (
        !cfg?.url ||
        !cfg?.key ||
        !cfg?.channel ||
        !cfg?.token ||
        !cfg?.user_id
      ) {
        throw new Error("PCNS socket credentials are incomplete");
      }
      const url = String(cfg.url);
      if (
        !/^wss:\/\//.test(url) &&
        !/^ws:\/\/(localhost|127\.0\.0\.1):\d+$/.test(url)
      ) {
        throw new Error("PCNS socket URL is not allowed");
      }
      const ws = (socket = new WebSocket(
        url.replace(/\/$/, "") +
          "/app/" +
          encodeURIComponent(cfg.key) +
          "?protocol=7&client=pcns&version=1.0",
      ));
      const watchdog = () => {
        clearTimeout(timer);
        timer = setTimeout(() => ws.close(), 90000);
      };
      watchdog();
      ws.onclose = later;
      ws.onerror = () => ws.close();
      ws.onmessage = async ({ data }) => {
        if (stopped || ws !== socket) return;
        watchdog();
        try {
          const msg = JSON.parse(data);
          if (msg.event === "pusher:connection_established") {
            const { socket_id } = JSON.parse(msg.data);
            const res = await pcns.authorizeSocket(socket_id, cfg.token);
            const auth = res?.auth ?? res?.data?.auth;
            if (ws.readyState === 1 && auth) {
              ws.send(
                JSON.stringify({
                  event: "pusher:subscribe",
                  data: { channel: cfg.channel, auth },
                }),
              );
            }
          } else if (msg.event === "pusher:ping") {
            ws.send(JSON.stringify({ event: "pusher:pong", data: {} }));
          } else if (msg.event === "pusher:error") {
            ws.close();
          } else if (msg.channel === cfg.channel) {
            if (msg.event === "pusher_internal:subscription_succeeded") {
              failures = 0;
              setLive(true);
              refresh();
            }
            if (msg.event === "inbox.changed") refresh();
          }
        } catch {
          ws.close();
        }
      };
    } catch {
      later();
    }
  }

  connect();
  return () => {
    stopped = true;
    clearTimeout(timer);
    clearTimeout(retry);
    socket?.close();
  };
}
