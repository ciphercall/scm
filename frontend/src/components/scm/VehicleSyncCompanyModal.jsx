import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import Alert from "@/components/ui/Alert";
import ScmSearchableSelect from "@/components/scm/ScmSearchableSelect";
import VehicleService from "@/services/VehicleService";

const service = new VehicleService();

function toPositiveNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function toCompanyOption(company) {
  const id = toPositiveNumber(company?.id ?? company?.companyId ?? company?.value);
  if (!id) {
    return null;
  }

  const label =
    company?.nameEn ||
    company?.nameBn ||
    company?.label ||
    `Company #${id}`;

  return {
    value: String(id),
    label: String(label),
    raw: company,
  };
}

function normalizeCompanies(rows) {
  const seen = new Set();

  return (Array.isArray(rows) ? rows : [])
    .map(toCompanyOption)
    .filter((option) => {
      if (!option || seen.has(option.value)) {
        return false;
      }
      seen.add(option.value);
      return true;
    });
}

export function VehicleSyncCompanyModal({
  open = false,
  onClose,
  currentCompanyId,
  onConfirm,
  onCompaniesLoaded,
}) {
  const [companies, setCompanies] = useState([]);
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const requestIdRef = useRef(0);
  const mountedRef = useRef(true);
  const activeRef = useRef(open);
  const onCompaniesLoadedRef = useRef(onCompaniesLoaded);
  const savingRef = useRef(false);

  useEffect(() => {
    onCompaniesLoadedRef.current = onCompaniesLoaded;
  }, [onCompaniesLoaded]);

  useEffect(() => {
    activeRef.current = Boolean(open);
  }, [open]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    savingRef.current = saving;
  }, [saving]);

  useEffect(() => {
    if (!open) {
      // Invalidate any in-flight load so late responses are ignored.
      requestIdRef.current += 1;
      return undefined;
    }

    requestIdRef.current += 1;
    const requestId = requestIdRef.current;

    setCompanies([]);
    setSelected("");
    setError("");
    setSaving(false);
    savingRef.current = false;
    setLoading(true);

    const isFresh = () =>
      mountedRef.current && activeRef.current && requestId === requestIdRef.current;

    (async () => {
      try {
        const rows = await service.getSyncCompanies();
        if (!isFresh()) {
          return;
        }

        const options = normalizeCompanies(rows);
        const currentId = toPositiveNumber(currentCompanyId);
        const preselected =
          (currentId &&
            options.find((option) => Number(option.value) === currentId)?.value) ||
          (options.length === 1 ? options[0].value : "");

        setCompanies(options);
        setSelected(preselected || "");

        try {
          onCompaniesLoadedRef.current?.(options);
        } catch (callbackError) {
          console.error("VehicleSyncCompanyModal onCompaniesLoaded failed:", callbackError);
        }
      } catch (loadError) {
        if (!isFresh()) {
          return;
        }
        console.error("Failed to load vehicle sync companies:", loadError);
        setError(
          service.getErrorMessage(
            loadError,
            "Unable to load the companies available for vehicle sync.",
          ),
        );
      } finally {
        if (isFresh()) {
          setLoading(false);
        }
      }
    })();

    return () => {
      requestIdRef.current += 1;
    };
  }, [open, currentCompanyId]);

  const selectedOption = useMemo(
    () => companies.find((option) => option.value === selected) || null,
    [companies, selected],
  );

  const canSubmit = Boolean(
    !loading && !saving && selectedOption && companies.length > 0,
  );

  const handleClose = useCallback(() => {
    if (saving) {
      // The request must settle first; the modal stays open.
      return;
    }

    setError("");
    onClose?.();
  }, [onClose, saving]);

  const handleChange = useCallback((value) => {
    setSelected(value ? String(value) : "");
    setError("");
  }, []);

  const handleSubmit = useCallback(async () => {
    if (saving) {
      return;
    }

    const option = companies.find((entry) => entry.value === selected) || null;
    const companyId = toPositiveNumber(option?.value);

    if (!option || !companyId) {
      setError("Select a company to continue.");
      return;
    }

    setSaving(true);
    savingRef.current = true;
    setError("");

    try {
      const result = await service.setSyncCompany(companyId);
      const responseCompany = result?.company || {};

      const confirmed = {
        id: toPositiveNumber(responseCompany?.id) || companyId,
        label:
          responseCompany?.label ||
          responseCompany?.nameEn ||
          responseCompany?.nameBn ||
          option.label,
        defaultCompanyId: toPositiveNumber(result?.defaultCompanyId) || companyId,
      };

      try {
        await onConfirm?.(confirmed);
      } catch (callbackError) {
        console.error("VehicleSyncCompanyModal onConfirm failed:", callbackError);
      }

      if (mountedRef.current) {
        setSaving(false);
        savingRef.current = false;
        onClose?.();
      }
    } catch (saveError) {
      console.error("Failed to set the vehicle sync company:", saveError);
      if (mountedRef.current) {
        setSaving(false);
        savingRef.current = false;
        setError(
          service.getErrorMessage(
            saveError,
            "Unable to save the vehicle sync company. Please try again.",
          ),
        );
      }
    }
  }, [companies, onClose, onConfirm, saving, selected]);

  return (
    <Modal
      activeModal={open}
      onClose={handleClose}
      title="Choose company for vehicle sync"
      className="max-w-lg"
      centered
      labelClass="hidden"
      themeClass="bg-slate-900 dark:bg-slate-800 dark:border-b dark:border-slate-700"
      footerContent={
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            text="Cancel"
            className="btn-outline-dark text-sm"
            onClick={handleClose}
            disabled={saving}
          />
          <Button
            type="button"
            text="Save & sync"
            className="btn-primary text-sm"
            onClick={handleSubmit}
            isLoading={saving}
            disabled={!canSubmit}
          />
        </div>
      }
    >
      <div className="space-y-4 text-left">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Vehicle sync needs a company. Pick the company whose transport vehicles
          should be imported — it becomes your default for future syncs.
        </p>

        {error ? <Alert label={error} className="alert-danger my-2" /> : null}

        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
          Company
          <div className="mt-1">
            <ScmSearchableSelect
              value={selected}
              onChange={handleChange}
              options={companies}
              placeholder={loading ? "Loading companies..." : "Select company"}
              isDisabled={loading || saving || companies.length === 0}
              isClearable={false}
            />
          </div>
        </label>

        {!loading && !error && companies.length === 0 ? (
          <p className="text-sm text-amber-700 dark:text-amber-300">
            No company is linked to your account. Ask an administrator to assign a
            company or sector.
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

export default VehicleSyncCompanyModal;
