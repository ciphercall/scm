import ServiceBase from "./ServiceBase";
import StockService from "./StockService";
import StockLedgerService from "./StockLedgerService";

/**
 * Manual Inventory → Stock Adjustments (immediate adjust via StockService).
 * Distinct from StockAdjustmentService (cycle-count / count-adjustments).
 */
class StockAdjustmentManualService extends ServiceBase {
  constructor() {
    super();
    this.stockService = new StockService();
    this.ledgerService = new StockLedgerService();
  }

  /**
   * @param {object} params
   * @param {boolean} [params.adjustedOnly] - When true, restrict results to
   *   stock rows that have at least one manual adjustment ledger entry
   *   (transaction_type in adjustment_in/adjustment_out). Requires backend
   *   support on GET /api/v2/stock for an `adjustedOnly` query flag that
   *   applies a whereHas(ledgerEntries, transactionType in [...]) scope —
   *   the transaction types must match getAdjustmentHistory() below.
   */
  async searchStocks(params = {}) {
    return this.stockService.getAll({
      per_page: params.per_page ?? 30,
      page: params.page ?? 1,
      search: params.search || undefined,
      sectorId: params.sectorId || undefined,
      productId: params.productId || undefined,
      stockCondition: params.stockCondition || undefined,
      stockPool: params.stockPool || undefined,
      adjustedOnly: params.adjustedOnly || undefined,
    });
  }

  async getStock(id) {
    return this.stockService.getOne(id);
  }

  /**
   * @param {number|string} stockId
   * @param {{ quantity: number, remarks: string, unitCost?: number, referenceNo?: string, transactionDate?: string, uomId?: number }} payload
   */
  async adjust(stockId, payload = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/stock/${stockId}/adjust`,
      payload,
    );
    return this.stockService.normalizeRecord(this.unwrapData(response));
  }

    /**
   * Adjustment ledger for one specific stock row (expand-row history).
   * @param {number|string} stockId
   */
  async getStockHistory(stockId, params = {}) {
    return this.getAdjustmentHistory({
      ...params,
      stockId,
      per_page: params.per_page ?? 25,
      page: params.page ?? 1,
    });
  }

  /**
   * Create a new stock row (manual intake) for a product that has no existing
   * stock record in the given sector, e.g. { productId, sectorId, quantity,
   * unitCost?, uomId?, stockCondition?, stockPool?, batchNo?, lotNo?, remarks }.
   */
  async createStock(payload = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/stock/stock-create`, payload);
    return this.stockService.normalizeRecord(this.unwrapData(response));
  }

  async getAdjustmentHistory(params = {}) {
    return this.ledgerService.getAll({
      ...params,
      transactionTypes: params.transactionTypes || "adjustment_in,adjustment_out",
      per_page: params.per_page ?? 20,
      page: params.page ?? 1,
    });
  }
}

export default StockAdjustmentManualService;