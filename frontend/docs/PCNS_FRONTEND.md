# PCNS frontend (SCM)

The header bell, the inbox page and the rule editor are driven by
`/api/v2/pcns/*` on this application's own backend, where the PCNS
notification engine (inbox, rules and realtime) is embedded in the app. The
browser only ever talks to this application's own endpoints, and no external
URL or service secret is hardcoded here.

Backend side: `backend/docs/PCNS_NOTIFICATION.md` (in the `scm` repository).

## Files

| Path | Purpose |
|---|---|
| `src/pcns/normalize.js` | Pure helpers (no React/axios/aliases): `normalizeInboxItem`, `validRecordId`, `localizedText`, `safeDeepLink`, `eventSuffix` |
| `src/services/NotificationService.js` | API client for `/api/v2/pcns` (context / inbox / unread / read / read-all / resolve / socket-token / socket-authorize / rules / preview) on its own axios instance (never the shared GET cache) |
| `src/hooks/useFrontendNotifications.js` | `NotificationProvider` (live remote provider or demo provider) + `useFrontendNotifications()` context |
| `src/hooks/useDemoNotifications.js` | Static demo inbox (localStorage read state) used when `VITE_PCNS_ENABLED !== "true"` or before sign-in |
| `src/pcns/socket.js` | Dependency-free Pusher-protocol Reverb client for the same-origin server (`ws://localhost` local, `wss://` prod) with backoff + watchdog; only connected when `context.socket` is true |
| `src/pcns/Item.jsx` | Inbox row (event icon, localized title/body, priority, time, unread dot, mark-as-read) and the `open()` deep-link flow |
| `src/pcns/RulesPage.jsx` | `/notifications/rules` rule editor driven by `context.events` |
| `src/components/NotificationIcon.jsx` | Event suffix → icon/tone map (works for `scm.*` and `scm_demo.*` keys) |
| `src/components/partials/header/Tools/Notification.jsx` | Header bell popover (latest 5, unread badge, mark-all-read, view all, rules link for managers) |
| `src/pages/utility/notifications.jsx` | Full inbox (All/Unread, priority filter, mark read/read-all, cursor pagination) |
| `src/pages/utility/notifications.css` | Bell popover + inbox styles (light/dark) |
| `tests/unit/pcns.test.mjs` | Pure-helper assertions (`npm run test:pcns`, also `node --test`) |

## Wiring

- `src/App.jsx` wraps the authenticated `<Layout />` route in `<NotificationProvider>` and
  registers `/notifications` (inbox) and `/notifications/rules` (rule editor,
  guarded by `context.manage`).
- `src/services/ServiceBase.js` now exports `resolveApiBaseUrl()` so the notification
  client resolves the same API base URL (`VITE_API_BASE_URL`, then `""` in prod,
  then `http://127.0.0.1:8000` locally) without touching the shared response cache.
- i18n: `src/i18n/en.json` / `src/i18n/bn.json` gained the `mainHeader.*` keys
  (`Notifications`, `Mark all read`, `Mark as read`, `Notification rules`, `Inbox`,
  `View all`, `No notifications available`). Notification **titles and bodies**
  come from the API as `{en, bn}` objects and follow the active i18next language
  with English as fallback.

## Behavior

- Live mode (`VITE_PCNS_ENABLED=true`): the provider loads `/context` (`manage`,
  `companies`, `events`, `socket`), the inbox and the unread count. The
  `socket` flag returned by `/api/v2/pcns/context` decides whether
  `connectNotifications()` runs at all:
  - Socket disabled (`context.socket` false or absent): **no socket call is
    made** — polling only, every 15 s in the foreground and every 60 s while the
    tab is hidden.
  - Socket enabled (`context.socket` true): the provider opens the same-origin
    Reverb socket, listens for `inbox.changed` and polls every 5 s until the
    socket is connected, then every 45 s as reconciliation. Socket credentials
    come from `/socket-token` (`url`, `key`, `channel`, `token`, `user_id`) and
    authorization goes through `/socket-authorize`.
  Either way the provider also refreshes when the tab becomes visible again and
  on `online`, and backs off exponentially on repeated failures.
- Deep links: clicking a row marks it read and calls
  `GET inbox/resolve?route_key&record_id`; the backend re-checks record access
  and returns the path from the local route registry (`Events::routes()`), so
  the link never leaves this app. The UI only navigates to a path starting with
  `/` (never `//`); a 403 shows a toast and refreshes the inbox.
- Demo mode (`VITE_PCNS_ENABLED !== "true"`): static sample rows with local read
  state and a "Demo" badge; **no** inbox API calls are made.
- Rule editor requires `notification.manage`; other users get a 403 message.
  Templates only accept the event's allowlisted placeholders shown next to the
  editor (`{id}`, `{record_no}`, `{product_no}`, `{product_name}`, `{from_sector}`,
  `{to_sector}`).
- Notification permission keys (`notification.manage`,
  `<module>.<action>.notify`) come from the backend `permissions` table and are
  grouped dynamically by `PermissionService.groupByKey` (group = first segment),
  so they appear and can be assigned in the existing Roles & Permissions UI with
  no hardcoded catalog.

## Tests and build

```bash
npm run test:pcns            # pure helpers (node --test compatible)
npx vite build               # production build (use this instead of `npm run build`)
```

`npm run build` runs `scripts/bump-version.mjs` first (bumps `version.json`), so
prefer `npx vite build` when you do not intend to bump the version.

## Generalized copy (scm/frontend)

This is the company-stripped mirror of the office SCM SPA. The backend app code
is `scm_demo` and serves the same `/api/v2/pcns/*` endpoints from the app's own
backend; the UI resolves deep links through those endpoints. `VITE_PCNS_ENABLED`
is a build-time flag and defaults to `true` in `deploy/Dockerfile` for the live
demo inbox. When the deployment has no Reverb configured, `context.socket` is
false, so the provider never opens a socket and simply polls (15 s foreground /
60 s hidden).
