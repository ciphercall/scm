import ScmFilterField from "./ScmFilterField";
import ScmAsyncProductSelect from "./ScmAsyncProductSelect";
import { SearchableSelect } from "@/components/ui/FromField";

export default function ScmProductHierarchyFields({
  hierarchy,
  onChange,
  categoryLabel = "Category",
  subCategoryLabel = "Sub Category",
  childCategoryLabel = "Child Category",
  productLabel = "Product",
}) {
  const handleChange = (setter) => (event) => {
    setter(event.target.value);
    onChange?.();
  };

  return (
    <div className="contents">
      <ScmFilterField label={categoryLabel}>
        <SearchableSelect
          options={[{ value: "", label: "All categories" }, ...hierarchy.categoryOptions]}
          value={hierarchy.categoryId}
          onChange={handleChange(hierarchy.setCategoryId)}
          placeholder="All categories"
        />
      </ScmFilterField>

      <ScmFilterField label={subCategoryLabel}>
        <SearchableSelect
          options={[{ value: "", label: "All sub categories" }, ...hierarchy.subCategoryOptions]}
          value={hierarchy.subCategoryId}
          onChange={handleChange(hierarchy.setSubCategoryId)}
          placeholder="All sub categories"
        />
      </ScmFilterField>

      <ScmFilterField label={childCategoryLabel}>
        <SearchableSelect
          options={[
            { value: "", label: "All child categories" },
            ...hierarchy.childCategoryOptions,
          ]}
          value={hierarchy.childCategoryId}
          onChange={handleChange(hierarchy.setChildCategoryId)}
          placeholder="All child categories"
        />
      </ScmFilterField>

      <ScmFilterField label={productLabel} className="sm:col-span-2">
        <ScmAsyncProductSelect
          value={hierarchy.productId}
          onChange={(value) => {
            hierarchy.setProductId(value);
            onChange?.();
          }}
          searchController={hierarchy.productSearch}
          includeAllOption
          formatOptionLabel={hierarchy.productFormatOptionLabel}
        />
      </ScmFilterField>
    </div>
  );
}
