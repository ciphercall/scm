import React from "react";
import Modal from "@/components/ui/Modal";
import Textinput from "@/components/ui/Textinput";
import Textarea from "@/components/ui/Textarea";
import Select from "@/components/ui/Select";
import Button from "@/components/ui/Button";
import { toast } from "react-toastify";
import CategoryService from "@/services/CategoryService";

export default function CategoryModal({
  activeModal,
  onClose,
  newName,
  newPrefix,
  description,
  companyId,
  companies,
  setNewName,
  setNewPrefix,
  setDescription,
  setCompanyId,
  getSupplements,
  setShowModal,
}) {
  return (
    <Modal
      title="Add Category"
      activeModal={activeModal}
      onClose={onClose}
      labelClass="hidden"
    >
      <div className="space-y-3 p-3">
        <Textinput
          label="Category Name"
          placeholder="Enter Category Name"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          required
        />
        <Textinput
          label={
            <>
              Category Prefix{" "}
              <span className="text-xs font-medium text-red-500">
                (Maximum 3 Characters Allowed.)
              </span>
            </>
          }
          placeholder="Enter Category Prefix..."
          value={newPrefix}
          onChange={(e) => setNewPrefix(e.target.value)}
          required
        />
        <Select
          label="Company"
          placeholder="Select Company"
          options={companies}
          value={companyId}
          onChange={(e) => setCompanyId(e.target.value)}
          required
        />
        <Textarea
          label="Note"
          placeholder="Write note here..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <div className="mt-3 flex justify-end gap-2">
          <Button text="Cancel" className="btn-outline" onClick={onClose} />
          <Button
            text="Save"
            className="btn-primary"
            onClick={async () => {
              try {
                await new CategoryService().create({
                  name: newName,
                  cPrefix: newPrefix,
                  companyId: companyId,
                  note: description,
                });
                toast.success("✅ Category added successfully!");
                getSupplements();
                setNewName("");
                setNewPrefix("");
                setDescription("");
                setShowModal(null);
              } catch {
                toast.error("Failed to add category");
              }
            }}
          />
        </div>
      </div>
    </Modal>
  );
}
