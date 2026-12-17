import { useEffect, useMemo, useState, useRef } from "react";
import Select from "../../components/ui/Select";
import Select2 from "react-select";
import Textinput from "../../components/ui/Textinput";
import Fileinput from "@/components/ui/Fileinput";
import Textarea from "../../components/ui/Textarea";
import Button from "../../components/ui/Button";
import Loading from "@/components/Loading";
import Alert from "@/components/ui/Alert";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import Icon from "@/components/ui/Icon";
import Card from "@/components/ui/Card";
import Checkbox from "@/components/ui/Checkbox";
import ProductService from "@/services/ProductService";
import CategoryService from "@/services/CategoryService";
import SubCategoryService from "@/services/SubCategoryService";
import ChildCategoryService from "@/services/ChildCategoryService";
import UnitService from "@/services/UnitService";
import CompanyService from "@/services/CompanyService";
import BrandService from "@/services/BrandService";
import UomGroupService from "@/services/UomGroupService";
import Swal from "sweetalert2";
import Tooltip from "@/components/ui/Tooltip";
import Modal from "@/components/ui/Modal";
import { PlusIcon } from "@heroicons/react/16/solid";

// Redux
import { handleSidebarCollapsed } from "@/store/layout";
import { useDispatch } from "react-redux";
import { getErrorMessage } from "@/lib/errorEnvelope";
// import { SearchableSelect } from "@/components/ui/FromField";

const ProductUpdate = () => {
  const navigate = useNavigate();
  const params = useParams();
  const { id } = params;

  const [details, setDetails] = useState(null);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const dispatch = useDispatch();

  // Supplementary form states
  const [companies, setCompanies] = useState([]);
  const [categories, setCategories] = useState([]);
  const [subcategories, setSubCategories] = useState([]);
  const [childcategories, setChildCategories] = useState([]);
  const [units, setUnits] = useState([]);
  const [brands, setBrands] = useState([]);

  // Quick-add Unit modal (there's no dedicated UnitModal component, so this
  // reuses the same lightweight "showModal" pattern the create form uses)
  const [showModal, setShowModal] = useState(null);
  const [newUnitName, setNewUnitName] = useState("");
  const [newUnitQty, setNewUnitQty] = useState("");
  const [newUnitNote, setNewUnitNote] = useState("");

  // Form state
  const [productName, setProductName] = useState("");
  const [productType, setProductType] = useState("");
  const [sn, setSn] = useState(false);
  const [qrCode, setQrCode] = useState(false);
  const [isSaleAble, setIsSaleAble] = useState(false);
  // const [assetType, setAssetType] = useState("");
  const [batchNo, setBatchNo] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [subCategoryId, setSubCategoryId] = useState("");
  const [childCategoryId, setChildCategoryId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [existingImages, setExistingImages] = useState([]); // URLs already saved on the product
  const [removedImages, setRemovedImages] = useState([]); // URLs the user removed this session
  const [newImages, setNewImages] = useState([]); // new File objects to upload
  const [basePrice, setBasePrice] = useState("");
  const [overHeadCost, setOverHeadCost] = useState("");
  const [sizeOrWeight, setSizeOrWeight] = useState("");
  const [shortName, setShortName] = useState("");
  const [oldProductId, setOldProductId] = useState("");
  const [addBrandName, setAddBrandName] = useState("");
  const [productForm, setProductForm] = useState("");
  const [warranty, setWarranty] = useState("");
  const [minStock, setMinStock] = useState("");
  const [reorderLevel, setReorderLevel] = useState("");
  const [minQuantity, setMinQuantity] = useState("");
  const [monthlyDepreciationPercent, setMonthlyDepreciationPercent] =
    useState("");
  const [description, setDescription] = useState("");
  const [crBy, setCrBy] = useState("");
  const [appBy, setAppBy] = useState("");
  const [status, setStatus] = useState("");
  const [isRawMaterial, setIsRawMaterial] = useState(false);
  const [isScaleable, setIsScaleable] = useState(false);
  const [isAsset, setIsAsset] = useState(false);
  const [isForeign, setIsForeign] = useState(false);
  const [isPersonal, setIsPersonal] = useState(false);
  const [isSecretCode, setIsSecretCode] = useState(false);
  const [secretCode, setSecretCode] = useState("");
  const [hasBatchTracking, setHasBatchTracking] = useState(false);
  const [hasSerialTracking, setHasSerialTracking] = useState(false);
  const [hasExpiryTracking, setHasExpiryTracking] = useState(false);
  const [uomGroupId, setUomGroupId] = useState("");
  const [uomGroups, setUomGroups] = useState([]);
  const [groupUnitOptions, setGroupUnitOptions] = useState([]);
  const [allowedUomIds, setAllowedUomIds] = useState([]);
  const [uomEditContext, setUomEditContext] = useState(null);
  const skipAutoSelectRef = useRef(false);

  const canEditUom = uomEditContext?.canEditUom === true;
  const canEditAllowedUoms = uomEditContext?.canEditAllowedUoms === true;
  const canEditAllowedUnits = canEditUom || canEditAllowedUoms;

  const visibleUomGroups = useMemo(() => {
    if (
      uomEditContext?.isLocked &&
      uomEditContext?.matchingUomGroupIds?.length
    ) {
      const allowed = new Set(
        uomEditContext.matchingUomGroupIds.map((groupId) => String(groupId)),
      );
      return uomGroups.filter((group) => allowed.has(String(group.value)));
    }

    return uomGroups;
  }, [uomGroups, uomEditContext]);

  useEffect(() => {
    if (details) {
      setProductName(details.productName || "");
      setProductType(details.productType || "");
      setSn(details.sn || "");
      setQrCode(details.qrCode || "");
      setIsSaleAble(details.isSaleAble || "");
      // setAssetType(details.assetType || "");
      setBatchNo(details.batchNo || "");
      setCompanyId(details.company?.id || "");
      // setCategoryId(details.category?.id || "");
      // setSubCategoryId(details.subCategory?.id || "");
      // setChildCategoryId(details.childCategory?.id || "");
      setCategoryId(String(details.categoryId ?? details.category?.id ?? ""));

      setSubCategoryId(
        String(details.subCategoryId ?? details.subCategory?.id ?? ""),
      );

      setChildCategoryId(
        String(details.childCategoryId ?? details.childCategory?.id ?? ""),
      );
      setAddBrandName(String(details.brandId ?? details.brand?.id ?? ""));
      setUnitId(details.unit?.id ? String(details.unit.id) : "");
      setBasePrice(details.basePrice || "");
      setOverHeadCost(details.overHeadCost ?? "");
      setSizeOrWeight(details.sizeOrWeight || "");
      setShortName(details.shortName || "");
      setOldProductId(details.oldProductId || "");
      setProductForm(details.productForm || "");
      setWarranty(details.warranty || "");
      setMinStock(String(details.minStock ?? 0));
      setReorderLevel(String(details.reorderLevel ?? 0));
      setMinQuantity(String(details.minQuantity ?? 0));
      setMonthlyDepreciationPercent(details.monthlyDepreciationPercent || "");
      setDescription(details.description || "");
      setCrBy(details.crBy || "");
      setAppBy(details.appBy || "");
      setStatus(details.status || "");
      setIsRawMaterial(!!details.isRawMaterial);
      setIsScaleable(!!details.isScaleable);
      setIsAsset(!!details.isAsset);
      setIsForeign(!!details.isForeign);
      setIsPersonal(!!details.isPersonal);
      setIsSecretCode(!!details.isSecretCode);
      setSecretCode(details.secretCode || "");
      setHasBatchTracking(!!details.hasBatchTracking);
      setHasSerialTracking(!!details.hasSerialTracking);
      setHasExpiryTracking(!!details.hasExpiryTracking);
      setExistingImages(
        Array.isArray(details.multiImage)
          ? details.multiImage.filter(Boolean)
          : [],
      );
      setRemovedImages([]);
      setNewImages([]);
      // The upcoming uomGroupId change below is a hydration from saved data,
      // not a user picking a new group — preserve the saved allowed units
      // instead of defaulting to "select all" (loadGroupUnits reads this flag).
      skipAutoSelectRef.current = true;
      if (uomEditContext?.isLocked && uomEditContext?.resolvedUomGroupId) {
        setUomGroupId(String(uomEditContext.resolvedUomGroupId));
      } else {
        setUomGroupId(details.uomGroupId ? String(details.uomGroupId) : "");
      }
      setAllowedUomIds(
        (details.allowedUoms || [])
          .map((row) => String(row.unitId || row.id || ""))
          .filter(Boolean),
      );
    }
  }, [details, uomEditContext]);

  // UX state
  const [success, setSuccess] = useState("");
  const [readLoading, setReadLoading] = useState(false);
  const [uLoading, setULoading] = useState(false);
  const [error, setError] = useState("");
  const [valMsgs, setValMsgs] = useState({});
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    try {
      setRefreshing(true);

      await getSupplements();

      await getOne(id);

      toast.success("Product reloaded successfully");
    } catch (error) {
      console.error(error);
      toast.error("Failed to reload product");
    } finally {
      setRefreshing(false);
    }
  };

  async function handleUpdate(e) {
    e.preventDefault();

    // if (!String(addBrandName || "").trim()) {
    //   await Swal.fire({
    //     title: "Brand Required",
    //     text: "Select a brand from the chosen category before updating the product.",
    //     icon: "warning",
    //   });
    //   return;
    // }

    const confirmation = await Swal.fire({
      title: "Update Product?",
      text: "Are you sure you want to update this product?",
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: "Yes, update it!",
    });

    if (!confirmation.isConfirmed) return;

    setULoading(true);
    try {
      setSuccess("");
      setError("");

      const payload = new FormData();
      payload.append("_method", "PATCH");
      payload.append("productName", productName);
      payload.append("productType", productType);
      payload.append("sn", sn ? "true" : "false");
      payload.append("qrCode", qrCode ? "true" : "false");
      payload.append("isSaleAble", isSaleAble ? "true" : "false");
      // payload.append("assetType", assetType);
      payload.append("batchNo", batchNo);
      payload.append("companyId", companyId);
      payload.append("categoryId", categoryId);
      payload.append("subCategoryId", subCategoryId);
      payload.append("childCategoryId", childCategoryId);
      payload.append("unitId", unitId);
      newImages.forEach((file) => {
        payload.append("multiImage[]", file);
      });
      removedImages.forEach((url) => {
        payload.append("removeImages[]", url);
      });
      payload.append("basePrice", basePrice);
      payload.append("overHeadCost", overHeadCost === "" ? 0 : overHeadCost);
      payload.append("sizeOrWeight", sizeOrWeight);
      payload.append("shortName", shortName);
      payload.append("oldProductId", oldProductId);
      payload.append("brandId", addBrandName);
      payload.append("productForm", productForm);
      payload.append("warranty", warranty);
      payload.append("minStock", minStock);
      payload.append("reorderLevel", reorderLevel);
      payload.append("minQuantity", minQuantity);
      payload.append("monthlyDepreciationPercent", monthlyDepreciationPercent);
      payload.append("description", description);
      payload.append("crBy", crBy);
      payload.append("appBy", appBy);
      payload.append("status", status);
      payload.append("isRawMaterial", isRawMaterial ? 1 : 0);
      payload.append("isScaleable", isScaleable ? 1 : 0);
      payload.append("isAsset", isAsset ? 1 : 0);
      payload.append("isForeign", isForeign ? 1 : 0);
      payload.append("isPersonal", isPersonal ? 1 : 0);
      payload.append("isSecretCode", isSecretCode ? 1 : 0);
      payload.append("secretCode", isSecretCode ? secretCode : "");
      payload.append("hasBatchTracking", hasBatchTracking ? 1 : 0);
      payload.append("hasSerialTracking", hasSerialTracking ? 1 : 0);
      payload.append("hasExpiryTracking", hasExpiryTracking ? 1 : 0);
      if (uomGroupId) {
        payload.append("uomGroupId", uomGroupId);
        allowedUomIds.forEach((entry) =>
          payload.append("allowedUomIds[]", entry),
        );
      }

      const svc = new ProductService();
      await svc.update(details?.id, payload);

      await Swal.fire({
        title: "Updated!",
        text: "Product has been updated successfully.",
        icon: "success",
        timer: 2000,
        showConfirmButton: false,
      });

      navigate("/products-index");
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Could not save your changes. Check the highlighted fields and try again.",
        ),
      );
      console.log(err);
      setValMsgs(err?.response?.data?.errors);
      Swal.fire({
        title: "Error!",
        text:
          err?.response?.data?.message ||
          "Product update failed. Please review the form and try again.",
        icon: "error",
      });
    }
    setULoading(false);
  }

  async function getOne(id) {
    setReadLoading(true);
    try {
      const productService = new ProductService();
      const [data, context] = await Promise.all([
        productService.getOne(id),
        productService.getUomEditContext(id),
      ]);
      setDetails(data);
      setUomEditContext(context);
    } catch (err) {
      console.log(err);
    }
    setReadLoading(false);
  }

  // Helper data
  async function getSupplements() {
    const results = await Promise.allSettled([
      new CompanyService().getSelector(),
      new CategoryService().getCateList(),
      new SubCategoryService().getSelector(),
      new ChildCategoryService().getSelector(),
      new UnitService().getSelector(),
      new UomGroupService().getSelector(),
    ]);

    const [comRes, cateRes, subRes, chiRes, uniRes, uomGroupRes] = results;

    if (comRes.status === "fulfilled") {
      setCompanies(
        comRes.value?.map((com) => ({
          label: com?.nameEn,
          value: com?.id,
        })) || [],
      );
    }

    if (cateRes.status === "fulfilled") {
      setCategories(
        cateRes.value?.map((cat) => ({
          label: cat?.name || cat?.categoryName || "",
          value: String(cat?.id ?? ""),
        })) || [],
      );
    }

    if (subRes.status === "fulfilled") {
      setSubCategories(
        subRes.value?.map((sub) => ({
          label: sub?.subCategoryName || sub?.name || "",
          value: String(sub?.id ?? ""),

          // flat + nested দুই format support
          cateId: String(sub?.categoryId ?? sub?.category?.id ?? ""),
        })) || [],
      );
    }

    if (chiRes.status === "fulfilled") {
      setChildCategories(
        chiRes.value?.map((chi) => ({
          label: chi?.childCategoryName || chi?.name || "",

          value: String(chi?.id ?? ""),
          subCateId: String(chi?.subCategoryId ?? chi?.subCategory?.id ?? ""),
        })) || [],
      );
    }

    if (uniRes.status === "fulfilled") {
      setUnits(
        uniRes.value?.map((uni) => ({
          label: uni?.name,
          value: String(uni?.id),
        })) || [],
      );
    }

    if (uomGroupRes.status === "fulfilled") {
      setUomGroups(
        uomGroupRes.value?.map((group) => ({
          label: group?.name,
          value: String(group?.id),
        })) || [],
      );
    } else {
      toast.error("Failed to load UOM groups");
    }
  }

  async function loadGroupUnits(nextGroupId = uomGroupId) {
    if (!nextGroupId) {
      setGroupUnitOptions([]);
      setAllowedUomIds([]);
      return;
    }

    try {
      const group = await new UomGroupService().getOne(nextGroupId);
      const nextOptions =
        (group?.units || []).map((row) => ({
          label: row?.unit?.name || `Unit #${row?.unitId}`,
          value: String(row?.unitId || row?.unit?.id || ""),
        })) || [];

      const filteredOptions = nextOptions.filter((option) => option.value);
      setGroupUnitOptions(filteredOptions);

      if (skipAutoSelectRef.current) {
        // First load after fetching the product: keep whatever was saved.
        skipAutoSelectRef.current = false;
        const validIds = filteredOptions.map((option) => option.value);
        setAllowedUomIds((prev) => {
          const preserved = prev.filter((idVal) =>
            validIds.includes(String(idVal)),
          );
          return preserved.length ? preserved : validIds;
        });
      } else {
        setAllowedUomIds(filteredOptions.map((option) => option.value));
      }
    } catch (error) {
      console.error("Failed to load UOM group units:", error);
      setGroupUnitOptions([]);
      setAllowedUomIds([]);
    }
  }

  async function loadBrandsForCategory(nextCategoryId = categoryId) {
    if (!nextCategoryId) {
      setBrands([]);
      setAddBrandName("");
      return;
    }

    try {
      const data = await new BrandService().getByCategory(nextCategoryId);
      const nextOptions =
        data?.map((brand) => ({
          label: brand?.name,
          value: String(brand?.id ?? ""),
        })) || [];

      setBrands(nextOptions);

      if (
        !nextOptions.some((option) => option.value === String(addBrandName))
      ) {
        setAddBrandName("");
      }
    } catch (err) {
      console.log(err);
      setBrands([]);
      setAddBrandName("");
    }
  }

  // Quick-add Unit handler (no dedicated UnitModal component exists, so this
  // mirrors the same create/select pattern used for the other quick-adds)
  async function handleAddUnit() {
    if (!newUnitName) {
      toast.error("Please enter a unit name");
      return;
    }

    try {
      const payload = new FormData();
      payload.append("name", newUnitName);
      payload.append("qty", newUnitQty || "");
      payload.append("note", newUnitNote || "");
      payload.append("status", "");

      const created = await new UnitService().create(payload);
      toast.success("✅ Unit added successfully!");
      await getSupplements();
      if (created?.id) setUnitId(String(created.id));

      setNewUnitName("");
      setNewUnitQty("");
      setNewUnitNote("");
      setShowModal(null);
    } catch (err) {
      console.log(err);
      toast.error("Failed to add new unit");
    }
  }

  useEffect(() => {
    getOne(id);
    getSupplements();
    dispatch(handleSidebarCollapsed(true));
    // Detect dark mode based on a CSS class or theme setting
    setIsDarkMode(
      window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: dark)").matches,
    );
    return () => {
      dispatch(handleSidebarCollapsed(false));
    };
  }, []);

  useEffect(() => {
    loadBrandsForCategory(categoryId);
  }, [categoryId]);

  useEffect(() => {
    loadGroupUnits(uomGroupId);
  }, [uomGroupId]);

  const handleCategoryChange = (selectedOption) => {
    const nextCategoryId = String(selectedOption?.value ?? "");

    setCategoryId(nextCategoryId);

    // Parent change হলে child selections clear
    setSubCategoryId("");
    setChildCategoryId("");

    // Brand category dependent
    setAddBrandName("");
  };

  const handleSubCategoryChange = (selectedOption) => {
    const nextSubCategoryId = String(selectedOption?.value ?? "");

    setSubCategoryId(nextSubCategoryId);

    // Sub category change হলে old child clear
    setChildCategoryId("");
  };

  const handleNewImageChange = (e) => {
    const files = Array.from(e.target.files || []);
    setNewImages((prev) => [...prev, ...files]);
  };

  const removeNewImage = (index) => {
    setNewImages((prev) => prev.filter((_, i) => i !== index));
  };

  const removeExistingImage = (url) => {
    setExistingImages((prev) => prev.filter((img) => img !== url));
    setRemovedImages((prev) => [...prev, url]);
  };

  const InfoTooltip = ({ content }) => (
    <Tooltip
      content={content}
      theme="dark"
      animation="shift-away"
      placement="top"
    >
      <span className="inline-flex cursor-help items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 20 20"
          fill="currentColor"
          className="h-3.5 w-3.5"
        >
          <path
            fillRule="evenodd"
            d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM8.94 6.94a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm-.25 2.56a.75.75 0 10-1.5 0v3a.75.75 0 001.5 0v-3z"
            clipRule="evenodd"
          />
        </svg>
      </span>
    </Tooltip>
  );

  if (readLoading) return <Loading />;

  return (
    <>
      <div className="my-2 flex justify-between">
        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          className="flex h-10 w-10 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-600 shadow hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          title="Reload Product"
        >
          <Icon
            icon="heroicons:arrow-path"
            className={`h-5 w-5 ${refreshing ? "animate-spin" : ""}`}
          />
        </button>

        <Link to="/products-index">
          <Button
            text="Back"
            icon="heroicons:arrow-left"
            className="btn-sm bg-primary-500"
          />
        </Link>
      </div>
      <div>
        <Card title="Update Product">
          <div>
            <div className="conten-box">
              <form onSubmit={handleUpdate}>
                <div className="flex min-h-screen flex-col">
                  <div className="flex items-center justify-between bg-white p-4 shadow dark:bg-[#0F172A]">
                    <div className="flex w-full flex-col gap-x-6 gap-y-4 md:flex-row">
                      <div className="flex flex-col gap-2 rounded border-[1px] border-primary-500 p-4 md:w-[45%]">
                        <div className="grid grid-cols-2 gap-2">
                          <div className="w-full">
                            <label className="form-label mb-0">
                              Product Type
                            </label>
                            <Select
                              className="whitespace-nowrap text-xs"
                              classNamePrefix="select"
                              placeholder="Sale Type"
                              options={[
                                {
                                  label: "Product from Purchase",
                                  value: "Product from Purchase",
                                },
                                {
                                  label: "Product from Production",
                                  value: "Product from Production",
                                },
                              ]}
                              value={productType}
                              onChange={(e) => setProductType(e.target.value)}
                              styles={{
                                container: (provided) => ({
                                  ...provided,
                                  width: "100%",
                                }),
                                singleValue: (provided) => ({
                                  ...provided,
                                  whiteSpace: "nowrap",
                                }),
                              }}
                            />
                          </div>
                          <div className="w-full">
                            <label className="form-label mb-0">
                              Company <span className="text-red-500">*</span>
                            </label>
                            <Select
                              className="whitespace-nowrap text-xs"
                              classNamePrefix="select"
                              placeholder="Company"
                              options={companies}
                              value={companyId}
                              onChange={(e) => setCompanyId(e.target.value)}
                              required
                              styles={{
                                container: (provided) => ({
                                  ...provided,
                                  width: "100%",
                                }),
                                singleValue: (provided) => ({
                                  ...provided,
                                  whiteSpace: "nowrap",
                                }),
                              }}
                            />
                          </div>
                          <div className="w-full">
                            <label className="form-label mb-0">
                              Category <span className="text-red-500">*</span>
                            </label>
                            <Select2
                              className="react-select"
                              classNamePrefix="select"
                              placeholder="Category"
                              options={categories}
                              value={
                                categories.find(
                                  (cat) =>
                                    String(cat.value) === String(categoryId),
                                ) || null
                              }
                              onChange={handleCategoryChange}
                              required
                              styles={{
                                container: (provided) => ({
                                  ...provided,
                                  width: "100%",
                                }),
                                singleValue: (provided) => ({
                                  ...provided,
                                  whiteSpace: "nowrap",
                                }),
                              }}
                            />
                          </div>
                          <div className="w-full">
                            <label className="form-label mb-0">
                              SubCategory{" "}
                              <span className="text-red-500">*</span>
                            </label>
                            {/* SubCategory Select2 */}
                            <Select2
                              className="react-select"
                              classNamePrefix="select"
                              placeholder={
                                categoryId
                                  ? "SubCategory"
                                  : "Select category first"
                              }
                              options={
                                subcategories?.filter(
                                  (sub) =>
                                    String(sub?.cateId) === String(categoryId),
                                ) || []
                              }
                              value={
                                subcategories.find(
                                  (sub) =>
                                    String(sub.value) === String(subCategoryId),
                                ) || null
                              }
                              onChange={handleSubCategoryChange}
                              isDisabled={!categoryId}
                              required
                              noOptionsMessage={() =>
                                categoryId
                                  ? "No sub categories found"
                                  : "Select category first"
                              }
                            />
                          </div>
                          <div className="w-full">
                            <label className="form-label mb-0">
                              ChildCategory{" "}
                              <span className="text-red-500">*</span>
                            </label>
                            {/* ChildCategory Select2 */}
                            <Select2
                              className="react-select"
                              classNamePrefix="select"
                              placeholder={
                                subCategoryId
                                  ? "ChildCategory"
                                  : "Select sub category first"
                              }
                              options={
                                childcategories?.filter(
                                  (chi) =>
                                    String(chi?.subCateId) ===
                                    String(subCategoryId),
                                ) || []
                              }
                              value={
                                childcategories.find(
                                  (chi) =>
                                    String(chi.value) ===
                                    String(childCategoryId),
                                ) || null
                              }
                              onChange={(selectedOption) =>
                                setChildCategoryId(
                                  String(selectedOption?.value ?? ""),
                                )
                              }
                              isDisabled={!subCategoryId}
                              required
                              noOptionsMessage={() =>
                                subCategoryId
                                  ? "No child categories found"
                                  : "Select sub category first"
                              }
                            />
                          </div>
                          <div className="w-full">
                            <label className="form-label mb-0">
                              Brand Name
                            </label>
                            <Select2
                              className="react-select"
                              classNamePrefix="select"
                              placeholder={
                                categoryId ? "Brand" : "Select category first"
                              }
                              options={brands}
                              value={
                                brands.find(
                                  (bnd) =>
                                    bnd.value === String(addBrandName) ||
                                    bnd.label ===
                                      (details?.brand?.name ??
                                        details?.brandName ??
                                        ""),
                                ) || null
                              }
                              onChange={(selectedOption) =>
                                setAddBrandName(
                                  String(selectedOption?.value || ""),
                                )
                              }
                              isDisabled={!categoryId}
                              noOptionsMessage={() =>
                                categoryId
                                  ? "No brands found for this category"
                                  : "Select a category first"
                              }
                              styles={{
                                container: (provided) => ({
                                  ...provided,
                                  width: "100%",
                                }),
                                singleValue: (provided) => ({
                                  ...provided,
                                  whiteSpace: "nowrap",
                                }),
                              }}
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-1">
                          <div className="w-full">
                            <label className="form-label mb-0">
                              Product Name{" "}
                              <span className="text-red-500">*</span>
                            </label>
                            <Textinput
                              className="whitespace-nowrap text-xs"
                              placeholder="Product Name"
                              classLabel="mb-1 text-sm text-gray-600 font-medium"
                              value={productName}
                              onChange={(e) => setProductName(e.target.value)}
                              required
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="w-full">
                            <label className="form-label mb-0">
                              Product Short Name
                            </label>
                            <Textinput
                              className="whitespace-nowrap text-xs"
                              placeholder="Product Short Name"
                              classLabel="mb-1 text-sm text-gray-600 font-medium"
                              value={shortName}
                              onChange={(e) => setShortName(e.target.value)}
                            />
                          </div>
                          <div className="w-full">
                            <label className="form-label mb-0">
                              Old Product ID
                            </label>
                            <Textinput
                              className="whitespace-nowrap text-xs"
                              placeholder="Old Product ID"
                              classLabel="mb-1 text-sm text-gray-600 font-medium"
                              value={oldProductId}
                              onChange={(e) => setOldProductId(e.target.value)}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                          {/* Section Title */}
                          <div className="col-span-2 sm:col-span-4">
                            <h6 className="form-label mb-2">
                              Product Features
                            </h6>
                          </div>
                          <div className="flex w-full items-center gap-1">
                            <Checkbox
                              label="SN"
                              type="checkbox"
                              value={sn}
                              onChange={() => setSn(!sn)}
                              activeClass="outline-1 outline-primary-500 bg-primary-500"
                            />
                            <InfoTooltip content="এই পণ্যটির জন্য সিরিয়াল নম্বর তৈরি বা ট্র্যাক করতে চাইলে চেক বক্স এ টিক দিন।" />
                          </div>

                          <div className="flex w-full items-center gap-1">
                            <Checkbox
                              label="Qr Code"
                              type="checkbox"
                              value={qrCode}
                              onChange={() => setQrCode(!qrCode)}
                              activeClass="outline-1 outline-primary-500 bg-primary-500"
                            />
                            <InfoTooltip content="এই পণ্যটির জন্য QR কোড তৈরি ও স্ক্যানিং সুবিধা চালু করতে চাইলে চেক বক্স এ টিক দিন।" />
                          </div>

                          <div className="flex w-full items-center gap-1">
                            <Checkbox
                              label="Is SaleAble"
                              type="checkbox"
                              value={isSaleAble}
                              onChange={() => setIsSaleAble(!isSaleAble)}
                              activeClass="outline-1 outline-primary-500 bg-primary-500"
                            />
                            <InfoTooltip content="এই পণ্যটি গ্রাহকের কাছে বিক্রয়যোগ্য হলে চেক বক্স এ টিক দিন।" />
                          </div>

                          <div className="flex w-full items-center gap-1">
                            <Checkbox
                              label="Is Raw Material"
                              value={isRawMaterial}
                              onChange={() => setIsRawMaterial(!isRawMaterial)}
                            />
                            <InfoTooltip content="উৎপাদনে ব্যবহৃত কাঁচামাল হলে চেক বক্স এ টিক দিন।" />
                          </div>
                          <div className="flex w-full items-center gap-1">
                            <Checkbox
                              label="Is Fixed Asset"
                              value={isAsset}
                              onChange={() => setIsAsset(!isAsset)}
                            />
                            <InfoTooltip content="সম্পদটি Fixed Asset হলে চেক বক্স এ টিক দিন।" />
                          </div>

                          <div className="flex w-full items-center gap-1">
                            <Checkbox
                              label="Is Scale Able"
                              value={isScaleable}
                              onChange={() => setIsScaleable(!isScaleable)}
                              disabled={!canEditUom}
                            />
                            <InfoTooltip content="ওজন মেশিনের মাধ্যমে পরিমাপ করা হয় এমন পণ্যের জন্য চেক বক্স এ টিক দিন।" />
                          </div>

                          <div className="flex w-full items-center gap-1">
                            <Checkbox
                              label="Is Foreign"
                              value={isForeign}
                              onChange={() => setIsForeign(!isForeign)}
                            />
                            <InfoTooltip content="বিদেশি পণ্য হলে এটি চেক বক্স এ টিক দিন।" />
                          </div>
                          <div className="flex w-full items-center gap-1">
                            <Checkbox
                              label="Is Personal"
                              value={isPersonal}
                              onChange={() => setIsPersonal(!isPersonal)}
                            />
                            <InfoTooltip content="ব্যক্তিগত ব্যবহারের পণ্য হলে এটি চেক বক্স এ টিক দিন।" />
                          </div>
                          <div className="flex w-full items-center gap-1">
                            <Checkbox
                              label="Is Secret Code"
                              value={isSecretCode}
                              onChange={() => setIsSecretCode(!isSecretCode)}
                            />
                            <InfoTooltip content="পণ্যটির জন্য গোপন কোড ব্যবহার করতে চাইলে চেক বক্স এ টিক দিন।" />
                          </div>

                          {isSecretCode && (
                            <div className="w-full">
                              <label className="form-label mb-0">
                                Secret Code
                              </label>
                              <Textinput
                                className="whitespace-nowrap text-xs"
                                value={secretCode}
                                onChange={(e) => setSecretCode(e.target.value)}
                              />
                            </div>
                          )}

                          <div className="flex w-full items-center gap-1">
                            <Checkbox
                              label="Batch Tracking"
                              value={hasBatchTracking}
                              onChange={() =>
                                setHasBatchTracking(!hasBatchTracking)
                              }
                            />
                            <InfoTooltip content="ব্যাচ বা লট নম্বর অনুযায়ী স্টক ট্র্যাক করতে চাইলে চেক বক্স এ টিক দিন।" />
                          </div>

                          <div className="flex w-full items-center gap-1">
                            <Checkbox
                              label="Serial Tracking"
                              value={hasSerialTracking}
                              onChange={() =>
                                setHasSerialTracking(!hasSerialTracking)
                              }
                            />
                            <InfoTooltip content="প্রতিটি আইটেমকে স্বতন্ত্র সিরিয়াল নম্বরের মাধ্যমে ট্র্যাক করতে চাইলে চেক বক্স এ টিক দিন।" />
                          </div>

                          <div className="flex w-full items-center gap-1">
                            <Checkbox
                              label="Expiry Tracking"
                              value={hasExpiryTracking}
                              onChange={() =>
                                setHasExpiryTracking(!hasExpiryTracking)
                              }
                            />
                            <InfoTooltip content="পণ্যের উৎপাদন ও মেয়াদোত্তীর্ণ তারিখ ট্র্যাক করতে চাইলে চেক বক্স এ টিক দিন।" />
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-col gap-2 rounded border-[1px] border-primary-500 p-4 md:w-[55%]">
                        <div className="grid grid-cols-3 gap-2">
                          <div className="mt-[6px] flex items-end gap-1">
                            <div className="w-full">
                              <label className="form-label mb-0">
                                Base Unit{" "}
                                <span className="text-red-500">*</span>
                              </label>
                              <Select
                                className="whitespace-nowrap text-xs"
                                classNamePrefix="select"
                                placeholder="Base unit"
                                options={uomGroupId ? groupUnitOptions : units}
                                value={unitId}
                                onChange={(e) => setUnitId(e.target.value)}
                                // disabled={!canEditUom}
                                required
                                styles={{
                                  container: (provided) => ({
                                    ...provided,
                                    width: "100%",
                                  }),
                                  singleValue: (provided) => ({
                                    ...provided,
                                    whiteSpace: "nowrap",
                                  }),
                                }}
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => setShowModal("unit")}
                              disabled={!canEditUom}
                              className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded bg-indigo-500 hover:bg-indigo-600 disabled:cursor-not-allowed disabled:opacity-50"
                              aria-label="Create Unit"
                            >
                              <PlusIcon className="h-5 w-5 text-white" />
                            </button>
                          </div>
                          <div className="w-full">
                            <label className="form-label mb-0">
                              Size Or Weight
                            </label>
                            <Textinput
                              className="whitespace-nowrap text-xs"
                              placeholder="SizeOrWeight"
                              classLabel="mb-1 text-sm text-gray-600 font-medium"
                              value={sizeOrWeight}
                              onChange={(e) => setSizeOrWeight(e.target.value)}
                            />
                          </div>
                          <div className="w-full">
                            <label className="form-label mb-0">
                              Base Price <span className="text-red-500">*</span>
                            </label>
                            <Textinput
                              className="whitespace-nowrap text-xs"
                              placeholder="Base Price"
                              classLabel="mb-1 text-sm text-gray-600 font-medium"
                              value={basePrice}
                              onChange={(e) => setBasePrice(e.target.value)}
                              required
                            />
                          </div>
                          <div className="w-full">
                            <label className="form-label mb-0">
                              Overhead Cost
                            </label>
                            <Textinput
                              type="number"
                              min="0"
                              step="0.01"
                              className="whitespace-nowrap text-xs"
                              placeholder="Overhead Cost"
                              classLabel="mb-1 text-sm text-gray-600 font-medium"
                              value={overHeadCost}
                              onChange={(e) => setOverHeadCost(e.target.value)}
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-4 gap-2">
                          {/* <div className="w-full">
                            <label className="form-label mb-0">
                              Asset Type <span className="text-red-500">*</span>
                            </label>
                            <Select
                              className="whitespace-nowrap text-xs"
                              classNamePrefix="select"
                              placeholder="Asset Type"
                              required
                              options={[
                                {
                                  label: "Current Assets",
                                  value: "Current Assets",
                                },
                                {
                                  label: "Non Current Assets",
                                  value: "Non Current Assets",
                                },
                                {
                                  label: "Fixed Assets",
                                  value: "Fixed Assets",
                                },
                              ]}
                              value={assetType}
                              onChange={(e) => setAssetType(e.target.value)}
                              styles={{
                                container: (provided) => ({
                                  ...provided,
                                  width: "100%",
                                }),
                                singleValue: (provided) => ({
                                  ...provided,
                                  whiteSpace: "nowrap",
                                }),
                              }}
                            />
                          </div> */}
                          <div className="w-full">
                            <label className="form-label mb-0">Warranty</label>
                            <Textinput
                              className="whitespace-nowrap text-xs"
                              placeholder="Warranty"
                              classLabel="mb-1 text-sm text-gray-600 font-medium"
                              value={warranty}
                              onChange={(e) => setWarranty(e.target.value)}
                            />
                          </div>
                          <div className="w-full">
                            <label className="form-label mb-0">Min Stock</label>
                            <Textinput
                              className="whitespace-nowrap text-xs"
                              placeholder="Min Stock"
                              classLabel="mb-1 text-sm text-gray-600 font-medium"
                              value={minStock}
                              onChange={(e) => setMinStock(e.target.value)}
                            />
                          </div>
                          <div className="w-full">
                            <label className="form-label mb-0">
                              Reorder Level
                            </label>
                            <Textinput
                              className="whitespace-nowrap text-xs"
                              placeholder="Reorder Level"
                              classLabel="mb-1 text-sm text-gray-600 font-medium"
                              value={reorderLevel}
                              onChange={(e) => setReorderLevel(e.target.value)}
                            />
                          </div>
                          <div className="w-full">
                            <label className="form-label mb-0">
                              Min Quantity
                            </label>
                            <Textinput
                              className="whitespace-nowrap text-xs"
                              placeholder="Min Quantity"
                              classLabel="mb-1 text-sm text-gray-600 font-medium"
                              value={minQuantity}
                              onChange={(e) => setMinQuantity(e.target.value)}
                            />
                          </div>
                          <div className="w-full">
                            <label className="form-label mb-0">
                              Monthly Depreciation %
                            </label>
                            <Textinput
                              className="whitespace-nowrap text-xs"
                              placeholder="e.g. 2.5"
                              classLabel="mb-1 text-sm text-gray-600 font-medium"
                              value={monthlyDepreciationPercent}
                              onChange={(e) =>
                                setMonthlyDepreciationPercent(e.target.value)
                              }
                            />
                          </div>
                          <div className="w-full">
                            <label className="form-label mb-0">
                              Product Form
                            </label>
                            <Textinput
                              className="whitespace-nowrap text-xs"
                              placeholder="Product Form"
                              classLabel="mb-1 text-sm text-gray-600 font-medium"
                              value={productForm}
                              onChange={(e) => setProductForm(e.target.value)}
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                          <div className="w-full">
                            <label className="form-label mb-0">Batch No</label>
                            <Textinput
                              className="whitespace-nowrap text-xs"
                              placeholder="e.g. BATCH-2026-07"
                              classLabel="mb-1 text-sm text-gray-600 font-medium"
                              value={batchNo}
                              onChange={(e) => setBatchNo(e.target.value)}
                            />
                          </div>
                        </div>
                        {uomEditContext?.isLocked ? (
                          <div
                            className={`rounded border px-3 py-2 text-sm ${
                              uomEditContext.resolvedUomGroupId
                                ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100"
                                : "border-red-300 bg-red-50 text-red-900 dark:border-red-700 dark:bg-red-950/40 dark:text-red-100"
                            }`}
                          >
                            {uomEditContext.resolvedUomGroupId ? (
                              <>
                                Base unit, UOM group, and scaleable setting are
                                locked because this product has stock or open
                                procurement. Compatible group{" "}
                                <strong>
                                  {uomEditContext.resolvedUomGroupName ||
                                    `#${uomEditContext.resolvedUomGroupId}`}
                                </strong>{" "}
                                is enforced. You may still add or remove allowed
                                units within that group (base unit must stay
                                selected).
                              </>
                            ) : (
                              <>
                                UOM cannot be changed: current base unit{" "}
                                <strong>
                                  {uomEditContext.enforcedUnitName ||
                                    `#${uomEditContext.enforcedUnitId}`}
                                </strong>{" "}
                                is not in any UOM group, but stock or
                                procurement records exist.
                              </>
                            )}
                          </div>
                        ) : null}
                        <div className="grid grid-cols-1 gap-3 rounded border border-dashed border-primary-300 p-3 sm:grid-cols-2">
                          <div className="w-full sm:col-span-2">
                            <label className="form-label mb-0 flex items-center gap-1">
                              UOM Group
                              <InfoTooltip content="পণ্যটি কোন পরিমাপ একক (যেমন: ওজন, দৈর্ঘ্য, ভলিউম) দিয়ে পরিমাপ করা হবে তা নির্বাচন করুন। এখানে একটি গ্রুপ বেছে নিলে নিচের 'Allowed Units' এ শুধু সেই গ্রুপের এককগুলো দেখা যাবে।" />
                            </label>
                            {uomGroups.length === 0 ? (
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                No UOM groups yet —{" "}
                                <Link
                                  to="/uom-group-create"
                                  className="font-medium text-primary-500 hover:underline"
                                >
                                  create one under Product Settings → UOM Groups
                                </Link>
                              </p>
                            ) : null}
                            <Select
                              options={visibleUomGroups}
                              value={uomGroupId}
                              onChange={(e) => setUomGroupId(e.target.value)}
                              placeholder="UOM group"
                              disabled={!canEditUom}
                            />
                          </div>
                          <div className="w-full sm:col-span-2">
                            <label className="form-label mb-0">
                              Allowed Units
                            </label>
                            <Select2
                              isMulti
                              options={groupUnitOptions}
                              value={groupUnitOptions.filter((option) =>
                                allowedUomIds.includes(String(option.value)),
                              )}
                              onChange={(selected) => {
                                const nextIds = (selected || []).map((entry) =>
                                  String(entry.value),
                                );
                                setAllowedUomIds(nextIds);

                                if (nextIds.length === 0) {
                                  setUomGroupId("");
                                }
                              }}
                              placeholder="Allowed units"
                              isDisabled={!canEditAllowedUnits}
                              className="text-xs"
                              classNamePrefix="select"
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-2"></div>

                        <div className="grid grid-cols-2 gap-3">
                          <div className="w-full">
                            <label className="form-label mb-0">
                              Product Images
                            </label>
                            <Fileinput
                              multiple
                              preview
                              label="Upload Images"
                              className="my-4"
                              onChange={handleNewImageChange}
                            />

                            <div className="mt-2 flex flex-wrap gap-2">
                              {existingImages.map((url) => (
                                <div key={url} className="relative">
                                  <img
                                    src={url}
                                    className="h-16 w-16 rounded border object-cover"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => removeExistingImage(url)}
                                    className="absolute -right-2 -top-2 rounded bg-red-500 px-1 text-xs text-white"
                                    aria-label="Remove image"
                                  >
                                    ✕
                                  </button>
                                </div>
                              ))}
                              {newImages.map((file, index) => (
                                <div key={index} className="relative">
                                  <img
                                    src={URL.createObjectURL(file)}
                                    className="h-16 w-16 rounded border object-cover"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => removeNewImage(index)}
                                    className="absolute -right-2 -top-2 rounded bg-red-500 px-1 text-xs text-white"
                                    aria-label="Remove image"
                                  >
                                    ✕
                                  </button>
                                </div>
                              ))}
                              {existingImages.length === 0 &&
                              newImages.length === 0 ? (
                                <p className="text-xs text-slate-400">
                                  No images uploaded yet.
                                </p>
                              ) : null}
                            </div>
                          </div>
                          <div className="w-full">
                            <label className="form-label mb-0">
                              Description
                            </label>
                            <Textarea
                              classLabel="mb-0.5 text-sm text-gray-600 font-medium"
                              placeholder="Add any extra details here..."
                              value={description}
                              onChange={(e) => setDescription(e.target.value)}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="my-2 flex justify-end">
                    <Button
                      text={"update"}
                      isLoading={uLoading}
                      disabled={uLoading}
                      className="btn-dark"
                      type="submit"
                    />
                  </div>
                </div>
              </form>
            </div>
          </div>
        </Card>
      </div>

      {/* unit modal */}
      <Modal
        title="Add Unit"
        activeModal={showModal === "unit"}
        onClose={() => setShowModal(null)}
        className="max-w-md"
        themeClass="bg-primary-500"
        labelClass="hidden"
      >
        <div className="space-y-3">
          <Textinput
            label="Unit Name"
            placeholder="Enter Unit Name"
            type="text"
            value={newUnitName}
            onChange={(e) => setNewUnitName(e.target.value)}
            required
          />
          <Textinput
            label="Quantity"
            placeholder="Enter Quantity (optional)"
            type="text"
            value={newUnitQty}
            onChange={(e) => setNewUnitQty(e.target.value)}
          />
          <Textarea
            label="Note"
            placeholder="Note Details here (optional)"
            value={newUnitNote}
            onChange={(e) => setNewUnitNote(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button
              text="Cancel"
              className="btn-outline-dark"
              type="button"
              onClick={() => setShowModal(null)}
            />
            <Button
              text="Create"
              className="btn-primary"
              type="button"
              onClick={handleAddUnit}
            />
          </div>
        </div>
      </Modal>
    </>
  );
};

export default ProductUpdate;
