import React, { useEffect, useState } from "react";
import Modal from "@/components/ui/Modal";
import Textinput from "@/components/ui/Textinput";
import Textarea from "@/components/ui/Textarea";
import Flatpickr from "react-flatpickr";
import { SearchableSelect } from "@/components/ui/FromField";
import { toast } from "react-toastify";
import FlockService from "@/services/FlockService";
import SectorService, { sectorCodeOf, sectorLabel } from "@/services/SectorService";

const flockService = new FlockService();
const sectorService = new SectorService();

const FLOCK_TYPE_OPTIONS = [
  { value: "1", label: "Broiler" },
  { value: "2", label: "Layer" },
  { value: "3", label: "Sonali" },
  { value: "4", label: "Broiler Breeder" },
  { value: "5", label: "Layer Breeder" },
  { value: "6", label: "Sonali Breeder" },
  { value: "7", label: "Deshi / Native Chicken" },
  { value: "8", label: "Colored Broiler" },
  { value: "9", label: "Cockerel" },
  { value: "10", label: "Meat Duck" },
  { value: "11", label: "Layer Duck" },
  { value: "12", label: "Duck Breeder" },
  { value: "13", label: "Meat Quail" },
  { value: "14", label: "Layer Quail" },
  { value: "99", label: "Other" },
];

const CHICKS_TYPE_OPTIONS = [
  { value: "1", label: "Chicken" },
  { value: "2", label: "Duck" },
  { value: "3", label: "Quail" },
  { value: "4", label: "Turkey" },
  { value: "5", label: "Goose" },
  { value: "6", label: "Other" },
];

const BREED_OPTIONS = [
  { value: "1", label: "Cobb 500" },
  { value: "2", label: "Ross 308" },
  { value: "3", label: "EP" },
  { value: "4", label: "Dekalb White" },
  { value: "5", label: "Dekalb Brown" },
  { value: "6", label: "Shaver Brown" },
  { value: "7", label: "Lohmann Brown" },
  { value: "8", label: "Sasso" },
];

const ORIGIN_OPTIONS = [
  { value: "BD", label: "Bangladesh" },
  { value: "IN", label: "India" },
  { value: "CN", label: "China" },
  { value: "NL", label: "Netherlands" },
  { value: "US", label: "United States" },
  { value: "UK", label: "United Kingdom" },
  { value: "FR", label: "France" },
  { value: "DE", label: "Germany" },
  { value: "BE", label: "Belgium" },
  { value: "TH", label: "Thailand" },
  { value: "MY", label: "Malaysia" },
  { value: "ID", label: "Indonesia" },
  { value: "PH", label: "Philippines" },
  { value: "BR", label: "Brazil" },
  { value: "TR", label: "Turkey" },
  { value: "OTHER", label: "Other" },
];

const SOURCE_TYPE_OPTIONS = [
  { value: "1", label: "Own Hatchery" },
  { value: "2", label: "Own Farm" },
  { value: "3", label: "Local Hatchery" },
  { value: "4", label: "Local Supplier" },
  { value: "5", label: "Contract Hatchery" },
  { value: "6", label: "Purchased" },
  { value: "7", label: "Imported" },
  { value: "8", label: "Transferred from Another Farm" },
  { value: "9", label: "Internal Transfer" },
  { value: "99", label: "Other" },
];

const EMPTY_FORM = {
  flockName: "",
  sectorId: "",
  flockType: "",
  breed: "",
  origin: "",
  startDate: "",
  male: "",
  female: "",
  priceM: "",
  priceF: "",
  chicksType: "",
  others: "",
  note: "",
};

/**
 * Create/Edit modal for a Flock.
 * Pass `flock` (a FlockResource-shaped object) to edit; omit/null to create.
 *
 * NOTE: Textinput/Textarea call register(name) internally whenever a `name`
 * prop is passed (react-hook-form style). This form uses plain local state
 * instead, so `name` is deliberately omitted on every field and onChange is
 * wired per-field — same pattern as SecretCodeCell in ProductIndex.jsx.
 */
export default function FlockFormModal({ activeModal, flock, onClose, onSaved }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [sectorOptions, setSectorOptions] = useState([]);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const isEdit = Boolean(flock?.id);

  useEffect(() => {
    if (!activeModal) return;

    // `Name (SectorCode)` — the code is HRM-assigned and read-only.
    sectorService
      .getSelector()
      .then((list) => {
        const rows = Array.isArray(list?.data)
          ? list.data
          : Array.isArray(list)
          ? list
          : [];
        const approvedSectors = rows.filter(
          (s) => String(s.status || "").toLowerCase() === "approved"
        );
        setSectorOptions(
          approvedSectors.map((s) => ({
            value: String(s.id ?? s.value),
            label: sectorLabel(s, s.name ?? s.label ?? ""),
            code: sectorCodeOf(s),
          }))
        );
      })
      .catch(() => toast.error("Failed to load sectors"));
    setErrors({});
    if (isEdit) {
      setForm({
        flockName: flock.flockName || "",
        sectorId: flock.sector?.id ? String(flock.sector.id) : "",
        flockType: flock.flockType || "",
        breed: flock.breed || "",
        origin: flock.origin || "",
        startDate: flock.flockStartDate || "",
        male: flock.male ?? "",
        female: flock.female ?? "",
        priceM: flock.priceM ?? "",
        priceF: flock.priceF ?? "",
        chicksType: flock.chicksType || "",
        others: flock.others || "",
        note: flock.note || "",
      });
    } else {
      setForm(EMPTY_FORM);
    }
  }, [activeModal, flock]);

  const setField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSelectChange = (field) => (e) => {
    // SearchableSelect emits either a raw value or { target: { value } }
    const value = e?.target ? e.target.value : e;
    setField(field, value);
  };

  const handleDateChange = ([date]) => {
    if (!date) {
      setField("startDate", "");
      return;
    }
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    setField("startDate", `${yyyy}-${mm}-${dd}`);
  };

  const validate = () => {
    const next = {};
    if (!form.flockName.trim()) next.flockName = { message: "Flock name is required" };
    if (!form.sectorId) next.sectorId = "Sector is required";
    if (!form.startDate) next.startDate = "Start date is required";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleClose = () => {
    if (saving) return;
    setForm(EMPTY_FORM);
    setErrors({});
    onClose?.();
  };

  const handleSubmit = async () => {
    if (!validate()) return;

    const payload = {
      ...form,
      male: form.male === "" ? null : Number(form.male),
      female: form.female === "" ? null : Number(form.female),
      priceM: form.priceM === "" ? null : Number(form.priceM),
      priceF: form.priceF === "" ? null : Number(form.priceF),
    };

    setSaving(true);
    try {
      if (isEdit) {
        await flockService.updateFlock(flock.id, payload);
        toast.success("Flock updated successfully");
      } else {
        await flockService.createFlock(payload);
        toast.success("Flock created successfully");
      }
      onSaved?.();
      handleClose();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save flock");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={isEdit ? "Edit Flock" : "Add Flock"}
      activeModal={activeModal}
      onClose={handleClose}
      centered
      footerContent={
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="btn btn-outline-dark"
            onClick={handleClose}
            disabled={saving}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSubmit}
            disabled={saving}
          >
            {saving ? "Saving..." : isEdit ? "Save Changes" : "Create Flock"}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <Textinput
          label="Flock Name"
          placeholder="e.g. Layer Batch A"
          value={form.flockName}
          onChange={(e) => setField("flockName", e.target.value)}
          error={errors.flockName}
        />

        <div>
          <label className="form-label">Sector</label>
          <SearchableSelect
            options={sectorOptions}
            value={form.sectorId}
            onChange={handleSelectChange("sectorId")}
            placeholder="Select sector"
            isSearchable
            isClearable={false}
            menuPortalZIndex={100000}
          />
          {errors.sectorId ? (
            <div className="mt-1 text-xs text-red-500">{errors.sectorId}</div>
          ) : null}
        </div>

        <div>
          <label className="form-label">Flock Type</label>
          <SearchableSelect
            options={FLOCK_TYPE_OPTIONS}
            value={form.flockType}
            onChange={handleSelectChange("flockType")}
            placeholder="Select flock type"
            isSearchable
            isClearable
            menuPortalZIndex={100000}
          />
        </div>

        {/* Breed */}
        <div>
          <label className="form-label">Breed</label>
          <SearchableSelect
            options={BREED_OPTIONS}
            value={form.breed}
            onChange={handleSelectChange("breed")}
            placeholder="Select breed"
            isSearchable
            isClearable
            menuPortalZIndex={100000}
          />
        </div>

        {/* Origin */}
        <div>
          <label className="form-label">Origin</label>
          <SearchableSelect
            options={ORIGIN_OPTIONS}
            value={form.origin}
            onChange={handleSelectChange("origin")}
            placeholder="Select origin"
            isSearchable
            isClearable
            menuPortalZIndex={100000}
          />
        </div>

        <div>
          <label className="form-label">Start Date</label>
          <Flatpickr
            className="form-control"
            value={form.startDate ? [form.startDate] : []}
            onChange={handleDateChange}
            options={{ dateFormat: "Y-m-d", maxDate: "today" }}
            placeholder="Select start date"
          />
          {errors.startDate ? (
            <div className="mt-1 text-xs text-red-500">{errors.startDate}</div>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Textinput
            label="Male Count"
            type="number"
            min="0"
            placeholder="0"
            value={form.male}
            onChange={(e) => setField("male", e.target.value)}
          />
          <Textinput
            label="Female Count"
            type="number"
            min="0"
            placeholder="0"
            value={form.female}
            onChange={(e) => setField("female", e.target.value)}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Textinput
            label="Male Price"
            type="number"
            min="0"
            step="0.01"
            placeholder="0.00"
            value={form.priceM}
            onChange={(e) => setField("priceM", e.target.value)}
          />
          <Textinput
            label="Female Price"
            type="number"
            min="0"
            step="0.01"
            placeholder="0.00"
            value={form.priceF}
            onChange={(e) => setField("priceF", e.target.value)}
          />
        </div>

       {/* Chicks Type */}
        <div>
          <label className="form-label">Chicks Type</label>
          <SearchableSelect
            options={CHICKS_TYPE_OPTIONS}
            value={form.chicksType}
            onChange={handleSelectChange("chicksType")}
            placeholder="Select chicks type"
            isSearchable
            isClearable
            menuPortalZIndex={100000}
          />
        </div>

        <div>
        <label className="form-label">Source Type</label>
        <SearchableSelect
          options={SOURCE_TYPE_OPTIONS}
          value={form.others}
          onChange={handleSelectChange("others")}
          placeholder="Select source type"
          isSearchable
          isClearable
          menuPortalZIndex={100000}
        />
      </div>

        <Textarea
          label="Note"
          placeholder="Optional note"
          value={form.note}
          onChange={(e) => setField("note", e.target.value)}
        />
      </div>
    </Modal>
  );
}
