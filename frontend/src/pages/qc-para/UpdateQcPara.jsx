import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { toast } from "react-toastify";
import Button from "@/components/ui/Button";
import QcParaUpdateForm from "./form/QcParaUpdateForm";

// Services
import QcParameterService from "@/services/QcParameterService";

export const toYesNoString = (v, fallback = "1") => {
  if (v === true || v === 1 || v === "1") return "1";
  if (v === false || v === 0 || v === "0") return "0";
  return fallback;
};

const initialFormState = {
  parameterCode: "",
  parameterName: "",
  parameterNameBn: "",
  categoryId: "",
  productId: "",
  dataType: "text",
  options: "",
  minValue: "",
  maxValue: "",
  unit: "",
  tolerance: "",
  isMandatory: "1",
  failOnOutOfRange: "1",
  displayOrder: 0,
  isActive: 1,
};

// Whitelist of fields accepted by `UpdateQcParameterRequest`. We build the
// payload from this fixed set instead of spreading the full form (which still
// carries the API resource's audit fields — `createdBy` returns a *user name*
// string, plus nested `category`/`product` objects, timestamps, etc.). Sending
// those back round-trips them through validation rules like
// `createdBy => exists:users,id`, and Postgres rejects strings like "Super
// Admin" or the literal "NaN" that `Number(<name>)` serializes to.
const buildQcPayload = (qcParaForm) => ({
  parameterCode: qcParaForm.parameterCode ?? "",
  parameterName: qcParaForm.parameterName ?? "",
  parameterNameBn: qcParaForm.parameterNameBn ?? "",
  categoryId: qcParaForm.categoryId ? Number(qcParaForm.categoryId) : null,
  productId: qcParaForm.productId ? Number(qcParaForm.productId) : null,
  dataType: qcParaForm.dataType ?? "",
  options: Array.isArray(qcParaForm.options) ? qcParaForm.options : null,
  minValue:
    qcParaForm.minValue === "" || qcParaForm.minValue === null || qcParaForm.minValue === undefined
      ? null
      : Number(qcParaForm.minValue),
  maxValue:
    qcParaForm.maxValue === "" || qcParaForm.maxValue === null || qcParaForm.maxValue === undefined
      ? null
      : Number(qcParaForm.maxValue),
  unit: qcParaForm.unit ?? "",
  tolerance:
    qcParaForm.tolerance === "" || qcParaForm.tolerance === null || qcParaForm.tolerance === undefined
      ? null
      : Number(qcParaForm.tolerance),
  isMandatory: Number(qcParaForm.isMandatory ?? 1),
  failOnOutOfRange: Number(qcParaForm.failOnOutOfRange ?? 1),
  displayOrder: Number(qcParaForm.displayOrder || 0),
  isActive: Number(qcParaForm.isActive ?? 1),
});

export default function UpdateQcPara() {
  const { id } = useParams();
  const navigate = useNavigate();
  const qcParameterService = new QcParameterService();

  const [qcParaForm, setQcParaForm] = useState(initialFormState);

  useEffect(() => {
    (async () => {
      try {
        const res = await qcParameterService.getOne(id);
        const data = res.data ? res.data : res;

        setQcParaForm({
          ...initialFormState,
          ...data,
          categoryId: data.categoryId || data.category?.id || "",
          productId: data.productId || data.product?.id || "",
          isMandatory: toYesNoString(data.isMandatory, "1"),
          failOnOutOfRange: toYesNoString(data.failOnOutOfRange, "1"),
        });
      } catch (err) {
        console.error("Error loading QC parameter:", err);
        toast.error("Failed to load QC parameter.");
      }
    })();
  }, [id, qcParameterService]);

  const handleUpdate = async (e) => {
    e.preventDefault();

    const hasCategory = Boolean(qcParaForm.categoryId);
    const hasProduct = Boolean(qcParaForm.productId);

    if (hasCategory === hasProduct) {
      toast.error("Pick exactly one scope: either a Category or a Product (not both, not neither).");
      return;
    }

    try {
      await qcParameterService.update(id, {
        ...buildQcPayload(qcParaForm),
        _method: "PATCH",
      });
      toast.success("QC parameter updated successfully");
      navigate("/qc-para");
    } catch (error) {
      console.error("Error updating QC parameter:", error);
      toast.error("Failed to update QC parameter.");
    }
  };

  return (
    <div className="p-4">
      <div className="my-2 flex justify-end gap-4">
        <Link to="/qc-para">
          <Button
            icon="heroicons:arrow-left"
            className="btn-sm bg-primary-500 text-white"
          />
        </Link>
      </div>

      <QcParaUpdateForm
        qcParaForm={qcParaForm}
        setQcParaForm={setQcParaForm}
        initialData={qcParaForm}
      />

      <div className="mt-6 flex justify-end gap-2">
        <button
          className="rounded bg-green-500 px-6 py-2 font-bold text-white hover:bg-green-700 transition-colors"
          onClick={handleUpdate}
        >
          Update QC Parameter
        </button>
      </div>
    </div>
  );
}