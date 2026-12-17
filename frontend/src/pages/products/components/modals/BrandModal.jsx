import React from "react";
import Modal from "@/components/ui/Modal";
import Textinput from "@/components/ui/Textinput";
import Textarea from "@/components/ui/Textarea";
import Button from "@/components/ui/Button";
import { toast } from "react-toastify";
import BrandService from "@/services/BrandService";
import useBrandNameDuplicateCheck from "@/hooks/useBrandNameDuplicateCheck";
import BrandDuplicateWarning from "@/components/encaps/brands/BrandDuplicateWarning";

export default function BrandModal({
  activeModal,
  onClose,
  categoryId,
  categoryLabel,
  newName,
  contactNumber,
  description,
  setNewName,
  setContactNumber,
  setDescription,
  getSupplements,
  onCreated,
  setShowModal,
}) {
  const {
    checking,
    duplicateWarning,
    setDuplicateWarning,
    clearWarning,
    hasDuplicate,
  } = useBrandNameDuplicateCheck({
    categoryId,
    name: newName,
    enabled: activeModal,
  });

  return (
    <Modal
      title="Add Brand"
      activeModal={activeModal}
      onClose={() => {
        clearWarning();
        onClose?.();
      }}
      labelClass="hidden"
    >
      <div className="space-y-3 p-3">
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300">
          {categoryId
            ? `This brand will be created under ${categoryLabel || "the selected category"}.`
            : "Select a product category before creating a brand."}
        </div>

        <div>
          <Textinput
            label="Brand Name"
            placeholder="Enter Brand Name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            required
          />

          <BrandDuplicateWarning
            name={newName}
            checking={checking}
            duplicateWarning={duplicateWarning}
            onUseSuggestedName={(suggestedName) => {
              setNewName(suggestedName);
              clearWarning();
            }}
          />
        </div>

        <Textinput
          label="Contact Number"
          placeholder="Enter Contact Number"
          value={contactNumber}
          onChange={(e) => setContactNumber(e.target.value)}
        />
        <Textarea
          label="Description"
          placeholder="Write description..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <div className="mt-3 flex justify-end gap-2">
          <Button text="Cancel" className="btn-outline" onClick={onClose} />
          <Button
            text="Save"
            className="btn-primary"
            disabled={checking || hasDuplicate}
            onClick={async () => {
              if (!categoryId) {
                toast.error("Select a category before adding a brand.");
                return;
              }

              if (hasDuplicate) {
                toast.error(
                  `"${newName.trim()}" already exists. Use the suggested name or choose a different one.`,
                );
                return;
              }

              try {
                const record = await new BrandService().create({
                  categoryId,
                  name: newName,
                  contactNumber,
                  description,
                });
                toast.success("Brand added successfully!");
                await onCreated?.(record);
                if (!onCreated) {
                  await getSupplements?.();
                }
                setNewName("");
                setContactNumber("");
                setDescription("");
                clearWarning();
                setShowModal(null);
              } catch (err) {
                const errors = err?.response?.data?.errors ?? {};
                const nameErr = errors?.name?.[0];
                const suggestedName = errors?.suggestedName?.[0];

                if (nameErr) {
                  setDuplicateWarning({ suggestedName: suggestedName ?? null });
                  toast.error(nameErr);
                } else {
                  toast.error(
                    err?.response?.data?.message || "Failed to add Brand",
                  );
                }
              }
            }}
          />
        </div>
      </div>
    </Modal>
  );
}
