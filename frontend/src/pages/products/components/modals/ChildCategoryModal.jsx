import React from "react";
import Modal from "@/components/ui/Modal";
import Textinput from "@/components/ui/Textinput";
import Textarea from "@/components/ui/Textarea";
import Select from "@/components/ui/Select";
import Button from "@/components/ui/Button";
import { toast } from "react-toastify";
import ChildCategoryService from "@/services/ChildCategoryService";

export default function ChildCategoryModal({
  activeModal,
  onClose,
  newName,
  newPrefix,
  description,
  subCategoryId,
  subcategories,
  setNewName,
  setNewPrefix,
  setDescription,
  setSubCategoryId,
  getSupplements,
  setShowModal,
}) {
  return (
    <Modal
      title="Add ChildCategory"
      activeModal={activeModal}
      onClose={onClose}
      labelClass="hidden"
    >
      <div className="space-y-3 p-3">
        <Textinput
          label="ChildCategory Name"
          placeholder="Enter ChildCategory Name"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          required
        />
        <Textinput
          label={
            <>
              ChildCategory Prefix{" "}
              <span className="text-xs font-medium text-red-500">
                (Maximum 3 Characters Allowed.)
              </span>
            </>
          }
          placeholder="Enter ChildCategory Prefix..."
          value={newPrefix}
          onChange={(e) => setNewPrefix(e.target.value)}
          required
        />
        <Select
          label="SubCategory"
          placeholder="Select SubCategory"
          options={subcategories}
          value={subCategoryId}
          onChange={(e) => setSubCategoryId(e.target.value)}
          required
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
            onClick={async () => {
              try {
                await new ChildCategoryService().create({
                  childCategoryName: newName,
                  chPrefix: newPrefix,
                  subCategoryId: subCategoryId,
                  description: description,
                });
                toast.success("✅ ChildCategory added successfully!");
                getSupplements();
                setNewName("");
                setNewPrefix("");
                setDescription("");
                setShowModal(null);
              } catch {
                toast.error("Failed to add childcategory");
              }
            }}
          />
        </div>
      </div>
    </Modal>
  );
}
