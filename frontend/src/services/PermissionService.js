import ServiceBase from './ServiceBase';

// Structural words that show up as a middle segment in compound permission
// keys (e.g. "dashboard_hub.tab.procurement", "dashboard_hub.section.procurement.summary_cards").
// Once a more specific segment follows one of these, the structural word
// itself isn't worth showing in the label.
const STRUCTURAL_SEGMENTS = new Set(['tab', 'section']);

/**
 * Turns a single snake_case / camelCase token into a readable, Title Cased word.
 *   "dashboard_hub"  -> "Dashboard Hub"
 *   "summary_cards"  -> "Summary Cards"
 *   "epLedger"       -> "Ep Ledger"
 */
function humanizeSegment(segment = '') {
  return String(segment)
    .replace(/_/g, ' ')                       // snake_case -> spaces
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')   // camelCase -> spaces
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Builds a readable action label from every segment after the group name,
 * instead of only the first one.
 *   ["approved"]                          -> "Approved"
 *   ["tab", "procurement"]                -> "Procurement"
 *   ["section", "procurement", "summary_cards"] -> "Procurement - Summary Cards"
 */
function buildActionLabel(segments = []) {
  if (!segments.length) return '';

  const meaningful =
    segments.length > 1 && STRUCTURAL_SEGMENTS.has(segments[0])
      ? segments.slice(1)
      : segments;

  return meaningful.map(humanizeSegment).join(' - ');
}

class PermissionService extends ServiceBase {
  async getAll() {
    try {
      const url = `${this.baseURL}/api/v2/get_permissions`;
      const res = await this.axios.get(url);

      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      throw new Error('Not implemented!');
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    throw new Error('Permissions are seeded on the backend catalog and cannot be created from the UI.');
  }

  async update(id, payload) {
    throw new Error('Permissions are seeded on the backend catalog and cannot be edited from the UI.');
  }

  async delete(id) {
    throw new Error('Permissions are seeded on the backend catalog and cannot be deleted from the UI.');
  }

  async updateStatus(id, status) {
    try {
      throw new Error('Not implemented!');
    } catch (err) {
      throw err;
    }
  }

  groupByKey(permissions = []) {
    try {
      const splitPermissions = permissions.map(perm => {
        const id = perm?.permissionId;
        const temp = perm?.permissionName?.split('.') || [];
        const group = temp[0];
        const action = buildActionLabel(temp.slice(1));

        return {
          id,
          group,
          action,
        };
      });

      const permissionsMap = {};

      splitPermissions.forEach(perm => {
        if (!permissionsMap[perm.group]) {
          permissionsMap[perm.group] = [];
        }
        permissionsMap[perm.group].push({
          label: perm.action,
          value: perm.id,
        });
      });

      return permissionsMap;
    } catch (err) {
      throw err;
    }
  }

  mapToArray(map) {
    try {
      let result = [];

      Object.keys(map).forEach(key => {
        result.push({
          header: humanizeSegment(key),
          actions: [...map[key]],
        });
      });

      return result;
    } catch (err) {
      console.log(err);
      return [];
    }
  }

  async options() {
    try {
      const list = await this.getAll();
      const optList = list?.map(item => ({
        value: item?.permissionId,
        label: item?.permissionName,
      }));
      return optList;
    } catch (err) {
      throw err;
    }
  }
}

export default PermissionService;