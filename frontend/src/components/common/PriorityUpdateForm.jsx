import { LabelField, SelectField, InputField } from "@/components/ui/FromField";
import Modal from "@/components/ui/Modal";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import clsx from "clsx";



export default function PriorityUpdateForm({
  selected,
  setSelected,
  service,
  onPriorityUpdated,
  title = "Update Priority",
  handleReload,
  fields = [],
  priorityOptions = [],
}) {
  const [formData, setFormData] = useState({});
  const [isSelectOpen, setIsSelectOpen] = useState(false);

  // init form
  useEffect(() => {
    if (selected?.data) {
      const initial = {
        priority: selected.data.priority || "normal",
      };

      fields.forEach((field) => {
        initial[field.name] = selected.data?.[field.name] ?? "";
      });

      setFormData(initial);
    }
  }, [selected, fields]);

  // generic change handler
  const handleChange = (name, value) => {
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async () => {
    if (!selected?.data?.id) {
      return toast.error("No record selected");
    }

    try {
      await service.updatePriority(selected.data.id, formData);

      toast.success("Updated successfully!");

      onPriorityUpdated?.(selected.data.id, formData);
      handleReload?.();
      setSelected(null);
    } catch (error) {
      toast.error(service.getErrorMessage(error, "Failed to update"));
    }
  };

  return (
    <Modal
      activeModal={selected?.action === "priority"}
      onClose={() => setSelected(null)}
      title={title}
      centered
      className="max-w-xl rounded-xl"
      onSubmit={handleSubmit}
      labelClass="hidden"
    >
      <div className="space-y-4">

        {/* PRIORITY (fixed field) */}
        <div className={clsx(isSelectOpen && "min-h-40")}>
          <LabelField htmlFor="priority">Priority Level</LabelField>

          <SelectField
            name="priority"
            id="priority"
            value={formData.priority}
            options={priorityOptions}
            menuIsOpen={isSelectOpen}
            onMenuOpen={() => setIsSelectOpen(true)}
            onMenuClose={() => setIsSelectOpen(false)}
            onChange={(e) => handleChange("priority", e.target.value)}
          />
        </div>

        {/* DYNAMIC FIELDS */}
        {fields.length > 0 && (
          <div className="grid grid-cols-2 gap-4 border-t pt-4 dark:border-slate-700">
            {fields.map((field) => (
              <div key={field.name}>
                <LabelField htmlFor={field.name}>
                  {field.label}
                </LabelField>

                <InputField
                  type={field.type || "text"}
                  name={field.name}
                  id={field.name}
                  value={formData[field.name] || ""}
                  onChange={(e) =>
                    handleChange(field.name, e.target.value)
                  }
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ACTIONS */}
      <div className="mt-6 flex justify-end gap-2">
        <button
          type="button"
          onClick={() => setSelected(null)}
          className="rounded-md bg-red-500 px-4 py-2 text-white hover:bg-red-600"
        >
          Cancel
        </button>

        <button
          type="button"
          onClick={handleSubmit}
          className="rounded-md bg-green-500 px-4 py-2 text-white hover:bg-green-600"
        >
          Update
        </button>
      </div>
    </Modal>
  );
}