/**
 * Stage A — which sectors the logged-in user may access (UserManagesSectors).
 * Stage B — what they can do remains RBAC via AuthorizationService / permissions.
 *
 * Admin / Super Admin bypass Stage A (same as backend getSectorFilterList).
 */

import { sectorCodeOf, sectorLabel } from "@/services/SectorService";

export { sectorCodeOf, sectorLabel };

/**
 * Coerce a value into a displayable read-only sector code.
 * Returns "" when there is nothing usable (never falls back to a row id).
 */
export function normalizeSectorCode(value) {
  const code = sectorCodeOf(
    value !== null && typeof value === "object" ? value : { sectorCode: value },
  );

  return code === "" ? "" : String(code);
}

function normalizeFlag(value) {
  return Boolean(Number(value) || value === true || value === "true");
}

function toSectorId(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** True when Stage A sector list is unrestricted (admin / superadmin). */
export function isSectorAccessBypass(user) {
  return normalizeFlag(user?.isSuperAdmin) || normalizeFlag(user?.isAdmin);
}

/**
 * Managed sector IDs from get-my-info `user.sectors` (UserManagesSectors pivot).
 * @returns {Set<number>}
 */
export function getManagedSectorIds(user) {
  const rows = Array.isArray(user?.sectors) ? user.sectors : [];
  const ids = new Set();

  rows.forEach((row) => {
    const id =
      toSectorId(row?.sectorId) ??
      toSectorId(row?.sector?.id) ??
      toSectorId(row?.id);
    if (id != null) {
      ids.add(id);
    }
  });

  return ids;
}

/**
 * Sector IDs from user_data_access rows (accessType === "sector").
 * @returns {Set<number>}
 */
export function getRowAccessSectorIds(records = []) {
  const ids = new Set();

  (Array.isArray(records) ? records : []).forEach((record) => {
    if (record?.accessType !== "sector") {
      return;
    }
    const id = toSectorId(record?.accessId);
    if (id != null) {
      ids.add(id);
    }
  });

  return ids;
}

/**
 * Effective Stage A (+ optional user_data_access intersect) sector ID set.
 * @returns {Set<number>|null} null = unrestricted (admin bypass)
 */
export function resolveAccessibleSectorIdSet(user, rowAccessRecords = []) {
  if (isSectorAccessBypass(user)) {
    return null;
  }

  const managed = getManagedSectorIds(user);
  const scoped = getRowAccessSectorIds(rowAccessRecords);

  if (scoped.size > 0) {
    const intersected = new Set();
    managed.forEach((id) => {
      if (scoped.has(id)) {
        intersected.add(id);
      }
    });
    return intersected;
  }

  return managed;
}

/**
 * Every sector id a record "touches" - its own primary/single delivery
 * sector plus any per-item delivery-schedule sector ids. Purchase Orders
 * (and similar records) can either ship to one sector via a plain
 * `sectorId` column, or fan out across several sectors via
 * `deliverySchedules[].sectorId` - this covers both shapes so access and
 * filter checks don't miss multi-sector deliveries.
 * @returns {Set<number>}
 */
export function collectRecordSectorIds(record = {}) {
  const ids = new Set();

  const primary = toSectorId(record?.sector?.id ?? record?.sectorId);
  if (primary != null) {
    ids.add(primary);
  }

  const schedules = Array.isArray(record?.deliverySchedules)
    ? record.deliverySchedules
    : [];

  schedules.forEach((schedule) => {
    const id = toSectorId(schedule?.sectorId ?? schedule?.sector?.id);
    if (id != null) {
      ids.add(id);
    }
  });

  return ids;
}

/**
 * True when a record's single delivery sector OR any of its delivery
 * schedule sectors falls inside `allowedIds`. `allowedIds === null` means
 * unrestricted (admin bypass, same convention as sectorIdIsAllowed).
 */
export function recordTouchesAllowedSector(record, allowedIds) {
  if (allowedIds == null) {
    return true;
  }
  if (!allowedIds.size) {
    return false;
  }

  const recordSectorIds = collectRecordSectorIds(record);
  for (const id of recordSectorIds) {
    if (allowedIds.has(id)) {
      return true;
    }
  }
  return false;
}

/**
 * True when a record's single delivery sector OR any of its delivery
 * schedule sectors matches one specific target sector id. Used for an
 * explicit "Sector" filter dropdown, as opposed to the broader
 * recordTouchesAllowedSector access-scope check above. An empty/absent
 * `sectorId` means "no filter applied" - everything matches.
 */
export function recordMatchesSector(record, sectorId) {
  const target = toSectorId(sectorId);
  if (target == null) {
    return true;
  }

  return collectRecordSectorIds(record).has(target);
}

function optionSectorId(option) {
  return (
    toSectorId(option?.value) ??
    toSectorId(option?.id) ??
    toSectorId(option?.sectorId)
  );
}

/**
 * Whether a sector id is allowed under Stage A (+ optional row-access).
 * @param {unknown} sectorId
 * @param {Set<number>|null} allowedIds null = unrestricted (admin bypass)
 */
export function sectorIdIsAllowed(sectorId, allowedIds) {
  if (allowedIds == null) {
    return true;
  }

  const id = toSectorId(sectorId);
  if (id == null) {
    return false;
  }

  return allowedIds.has(id);
}

export function filterSectorOptionsByAccess(
  options = [],
  user,
  rowAccessRecords = [],
) {
  const list = Array.isArray(options) ? options : [];
  const allowed = resolveAccessibleSectorIdSet(user, rowAccessRecords);

  if (allowed === null) {
    return list;
  }

  if (!allowed.size) {
    return [];
  }

  return list.filter((option) => {
    const id = optionSectorId(option);
    return id != null && allowed.has(id);
  });
}

/**
 * Ensure an already-selected sector remains visible on edit even if outside access.
 * Does not expand the catalog beyond that single fallback.
 *
 * `code` is the read-only cross-project sector code (HRM/sync). It is optional:
 * when supplied it is appended to the label as `Name (code)` and kept as a
 * `code` property so downstream print/CSV mappers can read it.
 */
export function ensureSelectedSectorOption(
  options = [],
  selectedSectorId,
  label = "",
  code = "",
) {
  const list = Array.isArray(options) ? [...options] : [];
  const selectedId = toSectorId(selectedSectorId);

  if (selectedId == null) {
    return list;
  }

  const exists = list.some((option) => optionSectorId(option) === selectedId);
  if (exists) {
    return list;
  }

  const baseName = label || `Sector #${selectedId}`;
  const normalizedCode = normalizeSectorCode(code);
  const displayLabel =
    normalizedCode !== "" && !String(baseName).includes(`(${normalizedCode})`)
      ? `${baseName} (${normalizedCode})`
      : baseName;

  list.push({
    value: String(selectedId),
    id: selectedId,
    label: displayLabel,
    name: baseName,
    code: normalizedCode,
  });

  return list;
}

/**
 * Empty-filter dropdown label: admins see all company sectors.
 */
export function allSectorsPlaceholderLabel(user) {
  return isSectorAccessBypass(user) ? "All sectors" : "All my sectors";
}

/**
 * True when a quarantine entry origin or destination is in the user's Stage A set.
 */
export function quarantineEntryTouchesAccess(entry, user, rowAccessRecords = []) {
  const allowed = resolveAccessibleSectorIdSet(user, rowAccessRecords);
  if (allowed === null) {
    return true;
  }
  if (!allowed.size) {
    return false;
  }

  const origin = toSectorId(entry?.sectorId ?? entry?.sector?.id);
  const dest = toSectorId(entry?.quarantineSectorId ?? entry?.quarantineSector?.id);

  return (origin != null && allowed.has(origin)) || (dest != null && allowed.has(dest));
}

/**
 * Map a sector API list to SearchableSelect options (`id`, `name`, `code`).
 * Label is `Name (code)` when the payload carries the read-only sector code.
 */
export function toSectorSelectOptions(list = []) {
  return (Array.isArray(list) ? list : [])
    .map((item) => {
      const id = toSectorId(item?.id ?? item?.value);
      if (id == null) {
        return null;
      }

      const baseLabel =
        item?.name || item?.label || item?.salesPointName || `Sector ${id}`;
      const code = normalizeSectorCode(
        item?.code ?? item?.sectorCode ?? item?.sector_code ?? "",
      );
      const label =
        code !== "" && !String(baseLabel).includes(`(${code})`)
          ? `${baseLabel} (${code})`
          : baseLabel;

      return { value: String(id), label, id, code };
    })
    .filter(Boolean);
}

/**
 * Load sectors for operational dropdowns.
 * Prefers getSectorFilterList (backend Stage A), then client-side filter.
 */
export async function loadAccessibleSectors(
  sectorService,
  user,
  rowAccessRecords = [],
) {
  const loader =
    typeof sectorService?.getSectorFilterList === "function"
      ? () => sectorService.getSectorFilterList()
      : () => sectorService.getSelector();

  const raw = await loader();
  const list = Array.isArray(raw) ? raw : [];

  return filterSectorOptionsByAccess(list, user, rowAccessRecords);
}