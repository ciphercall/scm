import ServiceBase from './ServiceBase';

/**
 * Read the canonical cross-project `sectorCode` off a sector-ish payload.
 *
 * `sectorCode` is an integer assigned by HRM / the sync layer and is strictly
 * read-only on this SPA. Older payloads may hand it over as a string, and
 * several endpoints alias it (`code`, `salesPointCode`, `sector_code`), so this
 * tolerates all of those shapes. Never derive a code from the local row id.
 *
 * @returns {number|string|""} "" when the payload has no usable code.
 */
export function sectorCodeOf(sector) {
  if (!sector || (typeof sector !== "object" && typeof sector !== "function")) {
    return "";
  }

  const raw =
    sector?.sectorCode ??
    sector?.sector_code ??
    sector?.code ??
    sector?.salesPointCode ??
    sector?.sales_point_code ??
    sector?.sector?.sectorCode ??
    sector?.sector?.code ??
    sector?.raw?.sectorCode ??
    sector?.raw?.code ??
    "";

  if (raw === null || raw === undefined) {
    return "";
  }

  const asNumber = Number(raw);
  if (Number.isFinite(asNumber) && asNumber > 0) {
    return asNumber;
  }

  const asText = String(raw).trim();
  if (!asText || asText === "0" || /^(null|undefined|nan)$/i.test(asText)) {
    return "";
  }

  return asText;
}

/** True when the payload actually carries a displayable `sectorCode`. */
export function hasSectorCode(sector) {
  return sectorCodeOf(sector) !== "";
}

/**
 * One label format for the whole SPA: `Name (code)` when a code exists,
 * plain `Name` otherwise. Never falls back to the local row id.
 *
 * @param {object|string|null} sector
 * @param {string} fallback returned when the payload has no name and no code
 */
export function sectorLabel(sector, fallback = "") {
  if (sector === null || sector === undefined) {
    return fallback;
  }

  const isScalar = typeof sector === "string" || typeof sector === "number";

  const rawName = isScalar
    ? String(sector)
    : sector?.name ??
      sector?.salesPointName ??
      sector?.sectorName ??
      sector?.label ??
      "";

  const name = String(rawName ?? "").trim();
  const code = sectorCodeOf(sector);

  if (name && code !== "") {
    return `${name} (${code})`;
  }

  if (name) {
    return name;
  }

  if (code !== "") {
    return `Sector ${code}`;
  }

  return fallback;
}

/** `—` when a code is missing, otherwise the bare code (tables / detail cells). */
export function sectorCodeDisplay(sector) {
  const code = sectorCodeOf(sector);
  return code === "" ? "—" : String(code);
}

class SectorService extends ServiceBase {
  async getAll(filters = {}) {
    try {
      const params = new URLSearchParams();
      if (filters?.search) params.append("search", filters.search);
      if (filters?.companyId) params.append("companyId", filters.companyId);
      if (filters?.status) params.append("status", filters.status);
      if (filters?.isFarm !== "" && filters?.isFarm !== undefined && filters?.isFarm !== null) {
        params.append("isFarm", filters.isFarm);
      }
      if (
        filters?.isSalesPoint !== "" &&
        filters?.isSalesPoint !== undefined &&
        filters?.isSalesPoint !== null
      ) {
        params.append("isSalesPoint", filters.isSalesPoint);
      }
      if (
        filters?.isMainInventory !== "" &&
        filters?.isMainInventory !== undefined &&
        filters?.isMainInventory !== null
      ) {
        params.append("isMainInventory", filters.isMainInventory);
      }
      const query = params.toString();
      const url = `${this.baseURL}/api/v2/sectors${query ? `?${query}` : ""}`;
      const res = await this.axios.get(url);

      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getSelector() {
    try {
      const url = `${this.baseURL}/api/v2/sectors/selector`;
      const res = await this.axios.get(url);

      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getSalesPoints() {
    try {
      const url = `${this.baseURL}/api/v2/sectors`;
      const res = await this.axios.get(url);

      // Filter the data to include only sales points
      const salesPoints =
        res?.data?.data?.filter((sector) => sector.isSalesPoint === 1) || [];

      return salesPoints;
    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/sectors/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/sectors`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async update(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/sectors/${id}`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/sectors/${id}`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async updateStatus(id, status) {
    try {
      const payload = { status };
      const url = `${this.baseURL}/api/v2/sec/status/update/${id}`;
      const res = await this.axios.post(url, payload);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async options() {
    try {
      const list = await this.getAll();
      const optionList = (Array.isArray(list) ? list : []).map((item) => ({
        value: item?.id,
        // `Name (SectorCode)` — code comes from HRM/sync and is read-only.
        label: sectorLabel(item, item?.name ?? ""),
        code: sectorCodeOf(item),
      }));

      return optionList;
    } catch (err) {
      console.log(err);
    }
  }

  async getSecList() {
    try {
      const url = `${this.baseURL}/api/v2/getsectorlisturl`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getMealProviders() {
    try {
      const url = `${this.baseURL}/api/v2/getsectorlisturl?mealProvider=1`;
      const res = await this.axios.get(url);
      const list = res?.data?.data || [];

      // Meal-provider rows are sector rows that expose `messName` as the
      // display name — sometimes without any of the usual sector names. Prefer
      // the sector name so `sectorLabel` can append the read-only code, and
      // fall back to `messName` alone for messName-only rows.
      const optList = list?.map((item) => {
        const code = sectorCodeOf(item);
        const name =
          String(
            item?.name ?? item?.salesPointName ?? item?.sectorName ?? item?.label ?? ""
          ).trim() || String(item?.messName ?? "").trim();

        return {
          value: item?.id,
          label: sectorLabel({ name, sectorCode: code }, name),
          code,
        };
      });

      return optList;
    } catch (err) {
      throw err;
    }
  }

  async getSalesPointList() {
    try {
      const url = `${this.baseURL}/api/v2/get-sales-point`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }
  async getFarmList() {
    try {
      const url = `${this.baseURL}/api/v2/get-farm-list`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getSectorFilterList() {
    try {
      const url = `${this.baseURL}/api/v2/getSectorFilterList`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getFarmFilterList() {
    try {
      const url = `${this.baseURL}/api/v2/get-farm-filter`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getSalesPointFilterList() {
    try {
      const url = `${this.baseURL}/api/v2/get-sales-point-filter`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getSectorTypeFilterList() {
    try {
      const url = `${this.baseURL}/api/v2/get-sec-type-filter`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }
}

export default SectorService;
