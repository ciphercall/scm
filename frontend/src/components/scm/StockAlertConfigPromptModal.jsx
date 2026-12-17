import React, { useCallback, useState } from "react";
import { toast } from "react-toastify";
import { ScmSearchableSelect } from "@/components/scm";
import StockAlertConfigurationService from "@/services/StockAlertConfigurationService";

const service = new StockAlertConfigurationService();

const LABEL_CLASS =
  "block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100";
const INPUT_CLASS =
  "h-[38px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white";

/**
 * Imperative gate: check missing sector+product alert configs, then
 * sequentially confirm + optionally configure before continuing.
 */
export function useStockAlertConfigGate() {
  const [session, setSession] = useState(null);

  const closeSession = useCallback((resolver) => {
    setSession(null);
    resolver?.();
  }, []);

  const promptMissingConfigs = useCallback(
    async ({
      sectorId,
      companyId,
      products = [],
      sectorLabel = "",
    } = {}) => {
      const normalizedSectorId = Number(sectorId);
      if (!normalizedSectorId) {
        return;
      }

      const productList = (products || [])
        .map((entry) => ({
          id: Number(entry?.id ?? entry?.productId),
          name:
            entry?.name ||
            entry?.productName ||
            entry?.label ||
            `Product #${entry?.id ?? entry?.productId}`,
        }))
        .filter((entry) => entry.id);

      const uniqueById = new Map();
      productList.forEach((entry) => {
        if (!uniqueById.has(entry.id)) {
          uniqueById.set(entry.id, entry);
        }
      });
      const uniqueProducts = Array.from(uniqueById.values());
      if (!uniqueProducts.length) {
        return;
      }

      let checkResult;
      try {
        checkResult = await service.check({
          sectorId: normalizedSectorId,
          productIds: uniqueProducts.map((entry) => entry.id),
        });
      } catch (error) {
        // Never block GRN/transfer on check failure.
        toast.warn(
          service.getErrorMessage(
            error,
            "Could not verify stock alert configuration. Continuing without prompting.",
          ),
        );
        return;
      }

      const missingIds = checkResult?.missing || [];
      if (!missingIds.length) {
        return;
      }

      for (const productId of missingIds) {
        const product = uniqueProducts.find((entry) => entry.id === productId) || {
          id: productId,
          name: `Product #${productId}`,
        };

        await new Promise((resolve) => {
          setSession({
            step: "confirm",
            sectorId: normalizedSectorId,
            sectorLabel,
            companyId: companyId ? Number(companyId) : null,
            productId: product.id,
            productName: product.name,
            resolve,
            form: {
              minQty: "",
              maxQty: "",
              isActive: true,
            },
            saving: false,
          });
        });
      }
    },
    [],
  );

  const handleSkip = () => {
    if (!session) return;
    const { resolve } = session;
    closeSession(resolve);
  };

  const handleWantConfigure = () => {
    setSession((current) =>
      current ? { ...current, step: "form" } : current,
    );
  };

  const updateFormField = (field, value) => {
    setSession((current) =>
      current
        ? { ...current, form: { ...current.form, [field]: value } }
        : current,
    );
  };

  const handleSave = async () => {
    if (!session) return;

    const { sectorId, companyId, productId, form, resolve } = session;
    if (!companyId) {
      toast.error("Company is required to save the alert configuration.");
      return;
    }

    setSession((current) => (current ? { ...current, saving: true } : current));

    try {
      await service.create({
        companyId: Number(companyId),
        sectorId: Number(sectorId),
        productId: Number(productId),
        minQty: form.minQty === "" ? null : Number(form.minQty),
        maxQty: form.maxQty === "" ? null : Number(form.maxQty),
        isActive: Boolean(form.isActive),
      });
      toast.success("Stock alert configuration saved.");
      closeSession(resolve);
    } catch (error) {
      toast.error(
        service.getErrorMessage(error, "Failed to save stock alert configuration."),
      );
      setSession((current) =>
        current ? { ...current, saving: false } : current,
      );
    }
  };

  const modal = session ? (
    <StockAlertConfigPromptModal
      session={session}
      onSkip={handleSkip}
      onWantConfigure={handleWantConfigure}
      onChangeField={updateFormField}
      onSave={handleSave}
    />
  ) : null;

  return { promptMissingConfigs, modal };
}

function StockAlertConfigPromptModal({
  session,
  onSkip,
  onWantConfigure,
  onChangeField,
  onSave,
}) {
  const {
    step,
    productName,
    sectorLabel,
    sectorId,
    form,
    saving,
  } = session;

  return (
    <div className="fixed inset-0 z-[120000] flex items-center justify-center bg-slate-950/50 p-4">
      <div className="w-full max-w-lg rounded-[28px] border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-950">
        {step === "confirm" ? (
          <>
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
              Stock alert not configured
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Alert for this product is not configured
              {productName ? (
                <>
                  {" "}
                  (<span className="font-medium">{productName}</span>
                  {sectorLabel ? (
                    <>
                      {" "}
                      in <span className="font-medium">{sectorLabel}</span>
                    </>
                  ) : null}
                  )
                </>
              ) : null}
              . Do you want to set it now?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                onClick={onSkip}
              >
                Not now
              </button>
              <button
                type="button"
                className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                onClick={onWantConfigure}
              >
                Set it now
              </button>
            </div>
          </>
        ) : (
          <>
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
              Configure stock alert
            </h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {productName}
              {sectorLabel ? ` · ${sectorLabel}` : ""}
            </p>

            <div className="mt-4 grid gap-3">
              <div>
                <label className={LABEL_CLASS}>Sector</label>
                <ScmSearchableSelect
                  value={String(sectorId)}
                  options={[
                    {
                      value: String(sectorId),
                      label: sectorLabel || `Sector #${sectorId}`,
                    },
                  ]}
                  isDisabled
                  isClearable={false}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Min Qty</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  className={INPUT_CLASS}
                  value={form.minQty}
                  onChange={(event) => onChangeField("minQty", event.target.value)}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Max Qty</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  className={INPUT_CLASS}
                  value={form.maxQty}
                  onChange={(event) => onChangeField("maxQty", event.target.value)}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Status</label>
                <select
                  className={INPUT_CLASS}
                  value={form.isActive ? "active" : "inactive"}
                  onChange={(event) =>
                    onChangeField("isActive", event.target.value === "active")
                  }
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                onClick={onSkip}
                disabled={saving}
              >
                Skip
              </button>
              <button
                type="button"
                className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                onClick={onSave}
                disabled={saving}
              >
                {saving ? "Saving…" : "Save configuration"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default StockAlertConfigPromptModal;
