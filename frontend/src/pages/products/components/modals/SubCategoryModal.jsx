import React from "react";
import Modal from "@/components/ui/Modal";
import Textinput from "@/components/ui/Textinput";
import Textarea from "@/components/ui/Textarea";
import Select from "@/components/ui/Select";
import Button from "@/components/ui/Button";
import { toast } from "react-toastify";
import SubCategoryService from "@/services/SubCategoryService";

export default function SubCategoryModal({
  activeModal,
  onClose,
  newName,
  newPrefix,
  description,
  categoryId,
  categories,
  setNewName,
  setNewPrefix,
  setDescription,
  setCategoryId,
  getSupplements,
  setShowModal,
}) {
  return (
    <Modal
      title="Add SubCategory"
      activeModal={activeModal}
      onClose={onClose}
      labelClass="hidden"
    >
      <div className="space-y-3 p-3">
        <Textinput
          label="SubCategory Name"
          placeholder="Enter SubCategory Name"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          required
        />
        <Textinput
          label={
            <>
              SubCategory Prefix{" "}
              <span className="text-xs font-medium text-red-500">
                (Maximum 3 Characters Allowed.)
              </span>
            </>
          }
          placeholder="Enter SubCategory Prefix..."
          value={newPrefix}
          onChange={(e) => setNewPrefix(e.target.value)}
          required
        />
        <Select
          label="Category"
          placeholder="Select Category"
          options={categories}
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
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
                await new SubCategoryService().create({
                  subCategoryName: newName,
                  sPrefix: newPrefix,
                  categoryId: categoryId,
                  description: description,
                });
                toast.success("✅ SubCategory added successfully!");
                getSupplements();
                setNewName("");
                setNewPrefix("");
                setDescription("");
                setShowModal(null);
              } catch {
                toast.error("Failed to add subcategory");
              }
            }}
          />
        </div>
      </div>
    </Modal>
  );
}
