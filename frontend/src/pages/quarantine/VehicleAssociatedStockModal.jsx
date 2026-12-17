import React, { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import Modal from "@/components/ui/Modal";
import { ScmSearchableSelect } from "@/components/scm";
import CategoryService from "@/services/CategoryService";
import SubCategoryService from "@/services/SubCategoryService";
import ChildCategoryService from "@/services/ChildCategoryService";
import ProductService from "@/services/ProductService";
import StockService from "@/services/StockService";
import StockCustodyService from "@/services/StockCustodyService";

const categoryService = new CategoryService();
const subCategoryService = new SubCategoryService();
const childCategoryService = new ChildCategoryService();
const productService = new ProductService();
const stockService = new StockService();
const custodyService = new StockCustodyService();

function toOptions(rows, valueKey, labelKey) {
  return (Array.isArray(rows) ? rows : [])
    .map((row) => {
      const value = String(row?.[valueKey] ?? row?.value ?? row?.id ?? "");
      const label = String(row?.[labelKey] ?? row?.label ?? row?.name ?? value);
      return value ? { value, label, raw: row } : null;
    })
    .filter(Boolean);
}

export default function VehicleAssociatedStockModal({
  activeModal,
  onClose,
  scmVehicleId,
  sectorId,
  vehicleLabel,
  onAssigned,
}) {
  const [categories, setCategories] = useState([]);
  const [subCategories, setSubCategories] = useState([]);
  const [childCategories, setChildCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [stockLines, setStockLines] = useState([]);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    categoryId: "",
    subCategoryId: "",
    childCategoryId: "",
    productId: "",
    stockId: "",
    assignedQty: "",
  });

  const selectedStock = useMemo(
    () => stockLines.find((line) => String(line.id) === String(form.stockId)) || null,
    [form.stockId, stockLines],
  );

  useEffect(() => {
    if (!activeModal) {
      return;
    }

    setForm({
      categoryId: "",
      subCategoryId: "",
      childCategoryId: "",
      productId: "",
      stockId: "",
      assignedQty: "",
    });
    setSubCategories([]);
    setChildCategories([]);
    setProducts([]);
    setStockLines([]);

    async function loadCategories() {
      try {
        const rows = await categoryService.getSelector();
        setCategories(toOptions(rows, "id", "categoryName"));
      } catch {
        toast.error("Failed to load categories.");
      }
    }

    loadCategories();
  }, [activeModal]);

  useEffect(() => {
    async function loadSubCategories() {
      if (!form.categoryId) {
        setSubCategories([]);
        return;
      }
      try {
        const rows = await subCategoryService.getSelector({ categoryId: form.categoryId });
        setSubCategories(
          toOptions(rows, "id", "subCategoryName").length
            ? toOptions(rows, "id", "subCategoryName")
            : toOptions(rows, "value", "label"),
        );
      } catch {
        setSubCategories([]);
      }
    }
    loadSubCategories();
  }, [form.categoryId]);

  useEffect(() => {
    async function loadChildCategories() {
      if (!form.subCategoryId) {
        setChildCategories([]);
        return;
      }
      try {
        const rows = await childCategoryService.getSelector({
          subCategoryId: form.subCategoryId,
        });
        setChildCategories(
          toOptions(rows, "id", "childCategoryName").length
            ? toOptions(rows, "id", "childCategoryName")
            : toOptions(rows, "value", "label"),
        );
      } catch {
        setChildCategories([]);
      }
    }
    loadChildCategories();
  }, [form.subCategoryId]);

  useEffect(() => {
    async function loadProducts() {
      if (!form.categoryId && !form.subCategoryId && !form.childCategoryId) {
        setProducts([]);
        return;
      }
      try {
        const rows = await productService.getBySelection({
          categoryId: form.categoryId || undefined,
          subCategoryId: form.subCategoryId || undefined,
          childCategoryId: form.childCategoryId || undefined,
        });
        setProducts(
          (rows || []).map((row) => ({
            value: String(row.id),
            label: `${row.productName || row.name || "Product"}${row.productId ? ` (${row.productId})` : ""}`,
            raw: row,
          })),
        );
      } catch {
        setProducts([]);
      }
    }
    loadProducts();
  }, [form.categoryId, form.subCategoryId, form.childCategoryId]);

  useEffect(() => {
    async function loadStock() {
      if (!sectorId || !form.productId) {
        setStockLines([]);
        return;
      }
      try {
        const response = await stockService.getAll({
          sectorId,
          productId: form.productId,
          stockPool: "available",
          availablePoolOnly: true,
          limit: 100,
        });
        const lines = (response.items || []).filter(
          (line) => Number(line.availableQty || 0) > 0,
        );
        setStockLines(lines);
        if (lines.length === 1) {
          setForm((current) => ({
            ...current,
            stockId: String(lines[0].id),
            assignedQty: String(lines[0].availableQty || 1),
          }));
        }
      } catch {
        setStockLines([]);
      }
    }
    loadStock();
  }, [sectorId, form.productId]);

  useEffect(() => {
    if (!selectedStock) {
      return;
    }
    setForm((current) => ({
      ...current,
      assignedQty:
        current.assignedQty ||
        String(selectedStock.availableQty > 0 ? selectedStock.availableQty : 1),
    }));
  }, [selectedStock?.id]);

  async function handleAssign() {
    if (!scmVehicleId) {
      toast.error("SCM vehicle is missing. Re-select the transport vehicle.");
      return;
    }
    if (!form.stockId || !selectedStock) {
      toast.error("Select a product with available stock.");
      return;
    }
    const qty = Number(form.assignedQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error("Enter a valid assignment quantity.");
      return;
    }
    if (qty > Number(selectedStock.availableQty || 0) + 0.0001) {
      toast.error("Quantity exceeds available stock.");
      return;
    }

    setSaving(true);
    try {
      await custodyService.assign({
        custodyType: "vehicle",
        custodyHolderId: Number(scmVehicleId),
        stockId: Number(form.stockId),
        assignedQty: qty,
        remarks: "Linked from quarantine transport vehicle intake",
      });
      toast.success("Vehicle stock custody assigned.");
      onAssigned?.();
      onClose?.();
    } catch (error) {
      toast.error(custodyService.getErrorMessage(error, "Unable to assign vehicle stock."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      activeModal={activeModal}
      onClose={onClose}
      title="Update vehicle associated stock"
      className="max-w-2xl"
      centered
      labelClass="hidden"
      themeClass="bg-slate-900 dark:bg-slate-800 dark:border-b dark:border-slate-700"
      footerContent={
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="btn btn-outline-dark"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-dark"
            onClick={handleAssign}
            disabled={saving}
          >
            {saving ? "Saving..." : "Assign to vehicle"}
          </button>
        </div>
      }
    >
      <div className="space-y-4 text-left">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          No open stock custody was found for{" "}
          <span className="font-semibold text-slate-900 dark:text-white">
            {vehicleLabel || "this vehicle"}
          </span>
          . Select category hierarchy and product, then assign available stock from the origin
          sector.
        </p>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Category *
            <div className="mt-1">
              <ScmSearchableSelect
                value={form.categoryId}
                onChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    categoryId: value,
                    subCategoryId: "",
                    childCategoryId: "",
                    productId: "",
                    stockId: "",
                    assignedQty: "",
                  }))
                }
                options={categories}
                placeholder="Select category"
              />
            </div>
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Subcategory *
            <div className="mt-1">
              <ScmSearchableSelect
                value={form.subCategoryId}
                onChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    subCategoryId: value,
                    childCategoryId: "",
                    productId: "",
                    stockId: "",
                    assignedQty: "",
                  }))
                }
                options={subCategories}
                placeholder="Select subcategory"
                isDisabled={!form.categoryId}
              />
            </div>
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Child category *
            <div className="mt-1">
              <ScmSearchableSelect
                value={form.childCategoryId}
                onChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    childCategoryId: value,
                    productId: "",
                    stockId: "",
                    assignedQty: "",
                  }))
                }
                options={childCategories}
                placeholder="Select child category"
                isDisabled={!form.subCategoryId}
              />
            </div>
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Product *
            <div className="mt-1">
              <ScmSearchableSelect
                value={form.productId}
                onChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    productId: value,
                    stockId: "",
                    assignedQty: "",
                  }))
                }
                options={products}
                placeholder="Select product"
                isDisabled={!form.childCategoryId && !form.subCategoryId}
              />
            </div>
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300 md:col-span-2">
            Available stock line *
            <select
              value={form.stockId}
              onChange={(event) =>
                setForm((current) => ({ ...current, stockId: event.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
              disabled={!form.productId || stockLines.length === 0}
            >
              <option value="">
                {!form.productId
                  ? "Select a product first"
                  : stockLines.length === 0
                    ? "No available stock in origin sector"
                    : "Select stock line"}
              </option>
              {stockLines.map((line) => (
                <option key={line.id} value={String(line.id)}>
                  {line.productName || "Product"} | Batch {line.batchNo || "n/a"} | Avail{" "}
                  {line.availableQty}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Assign quantity *
            <input
              type="number"
              min="0.0001"
              step="any"
              value={form.assignedQty}
              onChange={(event) =>
                setForm((current) => ({ ...current, assignedQty: event.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
            />
          </label>
        </div>
      </div>
    </Modal>
  );
}
