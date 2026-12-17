import Card from "@/pages/qc-para/Card";
import {
  LabelField,
  SelectField,
  InputField,
  TextareaField,
} from "@/components/ui/FromField";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import { SearchableSelect } from "@/components/ui/FromField";
import { useEffect, useState } from "react";

export default function QcParaForm({
  qcParaForm = {}, 
  setQcParaForm,
}) {
  const { categoryData,productData, fetchData } = useGlobalData();
  const [lookupSyncing, setLookupSyncing] = useState(false);
const initialScope =
  Array.isArray(qcParaForm?.productIds) &&
  qcParaForm.productIds.length > 0
    ? "product"
    : "category";

const [scope, setScope] = useState(initialScope);



  useEffect(() => {
    if (productData?.length === 0) fetchData("products");
   
    if (categoryData?.length === 0) fetchData("categories");
  }, []);

  const handleSyncLookups = async () => {
    setLookupSyncing(true);
    try {
      await Promise.all([
        fetchData("products"),
        fetchData("categories"),
      ]);
    } finally {
      setLookupSyncing(false);
    }
  };

  // const handleScopeChange = (nextScope) => {
  //   if (nextScope === scope) return;
  //   setScope(nextScope);
  //   setQcParaForm((prev) => ({
  //     ...prev,
  //     categoryId: nextScope === "category" ? prev.categoryId : null,
  //     productId: nextScope === "product" ? prev.productId : null,
  //   }));
  // };


const handleScopeChange = (nextScope) => {
  if (nextScope === scope) return;

  setScope(nextScope);

  setQcParaForm((prev) => ({
    ...prev,

    categoryId:
      nextScope === "category"
        ? prev.categoryId
        : null,

    productIds:
      nextScope === "product"
        ? prev.productIds || []
        : [],
  }));
};


  const handleChange = (e) => {
    const { name, value, type } = e.target;

    setQcParaForm((prev) => ({
      ...prev,
      [name]: type === "number" || name.endsWith("Id") || name === "rate"
        ? (value === "" ? null : Number(value)) 
        : type === "checkbox" ? e.target.checked : value,
    }));
  };



  return (
    <Card
      title="Create QC Parameter"
      onSync={handleSyncLookups}
      syncing={lookupSyncing}
      syncLabel="Sync QC create lookups"
    >
  <div className="mb-3 rounded-md border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-800/40">
    <LabelField required={true}>Scope</LabelField>
    <div className="mt-1 flex flex-wrap items-center gap-4 text-xs text-gray-700 dark:text-gray-100">
      <label className="inline-flex items-center gap-1.5">
        <input
          type="radio"
          name="scope"
          value="category"
          checked={scope === "category"}
          onChange={() => handleScopeChange("category")}
          className="h-3.5 w-3.5 text-green-600 focus:ring-green-500"
        />
        <span>Category</span>
      </label>
      <label className="inline-flex items-center gap-1.5">
        <input
          type="radio"
          name="scope"
          value="product"
          checked={scope === "product"}
          onChange={() => handleScopeChange("product")}
          className="h-3.5 w-3.5 text-green-600 focus:ring-green-500"
        />
        <span>Product</span>
      </label>
      <span className="text-[11px] italic text-gray-500 dark:text-gray-400">
        Pick exactly one — the other selection is cleared automatically.
      </span>
    </div>
  </div>

  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">

    {/* Parameter Name EN */}
    <div>
      <LabelField htmlFor="parameterName" required={true}>Parameter Name (EN)</LabelField>
      <InputField
        type="text"
        id="parameterName"
        name="parameterName"
        placeholder="Parameter Name"
        value={qcParaForm?.parameterName || ""}
        onChange={handleChange}
      />
    </div>

    {/* Parameter Name BN */}
    <div>
      <LabelField htmlFor="parameterNameBn">Parameter Name (BN)</LabelField>
      <InputField
        type="text"
        id="parameterNameBn"
        name="parameterNameBn"
        placeholder="প্যারামিটার নাম"
        value={qcParaForm?.parameterNameBn || ""}
        onChange={handleChange}
      />
    </div>

    {/* Category */}
    <div>
      <LabelField htmlFor="categoryId" required={scope === "category"}>Category</LabelField>
      <SelectField
        id="categoryId"
        name="categoryId"
        options={categoryData}
        value={qcParaForm?.categoryId || ""}
        onChange={handleChange}
        disabled={scope !== "category"}
      />
    </div>

    {/* Product */}
    {/* <div>
      <LabelField htmlFor="productId" required={scope === "product"}>Product</LabelField>
      <SelectField
        id="productId"
        name="productId"
        options={productData}
        value={qcParaForm?.productId || ""}
        onChange={handleChange}
        disabled={scope !== "product"}
      />
    </div> */}

    <div>
  <LabelField
    htmlFor="productIds"
    required={scope === "product"}
  >
    Products
  </LabelField>

  <SearchableSelect
    name="productIds"
    isMultiple={true}
    options={productData || []}
    value={qcParaForm?.productIds || []}
    disabled={scope !== "product"}
    placeholder="Select Products"
    isClearable={true}
    closeMenuOnSelect={false}
    hideSelectedOptions={false}
    onChange={(e) => {
      setQcParaForm((prev) => ({
        ...prev,
        productIds: e.target.value || [],
      }));
    }}
  />

  {scope === "product" &&
    Array.isArray(qcParaForm?.productIds) &&
    qcParaForm.productIds.length > 0 && (
      <div className="mt-1 text-[11px] text-gray-500">
        Selected: {qcParaForm.productIds.length} product(s)
      </div>
    )}
</div>

    {/* Data Type */}
    <div>
      <LabelField htmlFor="dataType" required={true}>Data Type</LabelField>
      <SelectField
        id="dataType"
        name="dataType"
        options={[
          { label: "Boolean", value: "boolean" },
          { label: "Numeric", value: "numeric" },
          { label: "Text", value: "text" },
          { label: "Select", value: "select" },
          { label: "Range", value: "range" },
        ]}
        value={qcParaForm?.dataType || ""}
        onChange={handleChange}
      />
    </div>

    {/* Unit */}
    <div>
      <LabelField htmlFor="unit">Unit</LabelField>
      <InputField
        type="text"
        id="unit"
        name="unit"
        placeholder="e.g. mg/L"
        value={qcParaForm?.unit || ""}
        onChange={handleChange}
      />
    </div>

    {/* Min Value */}
    <div>
      <LabelField htmlFor="minValue">Min Value</LabelField>
      <InputField
        type="number"
        id="minValue"
        name="minValue"
        step="0.01"
        placeholder="0.00"
        value={qcParaForm?.minValue ?? ""}
        onChange={handleChange}
      />
    </div>

    {/* Max Value */}
    <div>
      <LabelField htmlFor="maxValue">Max Value</LabelField>
      <InputField
        type="number"
        id="maxValue"
        name="maxValue"
        step="0.01"
        placeholder="0.00"
        value={qcParaForm?.maxValue ?? ""}
        onChange={handleChange}
      />
    </div>

    {/* Tolerance */}
    <div>
      <LabelField htmlFor="tolerance">Tolerance</LabelField>
      <InputField
        type="number"
        id="tolerance"
        name="tolerance"
        step="0.01"
        placeholder="0.00"
        value={qcParaForm?.tolerance ?? ""}
        onChange={handleChange}
      />
    </div>

    {/* Mandatory */}
    <div>
      <LabelField htmlFor="isMandatory">Mandatory?</LabelField>
      <SelectField
        id="isMandatory"
        name="isMandatory"
        options={[
          { label: "Yes", value: "1" },
          { label: "No", value: "0" },
        ]}
        value={qcParaForm?.isMandatory ?? "1"}
        onChange={(e) =>
          setQcParaForm((prev) => ({
            ...prev,
            isMandatory: e.target.value || "1",
          }))
        }
      />
    </div>

    {/* Fail On Out Of Range */}
    <div>
      <LabelField htmlFor="failOnOutOfRange">Fail On Out Of Range?</LabelField>
      <SelectField
        id="failOnOutOfRange"
        name="failOnOutOfRange"
        options={[
          { label: "Yes", value: "1" },
          { label: "No", value: "0" },
        ]}
        value={qcParaForm?.failOnOutOfRange ?? "1"}
        onChange={(e) =>
          setQcParaForm((prev) => ({
            ...prev,
            failOnOutOfRange: e.target.value || "1",
          }))
        }
      />
    </div>

    {/* Display Order */}
    <div>
      <LabelField htmlFor="displayOrder">Display Order</LabelField>
      <InputField
        type="number"
        id="displayOrder"
        name="displayOrder"
        placeholder="0"
        value={qcParaForm?.displayOrder ?? ""}
        onChange={handleChange}
      />
    </div>

    {/* Status */}
    {/* <div>
      <LabelField htmlFor="isActive">Status</LabelField>
      <SelectField
        id="isActive"
        name="isActive"
        options={[
          { label: "Active", value: 1 },
          { label: "Inactive", value: 0 },
        ]}
        value={qcParaForm?.isActive ?? 1}
        onChange={handleChange}
      />
    </div> */}
    

  </div>
</Card>
  );
}