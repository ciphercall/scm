import ServiceBase from "./ServiceBase";

class InventorySerialService extends ServiceBase {
  // Serial index page — server-paged: { items, meta, summary }
  async getAll(params = {}) {
    const url = `${this.baseURL}/api/v2/inventory-serials`;
    const res = await this.axios.get(url, { params });
    const body = res?.data || {};

    return {
      items: body?.data || [],
      meta: body?.meta || {},
      summary: body?.summary || {},
    };
  }

  async getOptions() {
    const url = `${this.baseURL}/api/v2/inventory-serials/options`;
    const res = await this.axios.get(url);

    return res?.data?.data || {};
  }

  async getOne(id) {
    const url = `${this.baseURL}/api/v2/inventory-serials/${id}`;
    const res = await this.axios.get(url);

    return res?.data?.data;
  }

  async create(payload) {
    const url = `${this.baseURL}/api/v2/inventory-serials`;
    const res = await this.axios.post(url, payload, this.multipartConfig);

    return res?.data?.data;
  }

  async update(id, payload) {
    const url = `${this.baseURL}/api/v2/inventory-serials/${id}`;
    const res = await this.axios.post(url, payload, this.multipartConfig);

    return res?.data;
  }

  async delete(id) {
    const url = `${this.baseURL}/api/v2/inventory-serials/${id}`;
    const res = await this.axios.delete(url);

    return res?.data;
  }

  /** Full lifecycle history of one serial (newest first). */
  async getTransactions(serialId) {
    const url = `${this.baseURL}/api/v2/inventory-serials/${serialId}/transactions`;
    const res = await this.axios.get(url);

    return res?.data?.data || [];
  }

  // Serial transaction page
  async getTransactionList(params = {}) {
    const url = `${this.baseURL}/api/v2/inventory-serial-transactions`;
    const res = await this.axios.get(url, { params });

    const body = res?.data || {};

    return {
      items: body?.data || [],
      meta: body?.meta || {},
      summary: body?.summary || {},
    };
  }

  async getTransaction(id) {
    const url = `${this.baseURL}/api/v2/inventory-serial-transactions/${id}`;
    const res = await this.axios.get(url);

    return res?.data?.data;
  }

  /**
   * In-stock serials of a product in a sector (for the Stock Issue form).
   * Returns [{ id, serial_no, batchId, sectorId, stockId }]
   */
  async getAvailable(params = {}) {
    const url = `${this.baseURL}/api/v2/inventory-serials/available`;
    const res = await this.axios.get(url, { params });

    return res?.data?.data || [];
  }

  /**
   * Serials currently HELD by an entity (vehicle, employee, ...) for a product.
   * Params: { productId, holderType, holderId }
   * Returns [{ id, serial_no, barcode_no, sectorId, stockId, batchId }]
   */
  async getHeld(params = {}) {
    const url = `${this.baseURL}/api/v2/inventory-serials/held`;
    const res = await this.axios.get(url, { params });

    return res?.data?.data || [];
  }

  // ---- Entity serial assignment workspace ------------------------------------

  /**
   * Serial-tracked products with entity-held stock in a sector.
   * Returns [{ productId, productName, productCode, lineCount, itemCount,
   *            serialisedCount, missingCount }]
   */
  async getAssignableProducts(params = {}) {
    const url = `${this.baseURL}/api/v2/inventory-serials/assignable-products`;
    const res = await this.axios.get(url, { params });

    return res?.data?.data || [];
  }

  /**
   * Assigned stock lines of one product in one sector, with serial progress.
   * Each line: { id, lineType, custodyType, holderId, holderName, batchNo, lotNo,
   *              uom, stockId, balanceQty, totalItems, serialsAssigned, serialsMissing,
   *              fullySerialised, fractional, assignedAt, sourceDocumentNo }
   */
  async getStockLines(params = {}) {
    const url = `${this.baseURL}/api/v2/inventory-serials/stock-lines`;
    const res = await this.axios.get(url, { params });

    return res?.data?.data || [];
  }

  /**
   * One stock line with its per-item slots.
   * Returns { line, items: [{ index, locked, source, serialId, serial_no,
   *            barcode_no, status }], summary }
   */
  async getStockLineItems(lineId, params = {}) {
    const url = `${this.baseURL}/api/v2/inventory-serials/stock-lines/${lineId}/items`;
    const res = await this.axios.get(url, { params });

    return res?.data?.data || {};
  }

  /**
   * Attach serial numbers (optional barcodes, index-aligned) to a line's items.
   * Payload: { lineType, serial_numbers: [...], barcodes: [...] }
   * Returns { assigned: [...], skipped: [...], summary }
   */
  async assignStockLine(lineId, payload) {
    const url = `${this.baseURL}/api/v2/inventory-serials/stock-lines/${lineId}/assign`;
    const res = await this.axios.post(url, payload);

    return res?.data;
  }

  /**
   * Check which serial numbers are already assigned and pick a free
   * variant for each one, without creating anything.
   * Payload: { serials, reserved, productId } — productId scopes the
   * check to the product's company (serial numbers are unique per
   * company, so the company must be derivable from the product).
   * Returns [{ submitted, assigned }]
   */
  async resolveDuplicates(serials, reserved = [], context = {}) {
    const url = `${this.baseURL}/api/v2/inventory-serials/resolve-duplicates`;
    const res = await this.axios.post(url, { serials, reserved, ...context });

    return res?.data?.data?.resolutions ?? [];
  }


  /**
 * Get serials currently held by an entity,
 * together with the product's serial-tracking flag.
 *
 * Params:
 * {
 *   productId: 143,
 *   holderType: "vehicle",
 *   holderId: 60
 * }
 */
async getHeldWithTracking(params = {}) {
  const url = `${this.baseURL}/api/v2/inventory-serials/held`;

  const response = await this.axios.get(url, { params });

  const body = response?.data || {};

  return {
    hasSerialTracking:
      body.hasSerialTracking === true ||
      body.hasSerialTracking === 1 ||
      body.hasSerialTracking === "1",

    matchingHolderCount:
      Number(body.matchingHolderCount ?? body.data?.length ?? 0),

    items: Array.isArray(body.data) ? body.data : [],
  };
}
}

export default InventorySerialService;