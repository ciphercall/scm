import ServiceBase from "./ServiceBase";

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeDate(value) {
  return value ? String(value).slice(0, 10) : "";
}

function pickVendorName(vendor = {}) {
  return vendor?.display_name || vendor?.legal_name || vendor?.tradeName || vendor?.vendor_code || vendor?.name || "-";
}

function pickProductName(product = {}) {
  return product?.productName || product?.name || product?.productCode || product?.sku || "-";
}

function factorLabel(value = "") {
  return String(value)
    .replace(/[_-]+/g, " ")
    .trim()
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function comparableId(value) {
  return value === null || typeof value === "undefined" || value === "" ? null : String(value);
}

class VendorProductScoringService extends ServiceBase {
  normalizeFactor(record = {}) {
    const factor = record?.factor || {};
    const factorCode = factor?.factorCode || factor?.factor_code || record?.factorCode || record?.factor_code || record?.code || record?.name || "unknown_factor";

    return {
      id: record?.id || null,
      factorId: record?.factorId || record?.factor_id || factor?.id || null,
      code: factorCode,
      name: factor?.factorName || factor?.factor_name || record?.factorName || record?.factor_name || record?.name || factorLabel(factorCode),
      score: toNumber(record?.scoreValue ?? record?.score_value ?? record?.score, 0),
      rawValue: toNumber(record?.rawValue ?? record?.raw_value, 0),
      weight: toNumber(factor?.weightPercent ?? factor?.weight_percent ?? record?.weightPercent ?? record?.weight_percent ?? record?.weight, 0),
      note: record?.calculationNote || record?.calculation_note || record?.note || "",
    };
  }

  normalizeScorecard(record = {}) {
    return {
      id: record?.id || null,
      companyId: record?.companyId || record?.company_id || null,
      vendorId: record?.vendorId || record?.vendor_id || record?.vendor?.id || null,
      vendorName: record?.vendorName || pickVendorName(record?.vendor),
      productId: record?.productId || record?.product_id || record?.product?.id || null,
      productName: record?.productName || pickProductName(record?.product),
      brandName: record?.brandName || record?.productBrand || record?.brand || record?.product?.brand || "",
      scorecardNo: record?.scorecardNo || record?.scorecard_no || "",
      reviewCycleId: record?.reviewCycleId || record?.review_cycle_id || record?.reviewCycle?.id || null,
      totalScore: toNumber(record?.totalScore ?? record?.total_score, 0),
      maxScore: toNumber(record?.maxScore ?? record?.max_score, 100),
      scoreDate: normalizeDate(record?.scoreDate || record?.score_date),
      status: record?.status || "unknown",
      factors: this.normalizeList(record?.factorScores || record?.factor_scores || record?.factors).map((entry) => this.normalizeFactor(entry)),
      createdAt: record?.createdAt || record?.created_at || "",
      updatedAt: record?.updatedAt || record?.updated_at || "",
    };
  }

  normalizeScorecards(records = []) {
    return this.normalizeList(records).map((entry) => this.normalizeScorecard(entry));
  }

  normalizeScope(records = []) {
    return this.normalizeList(records).map((entry) => ({
      companyId: entry?.companyId || entry?.company_id || null,
      vendorId: entry?.vendorId || entry?.vendor_id || null,
      vendorName: entry?.vendorName || pickVendorName(entry?.vendor),
      productId: entry?.productId || entry?.product_id || null,
      productName: entry?.productName || pickProductName(entry?.product),
      brandName: entry?.brandName || entry?.productBrand || entry?.brand || entry?.product?.brand || "",
    }));
  }

  latestScorecards(records = []) {
    const latest = new Map();

    this.normalizeScorecards(records).forEach((entry) => {
      const key = `${entry.vendorId}-${entry.productId}`;
      const current = latest.get(key);
      const currentStamp = `${current?.scoreDate || ""}-${current?.id || 0}`;
      const nextStamp = `${entry.scoreDate || ""}-${entry.id || 0}`;

      if (!current || nextStamp > currentStamp) {
        latest.set(key, entry);
      }
    });

    return Array.from(latest.values());
  }

  historyFor(records = [], vendorId, productId) {
    const normalizedVendorId = comparableId(vendorId);
    const normalizedProductId = comparableId(productId);

    return this.normalizeScorecards(records)
      .filter((entry) => comparableId(entry.vendorId) === normalizedVendorId && comparableId(entry.productId) === normalizedProductId)
      .sort((left, right) => {
        const leftStamp = `${left.scoreDate || ""}-${left.id || 0}`;
        const rightStamp = `${right.scoreDate || ""}-${right.id || 0}`;
        return leftStamp < rightStamp ? 1 : -1;
      });
  }

  async getAll(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/vendor-scorecards${this.buildQuery(params)}`);
    return this.normalizeScorecards(this.unwrapData(response));
  }

  async getSummary(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/vendor-scorecards/summary${this.buildQuery(params)}`);
    return this.normalizeScorecards(this.unwrapData(response));
  }

  async getScope(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/vendor-scorecards/scope${this.buildQuery(params)}`);
    return this.normalizeScope(this.unwrapData(response));
  }

  async getByProduct(productId, params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/vendor-scorecards/product/${productId}${this.buildQuery(params)}`);
    return this.normalizeScorecards(this.unwrapData(response));
  }

  async getByVendor(vendorId, params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/vendor-scorecards/vendor/${vendorId}${this.buildQuery(params)}`);
    return this.normalizeScorecards(this.unwrapData(response));
  }

  async getScorecard(vendorId, productId, params = {}) {
    const scorecards = await this.getAll({ ...params, vendorId, productId, withFactors: 1 });
    return this.historyFor(scorecards, vendorId, productId)[0] || null;
  }

  async getScoreHistory(vendorId, productId, params = {}) {
    const scorecards = await this.getAll({ ...params, vendorId, productId, withFactors: 1 });
    return this.historyFor(scorecards, vendorId, productId);
  }

  async recalculateScorecards(vendorId, productId, companyId) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/vendor-scorecards/recalculate`, {
      vendorId,
      productId,
      companyId,
    });

    return {
      items: this.normalizeScorecards(this.unwrapData(response)),
      queued: Boolean(response?.data?.queued),
      message: response?.data?.message || "",
    };
  }

  async refreshScorecard(vendorId, productId, companyId) {
    const refreshed = await this.recalculateScorecards(vendorId, productId, companyId);

    return {
      item: refreshed.items[0] || null,
      items: refreshed.items,
      queued: refreshed.queued,
      message: refreshed.message,
    };
  }
}

export default VendorProductScoringService;