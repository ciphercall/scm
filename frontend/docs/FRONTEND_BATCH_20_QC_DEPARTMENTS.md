# Frontend Batch 20: QC Departments

## 2026-07-15 — Hub card attribution

- QC Department Hub cards show nested **Attribution** via `ScmAttributionCell` (Created / Updated / Submitted / Approved by).
- Backend exposes `creator` / `updater` / `submitter` / `approver` on department list payloads.

## Overview

Three new pages let users browse, inspect and manage QC departments.  Each department groups product categories under a team of inspectors, approvers and managers, so workload is visible and access is scoped.

**Backend alignment:** `BACKEND_BATCH_22_QC_DEPARTMENTS.md`

---

## Scope

- QC Department Hub (list / dashboard)
- QC Department Details (single department deep-dive)
- QC Department Manage (create / edit form with category + user assignment)
- Sidebar menu entry under "Receiving & QC"
- Frontend permissions wiring

---

## Service layer

### `QcDepartmentService.js`

Extends `ServiceBase`.  All calls hit `/api/v2/qc-departments`.

| Method                         | HTTP       | Path                                  |
|--------------------------------|------------|---------------------------------------|
| `getAll(params)`               | GET        | `/qc-departments`                     |
| `getOne(id)`                   | GET        | `/qc-departments/:id`                 |
| `getSummary()`                 | GET        | `/qc-departments/summary`             |
| `getMyDepartments()`           | GET        | `/qc-departments/my`                  |
| `create(data)`                 | POST       | `/qc-departments`                     |
| `update(id, data)`             | PUT        | `/qc-departments/:id`                 |
| `remove(id)`                   | DELETE     | `/qc-departments/:id`                 |
| `activate(id)`                 | POST       | `/qc-departments/:id/activate`        |
| `deactivate(id)`               | POST       | `/qc-departments/:id/deactivate`      |
| `assignUsers(id, users)`       | POST       | `/qc-departments/:id/assign-users`    |
| `removeUser(departmentId, userId)` | DELETE | `/qc-departments/:id/users/:userId`   |

---

## Pages

### 1. QcDepartmentHub (`/qc-departments`)

**File:** `src/pages/qc-department/QcDepartmentHub.jsx`

| Feature | Detail |
|---------|--------|
| Header | `ScmPageHeader` with title, subtitle, and permission-gated `New Department` action |
| Summary row | 6 cards: Departments, Active, Inactive, Inspection load, Active pass rate, Visible personnel |
| Filter surface | `ScmFilterBar` with free-text search plus searchable Active/Inactive status filter |
| Directory | Colour-coded department cards with category chips, inspection and staffing counts, and inline open or edit actions |
| Refresh | Section-level sync button refreshes the full QC department workspace without leaving the page |
| States | Access notice, inline error banner, skeleton placeholders, and empty-directory fallback |

Each card shows:
- Icon + name + code badge
- Active or inactive pill state
- Category chips (max 4 visible, overflow count)
- Footer stats: inspections, parameters, personnel counts
- `Open` and permission-gated `Edit` actions

### 2. QcDepartmentDetails (`/qc-department-details/:id`)

**File:** `src/pages/qc-department/QcDepartmentDetails.jsx`

| Feature | Detail |
|---------|--------|
| Header | `ScmPageHeader` with department title, code-personnel-parameter subtitle, and permission-gated Manage Team, Activate or Deactivate, and Edit actions |
| Summary row | 5 cards: Department state, Category coverage, Personnel, Open workflow, Average pass rate |
| Snapshot section | Department identity, posture, staffing note, category scope, and core metadata with section sync |
| Category section | Category chips and category-level department ownership summary |
| Inspection section | Recent normalized QC inspection table scoped to the selected department |
| Personnel section | Assigned team roster with Inspector, Approver, and Manager role visibility |

### 3. QcDepartmentManage (`/qc-department-manage` or `/qc-department-manage/:id`)

**File:** `src/pages/qc-department/QcDepartmentManage.jsx`

| Section | Fields |
|---------|--------|
| Header and summary | Mode, Categories, Roster, State cards plus a live icon-and-colour preview card |
| Department identity | code, name, nameBn, description, searchable icon selector, searchable colour selector, active toggle |
| Category coverage | Searchable multi-select fed from JWT `GET /api/v2/categories/selector` (`CategoryService.getSelector`), with section-level sync |
| Team assignment | Searchable user selector rows (`canInspect` / `canApprove` / `canManage`) fed from JWT `GET /api/v2/users/selector` **only when** the user has `qc_department.assign_users`. Does **not** call gated `GET /user/list` (`user.read`). Without assign permission, roster UI stays empty/disabled and create/update of identity + categories still works. |
| Actions | Single create or update submit flow, with edit mode navigating back to the selected department details page |

---

## Routing

Added to `src/App.jsx`:

```jsx
<Route path="qc-departments"          element={<QcDepartmentHub />} />
<Route path="qc-department-details/:id" element={<QcDepartmentDetails />} />
<Route path="qc-department-manage"     element={<QcDepartmentManage />} />
<Route path="qc-department-manage/:id" element={<QcDepartmentManage />} />
```

Placed before the existing QC Inspections routes.

---

## Sidebar menu

Added to `src/constant/data.js` under **"Receiving & QC"** section as the first child item:

```js
{
  childtitle: "QC Departments",
  childlink: "qc-departments",
  permission: permissions.qcDepartment?.read,
}
```

---

## Permissions

Added to `src/constant/permissions.js`:

```js
qcDepartment: {
  create:      "qc_department.create",
  read:        "qc_department.read",
  update:      "qc_department.update",
  delete:      "qc_department.delete",
  assignUsers: "qc_department.assign_users",
},
qcStandard: {
  create: "qc_standard.create",
  read:   "qc_standard.read",
  update: "qc_standard.update",
},
```

The `qcStandard` block was added as part of the access-control hardening pass that accompanied this batch. The earlier `qcPlan` permission block was removed in the May 2026 QC module overhaul when `QcPlan` was fully retired.

Used by sidebar gating and in-page `AuthorizationService.canRender()` checks.

---

## UX details

### Colour system

Six preset department colours map to full Tailwind class sets for background, ring, text and badge styling, with a slate fallback:

| Hex       | Tailwind family |
|-----------|-----------------|
| `#3b82f6` | blue            |
| `#10b981` | emerald         |
| `#f59e0b` | amber           |
| `#8b5cf6` | violet          |
| `#ef4444` | red             |
| `#06b6d4` | cyan            |

### Dark mode

All pages use `dark:` variants on every surface, text and border class.

### Accessibility

- Buttons use `<button>` with `onClick`; navigation uses `useNavigate`.
- Colour-coded cards always include text labels (not colour-only).
- Filter fields and form controls use explicit labels plus searchable-select surfaces instead of plain unlabeled dropdowns.

---

## Files changed

| File | Change |
|------|--------|
| `src/services/QcDepartmentService.js` | **New** — full API client |
| `src/pages/qc-department/QcDepartmentHub.jsx` | **New** — hub page |
| `src/pages/qc-department/QcDepartmentDetails.jsx` | **New** — detail page |
| `src/pages/qc-department/QcDepartmentManage.jsx` | **New** — create/edit form |
| `src/constant/permissions.js` | Added `qcDepartment` permission block |
| `src/constant/data.js` | Added "QC Departments" sidebar menu item |
| `src/App.jsx` | Added 3 imports + 4 routes |
| `tests/smoke/batch20-flow.mjs` | Dedicated seeded smoke coverage for list, detail, create, and edit routes |
| `package.json` | Added `smoke:batch20` |

---

## Verification

- The frontend production build passes after the mounted QC department pages and supporting services were wired.
- `smoke:batch20` now authenticates through the API, seeds a QC department plus roster assignment, and verifies `/qc-departments`, `/qc-department-details/:id`, `/qc-department-manage`, and `/qc-department-manage/:id`.

## Definition of done

- [x] Department hub loads summary stats and department cards from API
- [x] Department detail page shows sectioned department, inspection, and personnel data
- [x] Create / edit form handles category ownership and full-roster assignment in one save flow
- [x] Sidebar shows "QC Departments" gated by `qc_department.read`
- [x] All four routes resolve correctly
- [x] Frontend build passes
- [x] Dedicated `smoke:batch20` coverage exists in `package.json`
