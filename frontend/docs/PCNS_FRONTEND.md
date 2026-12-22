# PCNS frontend (SCM)

The header bell, the inbox page and the rule editor are driven by
`/api/v2/pcns/*` on this application's own backend, which proxies to the
isolated PCNS Hub with a short-lived user token. The browser never sees the hub
service secret, and no hub URL is hardcoded here.

Backend side: `Backend_Supply_Chain_Management/docs/PCNS_NOTIFICATION.md`.
Hub contract: `pcns/docs/INTEGRATION_GUIDE.md`.

## Files

| Path | Purpose |
|---|---|
| `src/pcns/normalize.js` | Pure helpers (no React/axios/aliases): `normalizeInboxItem`, `validRecordId`, `localizedText`, `safeDeepLink`, `eventSuffix` |
| `src/services/NotificationService.js` | API client for `/api/v2/pcns` (context / inbox / unread / read / read-all / resolve / socket-token / socket-authorize / rules / preview) on its own axios instance (never the shared GET cache) |
| `src/hooks/useFrontendNotifications.js` | `NotificationProvider` (live remote provider or demo provider) + `useFrontendNotifications()` context |
| `src/hooks/useDemoNotifications.js` | Static demo inbox (localStorage read state) used when `VITE_PCNS_ENABLED !== "true"` or before sign-in |
| `src/pcns/socket.js` | Dependency-free Pusher-protocol Reverb client (`ws://localhost` local, `wss://` prod) with backoff + watchdog |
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
  come from the hub as `{en, bn}` objects and follow the active i18next language
  with English as fallback.

## Behavior

- Live mode (`VITE_PCNS_ENABLED=true`): the provider loads `/context` (`manage`,
  `companies`, `events`), the inbox and the unread count; polls every 5 s until
  the WebSocket connects, then every 45 s as reconciliation; refreshes on tab
  visibility, `online` and the `inbox.changed` signal. Socket credentials come
  from `/socket-token` (`url`, `key`, `channel`, `token`, `user_id`) and
  authorization goes through `/socket-authorize`.
- Deep links: clicking a row marks it read and calls
  `GET inbox/resolve?route_key&record_id`; the backend re-checks record access
  and returns the path from the hub route registry. The UI only navigates to a
  path starting with `/` (never `//`); a 403 shows a toast and refreshes the inbox.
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


## Generalized copy (scm/frontend)\n\nThis is the company-stripped mirror of the office SCM SPA. The backend app code is `scm_demo`; the UI kit resolves deep links through the project's `/api/v2/pcns` proxy. `VITE_PCNS_ENABLED` is a build-time flag and defaults to `true` in `deploy/Dockerfile` for the live demo inbox.\n