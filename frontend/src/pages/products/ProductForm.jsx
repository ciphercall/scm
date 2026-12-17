import React, { useEffect, useMemo, useState, useRef } from "react";
import Select from "@/components/ui/Select";
import Select2 from "react-select";
import Textinput from "@/components/ui/Textinput";
import Fileinput from "@/components/ui/Fileinput";
import Textarea from "@/components/ui/Textarea";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Icon from "@/components/ui/Icon";
import { PlusIcon } from "@heroicons/react/16/solid";
import Modal from "@/components/ui/Modal";
import { toast } from "react-toastify";
import { Link, useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import Alert from "@/components/ui/Alert";
import Checkbox from "@/components/ui/Checkbox";
import ProductService from "@/services/ProductService";
import CategoryService from "@/services/CategoryService";
import SubCategoryService from "@/services/SubCategoryService";
import ChildCategoryService from "@/services/ChildCategoryService";
import UnitService from "@/services/UnitService";
import CompanyService from "@/services/CompanyService";
import ChildCategoryProductsTable from "./components/modals/ChildCategoryProductsTable";

import CategoryModal from "./components/modals/CategoryModal";
import SubCategoryModal from "./components/modals/SubCategoryModal";
import ChildCategoryModal from "./components/modals/ChildCategoryModal";
import BrandModal from "./components/modals/BrandModal";
import UomGroupModal from "./components/modals/UomGroupModal";
import Tooltip from "@/components/ui/Tooltip";

// Redux
import { handleSidebarCollapsed } from "@/store/layout";
import { useDispatch } from "react-redux";
import BrandService from "@/services/BrandService";
import UomGroupService from "@/services/UomGroupService";
import { SearchableSelect } from "@/components/ui/FromField";
import { getErrorMessage } from "@/lib/errorEnvelope";

const ProductForm = () => {
  //
  const [showModal, setShowModal] = useState(null); // category / sub / child / brand
  const [newName, setNewName] = useState("");
  const [newPrefix, setNewPrefix] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [newUnitQty, setNewUnitQty] = useState("");
  const [newUnitNote, setNewUnitNote] = useState("");

  // Category/Sub/Child Add Handler
  const handleAddNew = async () => {
    try {
      // Unit has its own shape (no prefix field), so validate it separately
      if (showModal === "unit") {
        if (!newName) {
          toast.error("Please enter a unit name");
          return;
        }

        const payload = new FormData();
        payload.append("name", newName);
        payload.append("qty", newUnitQty || "");
        payload.append("note", newUnitNote || "");
        payload.append("status", "");

        const created = await new UnitService().create(payload);
        toast.success("✅ Unit added successfully!");
        await getSupplements();
        if (created?.id) setUnitId(created.id);

        setNewName("");
        setNewUnitQty("");
        setNewUnitNote("");
        setShowModal(null);
        return;
      }

      if (!newName || !newPrefix) {
        toast.error("Please fill both fields");
        return;
      }

      if (showModal === "category") {
        await new CategoryService().create({
          name: newName,
          cPrefix: newPrefix,
          companyId: companyId,
        });
        toast.success("✅ Category added successfully!");
        getSupplements();
      } else if (showModal === "subcategory") {
        await new SubCategoryService().create({
          subCategoryName: newName,
          sPrefix: newPrefix,
          categoryId: categoryId,
        });
        toast.success("✅ SubCategory added successfully!");
        getSupplements();
      } else if (showModal === "childcategory") {
        await new ChildCategoryService().create({
          childCategoryName: newName,
          chPrefix: newPrefix,
          subCategoryId: subCategoryId,
        });
        toast.success("✅ ChildCategory added successfully!");
        getSupplements();
      } else if (showModal === "brand") {
        await new BrandService().create({
          categoryId: categoryId,
          name: newName,
          contactNumber: contactNumber,
          description: description,
        });
        toast.success("✅ Brand added successfully!");
        getSupplements();
      }

      setNewName("");
      setNewPrefix("");
      setShowModal(null);
    } catch (err) {
      console.log(err);
      toast.error("Failed to add new item");
    }
  };

  //
  // Supplementary form states
  const [companies, setCompanies] = useState([]);
  const [categories, setCategories] = useState([]);
  const [subcategories, setSubCategories] = useState([]);
  const [childcategories, setChildCategories] = useState([]);
  const [units, setUnits] = useState([]);
  const [brands, setBrands] = useState([]);

  // UX
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [valMsgs, setValMsgs] = useState({});

  const [productName, setProductName] = useState("");
  const [productType, setProductType] = useState("");
  const [sn, setSn] = useState(false);
  const [qrCode, setQrCode] = useState(false);
  const [isSaleAble, setIsSaleAble] = useState(false);
  const [assetType, setAssetType] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [subCategoryId, setSubCategoryId] = useState("");
  const [childCategoryId, setChildCategoryId] = useState("");
  const [unitId, setUnitId] = useState("");
  // const [image, setImage] = useState(null);
  const [multiImages, setMultiImages] = useState([]);
  const [isAsset, setIsAsset] = useState(false);
  const [isForeign, setIsForeign] = useState(false);
  const [isPersonal, setIsPersonal] = useState(false);
  const [isSecretCode, setIsSecretCode] = useState(false);
  const [secretCode, setSecretCode] = useState("");
  const [basePrice, setBasePrice] = useState("");
  const [overHeadCost, setOverHeadCost] = useState("");
  const [sizeOrWeight, setSizeOrWeight] = useState("0");
  const [shortName, setShortName] = useState("");
  const [oldProductId, setOldProductId] = useState("");
  const [addBrandName, setAddBrandName] = useState("");
  const [productForm, setProductForm] = useState("");
  const [minStock, setMinStock] = useState("0");
  const [reorderLevel, setReorderLevel] = useState("0");
  const [minQuantity, setMinQuantity] = useState("0");
  const [monthlyDepreciationPercent, setMonthlyDepreciationPercent] =
    useState("");
  const [description, setDescription] = useState("");
  const [hasBatchTracking, setHasBatchTracking] = useState(false);
  const [hasSerialTracking, setHasSerialTracking] = useState(false);
  const [hasExpiryTracking, setHasExpiryTracking] = useState(false);
  const [isRawMaterial, setIsRawMaterial] = useState(false);
  const [isScaleable, setIsScaleable] = useState(false);
  const [uomGroupId, setUomGroupId] = useState("");
  const [uomGroups, setUomGroups] = useState([]);
  const [groupUnitOptions, setGroupUnitOptions] = useState([]);
  const [allowedUomIds, setAllowedUomIds] = useState([]);
  const navigate = useNavigate();
  const [isDarkMode, setIsDarkMode] = useState(false);
  const dispatch = useDispatch();
  const [refreshing, setRefreshing] = useState(false);

  const [productId, setProductId] = useState("");

  const [duplicateInfo, setDuplicateInfo] = useState(null);
  const fieldCheckDebounce = useRef(null);

  const checkProductFieldUniqueness = (rawValue, field) => {
    clearTimeout(fieldCheckDebounce.current);
    setDuplicateInfo((prev) => (prev?.field === field ? null : prev));

    const value =
      typeof rawValue === "string" ? rawValue : (rawValue ?? "").toString();
    const trimmed = value.trim();
    if (trimmed.length < 2) return;

    fieldCheckDebounce.current = setTimeout(async () => {
      try {
        const res = await new ProductService().checkDuplicate({
          field,
          value: trimmed,
          exclude_id: null,
        });
        if (res?.exists && res?.product) {
          setDuplicateInfo({ field, product: res.product });
        } else {
          setDuplicateInfo((prev) => (prev?.field === field ? null : prev));
        }
      } catch (error) {
        // The duplicate check failing must not silently allow a duplicate name.
        toast.warn(
          `Could not verify whether this ${field} already exists (${getErrorMessage(error, "lookup failed")}). You can still save.`,
          { toastId: "dup-check-failed" },
        );
      }
    }, 500);
  };

  useEffect(() => {
    const fetchLatestId = async () => {
      try {
        const productService = new ProductService();
        const nextId = await productService.getLatestProductId();
        if (nextId) setProductId(nextId);
      } catch (err) {
        console.error("Error fetching latest product ID:", err);
      }
    };

    fetchLatestId();
  }, []);

  const handleSubCategoryChange = (e) => {
    const subId = e?.value || "";
    setSubCategoryId(subId);
    setChildCategoryId("");

    const selectedSub = subcategories.find(
      (s) => s.value === parseInt(subId, 10),
    );
    if (!selectedSub) return;

    const prefix = selectedSub.label.split("-").pop().trim();

    setProductId((prev) => {
      const baseId = prev.replace(/[A-Za-z]+$/, "");
      // return baseId + prefix;
      return prefix + baseId;
    });
  };

  const handleCategoryChange = (selectedOption) => {
    const nextCategoryId = selectedOption?.value || "";
    setCategoryId(nextCategoryId);
    setSubCategoryId("");
    setChildCategoryId("");
    setAddBrandName("");
  };

  const handleMultiImageChange = (e) => {
    const files = Array.from(e.target.files || []);
    setMultiImages((prev) => [...prev, ...files]);
  };

  const removeMultiImage = (index) => {
    setMultiImages((prev) => prev.filter((_, i) => i !== index));
  };

  const handlePrev = () => {
    setStepNumber(stepNumber - 1);
  };

  const handleCreate = async (e) => {
    e.preventDefault();

    // if (!String(addBrandName || "").trim()) {
    //   Swal.fire({
    //     title: "Brand Required",
    //     text: "Select a brand from the chosen category before creating the product.",
    //     icon: "warning",
    //   });
    //   return;
    // }

    setLoading(true);
    try {
      setSuccess("");
      setError("");
      setValMsgs({});

      const payload = new FormData();
      payload.append("productName", productName);
      payload.append("productType", productType);
      payload.append("sn", sn ? "true" : "false");
      payload.append("qrCode", qrCode ? "true" : "false");
      payload.append("isSaleAble", isSaleAble ? "true" : "false");
      // payload.append("assetType", assetType);
      payload.append("companyId", companyId);
      payload.append("categoryId", categoryId);
      payload.append("subCategoryId", subCategoryId);
      payload.append("childCategoryId", childCategoryId);
      payload.append("unitId", unitId);
      // if (image) payload.append("image", image);
      multiImages.forEach((file) => {
        payload.append("multiImage[]", file);
      });
      payload.append("basePrice", basePrice);
      payload.append("overHeadCost", overHeadCost === "" ? 0 : overHeadCost);
      payload.append("sizeOrWeight", sizeOrWeight);
      payload.append("shortName", shortName);
      payload.append("oldProductId", oldProductId);
      payload.append("brandId", addBrandName);
      payload.append("productForm", productForm);
      payload.append("minStock", minStock);
      payload.append("reorderLevel", reorderLevel);
      payload.append("minQuantity", minQuantity);
      payload.append("monthlyDepreciationPercent", monthlyDepreciationPercent);
      payload.append("description", description);
      payload.append("hasBatchTracking", hasBatchTracking ? 1 : 0);
      payload.append("hasSerialTracking", hasSerialTracking ? 1 : 0);
      payload.append("hasExpiryTracking", hasExpiryTracking ? 1 : 0);
      payload.append("isRawMaterial", isRawMaterial ? 1 : 0);
      payload.append("isScaleable", isScaleable ? 1 : 0);
      payload.append("isAsset", isAsset ? 1 : 0);
      if (uomGroupId) {
        payload.append("uomGroupId", uomGroupId);
        allowedUomIds.forEach((entry) =>
          payload.append("allowedUomIds[]", entry),
        );
      }
      payload.append("isForeign", isForeign ? "1" : "0");
      payload.append("isPersonal", isPersonal ? "1" : "0");
      payload.append("isSecretCode", isSecretCode ? "1" : "0");
      payload.append("secretCode", isSecretCode ? secretCode : "");
      // const data = await new ProductService().create(payload);
      // const msg = "Product added successfully!";
      // setSuccess(msg);
      // toast.success(msg);
      // navigate("/products-index");

      const confirm = await Swal.fire({
        title: "Create Product?",
        text: "Are you sure you want to create this product?",
        icon: "question",
        showCancelButton: true,
        confirmButtonColor: "#3085d6",
        cancelButtonColor: "#d33",
        confirmButtonText: "Yes, create it!",
      });

      if (!confirm.isConfirmed) {
        setLoading(false);
        return;
      }

      const res = await new ProductService().create(payload);

      await Swal.fire({
        title: "Created!",
        text: res?.message || "Product created successfully!",
        icon: "success",
        timer: 1500,
        showConfirmButton: false,
      });

      navigate("/products-index");
    } catch (err) {
      console.log(err);
      setError(
        getErrorMessage(
          err,
          "Could not save your changes. Check the highlighted fields and try again.",
        ),
      );
      setValMsgs(err?.response?.data?.errors);
      Swal.fire({
        title: "Error!",
        text: err?.response?.data?.message || "Failed to create product",
        icon: "error",
      });
    }
    setLoading(false);
  };

  const resetFormFields = () => {
    setProductName("");
    setProductType("");
    setSn(false);
    setQrCode(false);
    setIsSaleAble(false);
    setAssetType("");
    setCompanyId("");
    setCategoryId("");
    setSubCategoryId("");
    setChildCategoryId("");
    setUnitId("");
    // setImage(null);
    setMultiImages([]);
    setBasePrice("");
    setOverHeadCost("");
    setSizeOrWeight("");
    setShortName("");
    setOldProductId("");
    setAddBrandName("");
    setProductForm("");
    setMinStock("0");
    setReorderLevel("0");
    setMinQuantity("0");
    setDescription("");
    setIsRawMaterial(false);
    setIsScaleable(false);
    setUomGroupId("");
    setGroupUnitOptions([]);
    setAllowedUomIds([]);
    setIsForeign(false);
  };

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
          label: cat?.name || "",
          value: cat?.id,
        })) || [],
      );
    }

    if (subRes.status === "fulfilled") {
      setSubCategories(
        subRes.value?.map((sub) => ({
          label: sub?.subCategoryName || sub?.label || "",
          value: sub?.id,
          cateId: sub?.categoryId, // was: sub?.category?.id
        })) || [],
      );
    }

    if (chiRes.status === "fulfilled") {
      setChildCategories(
        chiRes.value?.map((chi) => ({
          label: chi?.childCategoryName || "",
          value: chi?.id,
          subCateId: chi?.subCategoryId, // was: chi?.subCategory?.id
        })) || [],
      );
    }

    if (uniRes.status === "fulfilled") {
      setUnits(
        uniRes.value?.map((uni) => ({
          label: uni?.name,
          value: uni?.id,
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

    setCompanyId(3);
  }

  const handleRefresh = async () => {
    try {
      setRefreshing(true);

      resetFormFields();

      await getSupplements();

      const nextId = await new ProductService().getLatestProductId();
      if (nextId) {
        setProductId(nextId);
      }

      toast.success("Form refreshed successfully");
    } catch (err) {
      console.error(err);
      toast.error("Failed to refresh form");
    } finally {
      setRefreshing(false);
    }
  };

  async function loadUomGroups() {
    try {
      const groups = await new UomGroupService().getSelector();
      setUomGroups(
        (groups || []).map((group) => ({
          label: group?.name,
          value: String(group?.id),
        })),
      );
    } catch (error) {
      console.error("Failed to load UOM groups:", error);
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

      setAllowedUomIds(filteredOptions.map((option) => option.value));
    } catch (error) {
      console.error("Failed to load UOM group units:", error);
      setGroupUnitOptions([]);
      setAllowedUomIds([]);
    }
  }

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

  useEffect(() => {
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

  useEffect(() => {
    const selectedCategory = categories.find(
      (cat) => cat.value === parseInt(categoryId),
    );
    const selectedSubCategory = subcategories.find(
      (sub) => sub.value === parseInt(subCategoryId),
    );
    const selectedChildCategory = childcategories.find(
      (child) => child.value === parseInt(childCategoryId),
    );

    const categoryName = selectedCategory?.label || "";
    const subCategoryName = selectedSubCategory?.label || "";
    const childCategoryName = selectedChildCategory?.label || "";

    const generatedProductName =
      `${categoryName} ${subCategoryName} ${childCategoryName}`.trim();
    setProductName(generatedProductName);

    checkProductFieldUniqueness(generatedProductName, "productName");
  }, [
    categoryId,
    subCategoryId,
    childCategoryId,
    categories,
    subcategories,
    childcategories,
  ]);

  const selectedCategoryLabel =
    categories.find(
      (category) => String(category?.value) === String(categoryId),
    )?.label || "";

  const selectedSubCategoryLabel =
    subcategories.find((sub) => String(sub?.value) === String(subCategoryId))
      ?.label || "";

  const selectedChildCategoryLabel =
    childcategories.find(
      (child) => String(child?.value) === String(childCategoryId),
    )?.label || "";

  return (
    <>
      <div className="my-2 flex justify-end gap-4">
        <Link to="/products-index">
          <Button
            // text="Back"
            icon="heroicons:arrow-left"
            className="btn-sm bg-primary-500"
          />
        </Link>
      </div>
      <div className="mb-6">
        <ChildCategoryProductsTable
          categoryId={categoryId}
          subCategoryId={subCategoryId}
          childCategoryId={childCategoryId}
          categoryName={selectedCategoryLabel}
          subCategoryName={selectedSubCategoryLabel}
          childCategoryName={selectedChildCategoryLabel}
        />
      </div>
      {/* <Card title="Create Product"> */}
      <Card>
        <div>
          <div className="content-box">
            <div className="mb-4 flex w-full items-center justify-between border-b border-gray-600 pb-2">
              <div className="rounded-md bg-primary-600 px-4 py-1 text-sm font-bold text-white shadow">
                Product ID: {productId || "----"}
              </div>

              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                className="flex h-10 w-10 items-center justify-center rounded-md border border-slate-600 bg-slate-800 text-white transition hover:bg-primary-600 disabled:cursor-not-allowed"
                title="Refresh Form"
              >
                <Icon
                  icon="heroicons:arrow-path"
                  className={`h-5 w-5 ${refreshing ? "animate-spin" : ""}`}
                />
              </button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="flex min-h-screen flex-col">
                <div className="flex items-center justify-between bg-white p-4 shadow dark:bg-[#0F172A]">
                  <div className="flex w-full flex-col gap-x-6 gap-y-4 md:flex-row">
                    <div className="flex flex-col gap-2 rounded border-[1px] border-primary-500 p-4 md:w-[45%]">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div className="w-full">
                          <label className="form-label mb-0">
                            Product Type
                          </label>
                          <Select
                            className="whitespace-nowrap text-xs"
                            classNamePrefix="select"
                            placeholder="Product Type"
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
                        <div className="mt-[6px] flex items-end gap-1">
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
                                  (cat) => cat.value === categoryId,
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
                          <button
                            type="button"
                            onClick={() => setShowModal("category")}
                            className="flex h-[38px] w-[38px] items-center justify-center rounded bg-indigo-500 hover:bg-indigo-600"
                          >
                            <PlusIcon className="h-5 w-5 text-white" />
                          </button>
                        </div>
                        <div className="mt-[6px] flex items-end gap-1">
                          <div className="w-full">
                            <label className="form-label mb-0">
                              SubCategory{" "}
                              <span className="text-red-500">*</span>
                            </label>
                            <Select2
                              className="react-select"
                              classNamePrefix="select"
                              placeholder="SubCategory"
                              options={subcategories?.filter(
                                (sub) => sub?.cateId === parseInt(categoryId),
                              )}
                              value={
                                subcategories.find(
                                  (sub) => sub.value === subCategoryId,
                                ) || null
                              }
                              onChange={handleSubCategoryChange}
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
                            onClick={() => setShowModal("subcategory")}
                            className="flex h-[38px] w-[38px] items-center justify-center rounded bg-indigo-500 hover:bg-indigo-600"
                          >
                            <PlusIcon className="h-5 w-5 text-white" />
                          </button>
                        </div>
                        <div className="mt-[6px] flex items-end gap-1">
                          <div className="w-full">
                            <label className="form-label mb-0">
                              ChildCategory{" "}
                              <span className="text-red-500">*</span>
                            </label>
                            <Select2
                              className="react-select"
                              classNamePrefix="select"
                              placeholder="ChildCategory"
                              options={childcategories?.filter(
                                (chi) =>
                                  chi?.subCateId === parseInt(subCategoryId),
                              )}
                              value={
                                childcategories.find(
                                  (chi) => chi.value === childCategoryId,
                                ) || null
                              }
                              onChange={(selectedOption) =>
                                setChildCategoryId(selectedOption?.value || "")
                              }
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
                            onClick={() => setShowModal("childcategory")}
                            className="flex h-[38px] w-[38px] items-center justify-center rounded bg-indigo-500 hover:bg-indigo-600"
                          >
                            <PlusIcon className="h-5 w-5 text-white" />
                          </button>
                        </div>
                        <div className="mt-[6px] flex items-end gap-1">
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
                                  (bnd) => bnd.value === String(addBrandName),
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
                          <button
                            type="button"
                            onClick={() => {
                              if (!categoryId) {
                                toast.error(
                                  "Select a category before adding a brand.",
                                );
                                return;
                              }

                              setShowModal("brand");
                            }}
                            className="flex h-[38px] w-[38px] items-center justify-center rounded bg-indigo-500 hover:bg-indigo-600"
                          >
                            <PlusIcon className="h-5 w-5 text-white" />
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-1">
                        <div className="w-full">
                          <label className="form-label mb-0">
                            Product Name <span className="text-red-500">*</span>
                          </label>
                          <Textinput
                            className="whitespace-nowrap text-xs"
                            placeholder="e.g. Broiler Feed 50kg Bag"
                            classLabel="mb-1 text-sm text-gray-600 font-medium"
                            value={productName}
                            onChange={(e) => {
                              setProductName(e.target.value);
                              checkProductFieldUniqueness(
                                e.target.value,
                                "productName",
                              );
                            }}
                            required
                          />
                          {duplicateInfo?.field === "productName" && (
                            <p className="mt-1 text-xs text-amber-400">
                              A product named "
                              {duplicateInfo.product.productName}" already
                              exists ({duplicateInfo.product.productId},{" "}
                              {duplicateInfo.product.status}) in{" "}
                              {duplicateInfo.product.category} /{" "}
                              {duplicateInfo.product.subCategory} /{" "}
                              {duplicateInfo.product.childCategory}.
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div className="w-full">
                          <label className="form-label mb-0">
                            Product Short Name
                          </label>
                          <Textinput
                            className="whitespace-nowrap text-xs"
                            placeholder="e.g. BRF-50KG"
                            classLabel="mb-1 text-sm text-gray-600 font-medium"
                            value={shortName}
                            onChange={(e) => {
                              setShortName(e.target.value);
                              checkProductFieldUniqueness(
                                e.target.value,
                                "shortName",
                              );
                            }}
                          />
                          {duplicateInfo?.field === "shortName" && (
                            <p className="mt-1 text-xs text-amber-400">
                              Short name "{duplicateInfo.product.shortName}" is
                              already used by{" "}
                              {duplicateInfo.product.productName} (
                              {duplicateInfo.product.productId}).
                            </p>
                          )}
                        </div>
                        <div className="w-full">
                          <label className="form-label mb-0">
                            Old Product ID
                          </label>
                          <Textinput
                            className="whitespace-nowrap text-xs"
                            placeholder="e.g. OLD-10234"
                            classLabel="mb-1 text-sm text-gray-600 font-medium"
                            value={oldProductId}
                            onChange={(e) => setOldProductId(e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        {/* Section Title */}
                        <div className="col-span-2 sm:col-span-4">
                          <h6 className="form-label mb-2">Product Features</h6>
                        </div>
                        <div className="flex w-full items-center">
                          <Checkbox
                            label={
                              <span className="flex items-center gap-1">
                                SN
                                <InfoTooltip content="এই পণ্যটির জন্য সিরিয়াল নম্বর তৈরি বা ট্র্যাক করতে চাইলে চেক বক্স এ টিক দিন।" />
                              </span>
                            }
                            type="checkbox"
                            value={sn}
                            onChange={() => setSn(!sn)}
                            activeClass="outline-1 outline-primary-500 bg-primary-500"
                          />
                        </div>

                        <div className="flex w-full items-center">
                          <Checkbox
                            label={
                              <span className="flex items-center gap-1">
                                QR Code
                                <InfoTooltip content="এই পণ্যটির জন্য QR কোড তৈরি ও স্ক্যানিং সুবিধা চালু করতে চাইলে চেক বক্স এ টিক দিন।" />
                              </span>
                            }
                            type="checkbox"
                            value={qrCode}
                            onChange={() => setQrCode(!qrCode)}
                            activeClass="outline-1 outline-primary-500 bg-primary-500"
                          />
                        </div>

                        <div className="flex w-full items-center">
                          <Checkbox
                            label={
                              <span className="flex items-center gap-1">
                                Is SaleAble
                                <InfoTooltip content="এই পণ্যটি গ্রাহকের কাছে বিক্রয়যোগ্য হলে চেক বক্স এ টিক দিন।" />
                              </span>
                            }
                            type="checkbox"
                            value={isSaleAble}
                            onChange={() => setIsSaleAble(!isSaleAble)}
                            activeClass="outline-1 outline-primary-500 bg-primary-500"
                            required
                          />
                        </div>

                        <div className="flex w-full items-center">
                          <Checkbox
                            label={
                              <span className="flex items-center gap-1">
                                Batch Tracking
                                <InfoTooltip content="ব্যাচ বা লট নম্বর অনুযায়ী স্টক ট্র্যাক করতে চাইলে চেক বক্স এ টিক দিন।" />
                              </span>
                            }
                            type="checkbox"
                            value={hasBatchTracking}
                            onChange={() =>
                              setHasBatchTracking(!hasBatchTracking)
                            }
                            activeClass="outline-1 outline-primary-500 bg-primary-500"
                          />
                        </div>

                        <div className="flex w-full items-center">
                          <Checkbox
                            label={
                              <span className="flex items-center gap-1">
                                Serial Tracking
                                <InfoTooltip content="প্রতিটি আইটেমকে স্বতন্ত্র সিরিয়াল নম্বরের মাধ্যমে ট্র্যাক করতে চাইলে চেক বক্স এ টিক দিন।" />
                              </span>
                            }
                            type="checkbox"
                            value={hasSerialTracking}
                            onChange={() =>
                              setHasSerialTracking(!hasSerialTracking)
                            }
                            activeClass="outline-1 outline-primary-500 bg-primary-500"
                          />
                        </div>

                        <div className="flex w-full items-center">
                          <Checkbox
                            label={
                              <span className="flex items-center gap-1">
                                Expiry Tracking
                                <InfoTooltip content="পণ্যের উৎপাদন ও মেয়াদোত্তীর্ণ তারিখ ট্র্যাক করতে চাইলে চেক বক্স এ টিক দিন।" />
                              </span>
                            }
                            type="checkbox"
                            value={hasExpiryTracking}
                            onChange={() =>
                              setHasExpiryTracking(!hasExpiryTracking)
                            }
                            activeClass="outline-1 outline-primary-500 bg-primary-500"
                          />
                        </div>

                        <div className="flex w-full items-center">
                          <Checkbox
                            label={
                              <span className="flex items-center gap-1">
                                Is Raw Material
                                <InfoTooltip content="উৎপাদনে ব্যবহৃত কাঁচামাল হলে চেক বক্স এ টিক দিন।" />
                              </span>
                            }
                            type="checkbox"
                            value={isRawMaterial}
                            onChange={() => setIsRawMaterial(!isRawMaterial)}
                            activeClass="outline-1 outline-primary-500 bg-primary-500"
                          />
                        </div>
                        <div className="flex w-full items-center">
                          <Checkbox
                            label={
                              <span className="flex items-center gap-1">
                                Is Fixed Asset
                                <InfoTooltip content="সম্পদটি Fixed Asset হলে চেক বক্স এ টিক দিন।" />
                              </span>
                            }
                            type="checkbox"
                            value={isAsset}
                            onChange={() => setIsAsset(!isAsset)}
                            activeClass="outline-1 outline-primary-500 bg-primary-500"
                          />
                        </div>

                        <div className="flex w-full items-center">
                          <Checkbox
                            label={
                              <span className="flex items-center gap-1">
                                Is Scaleable
                                <InfoTooltip content="ওজন মেশিনের মাধ্যমে পরিমাপ করা হয় এমন পণ্যের জন্য চেক বক্স এ টিক দিন।" />
                              </span>
                            }
                            type="checkbox"
                            value={isScaleable}
                            onChange={() => setIsScaleable(!isScaleable)}
                            activeClass="outline-1 outline-primary-500 bg-primary-500"
                          />
                        </div>
                        <div className="flex w-full items-center">
                          <Checkbox
                            label={
                              <span className="flex items-center gap-1">
                                Is Foreign
                                <InfoTooltip content="বিদেশি পণ্য হলে  চেক বক্স এ টিক দিন।" />
                              </span>
                            }
                            type="checkbox"
                            value={isForeign}
                            onChange={() => setIsForeign(!isForeign)}
                            activeClass="outline-1 outline-primary-500 bg-primary-500"
                          />
                        </div>
                        <div className="flex w-full items-center">
                          <Checkbox
                            label={
                              <span className="flex items-center gap-1">
                                Is Personal
                                <InfoTooltip content="ব্যক্তিগত ব্যবহারের পণ্য হলে চেক বক্স এ টিক দিন।" />
                              </span>
                            }
                            type="checkbox"
                            value={isPersonal}
                            onChange={() => setIsPersonal(!isPersonal)}
                            activeClass="outline-1 outline-primary-500 bg-primary-500"
                          />
                        </div>
                        <div className="flex w-full items-center">
                          <Checkbox
                            label={
                              <span className="flex items-center gap-1">
                                Is Secret Code
                                <InfoTooltip content="পণ্যটির জন্য গোপন কোড ব্যবহার করতে চাইলে চেক বক্স এ টিক দিন।" />
                              </span>
                            }
                            type="checkbox"
                            value={isSecretCode}
                            onChange={() => setIsSecretCode(!isSecretCode)}
                            activeClass="outline-1 outline-primary-500 bg-primary-500"
                          />
                        </div>

                        {isSecretCode && (
                          <div className="w-full">
                            <label className="form-label mb-0">
                              Secret Code
                            </label>
                            <Textinput
                              className="whitespace-nowrap text-xs"
                              placeholder="e.g. SC-0001"
                              classLabel="mb-1 text-sm text-gray-600 font-medium"
                              value={secretCode}
                              onChange={(e) => setSecretCode(e.target.value)}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-col gap-2 rounded border-[1px] border-primary-500 p-4 md:w-[55%]">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
                        <div className="mt-[6px] flex items-end gap-1">
                          <div className="w-full">
                            <label className="form-label mb-0">
                              Base Unit <span className="text-red-500">*</span>
                            </label>
                            <SearchableSelect
                              className="whitespace-nowrap text-xs"
                              classNamePrefix="select"
                              placeholder="Base unit"
                              options={uomGroupId ? groupUnitOptions : units}
                              value={unitId}
                              onChange={(e) => setUnitId(e.target.value)}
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
                            className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded bg-indigo-500 hover:bg-indigo-600"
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
                            placeholder="e.g. 50 (kg)"
                            classLabel="mb-1 text-sm text-gray-600 font-medium"
                            value={sizeOrWeight}
                            onChange={(e) => setSizeOrWeight(e.target.value)}
                          />
                        </div>
                        <div className="w-full">
                          <label className="form-label mb-0">
                            Base Price<span className="text-red-500">*</span>
                          </label>
                          <Textinput
                            className="whitespace-nowrap text-xs"
                            placeholder="e.g. 1250.00"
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
                            placeholder="e.g. 50.00"
                            classLabel="mb-1 text-sm text-gray-600 font-medium"
                            value={overHeadCost}
                            onChange={(e) => setOverHeadCost(e.target.value)}
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {/* <div className="w-full">
                          <label className="form-label mb-0">Asset Type <span className="text-red-500">*</span></label>
                          <Select
                            className="whitespace-nowrap text-xs"
                            classNamePrefix="select"
                            placeholder="Asset Type"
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
                            required
                          />
                        </div> */}
                        <div className="w-full">
                          <label className="form-label mb-0">Min Stock</label>
                          <Textinput
                            className="whitespace-nowrap text-xs"
                            placeholder="e.g. 100"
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
                            placeholder="e.g. 50"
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
                            placeholder="e.g. 10"
                            classLabel="mb-1 text-sm text-gray-600 font-medium"
                            value={minQuantity}
                            onChange={(e) => setMinQuantity(e.target.value)}
                          />
                        </div>
                        <div className="w-full">
                          <label className="form-label mb-0">
                            Monthly Dep %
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
                            placeholder="e.g. Bag / Bottle / Carton"
                            classLabel="mb-1 text-sm text-gray-600 font-medium"
                            value={productForm}
                            onChange={(e) => setProductForm(e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 rounded border border-dashed border-primary-300 p-3 sm:grid-cols-2">
                        <div className="w-full sm:col-span-2">
                          <label className="form-label mb-0 flex items-center gap-1">
                            UOM Group
                            <InfoTooltip content="পণ্যটি কোন পরিমাপ একক (যেমন: ওজন, দৈর্ঘ্য, ভলিউম) দিয়ে পরিমাপ করা হবে তা নির্বাচন করুন। এখানে একটি গ্রুপ বেছে নিলে নিচের 'Allowed Units' এ শুধু সেই গ্রুপের এককগুলো দেখা যাবে।" />
                          </label>
                          {uomGroups.length === 0 ? (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              No UOM groups yet — use the + button to create
                              one.
                            </p>
                          ) : null}
                          <div className="flex items-end items-center justify-center gap-1">
                            <div className="w-full">
                              <Select
                                className="whitespace-nowrap text-xs"
                                classNamePrefix="select"
                                placeholder="UOM group"
                                options={uomGroups}
                                value={uomGroupId}
                                onChange={(e) => setUomGroupId(e.target.value)}
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => setShowModal("uomgroup")}
                              className="flex h-[38px] w-[38px] items-center justify-center rounded bg-indigo-500 hover:bg-indigo-600"
                              aria-label="Create UOM group"
                            >
                              <PlusIcon className="h-5 w-5 text-white" />
                            </button>
                          </div>
                        </div>
                        <div className="w-full sm:col-span-2">
                          <label className="form-label mb-0">
                            Allowed Units
                          </label>
                          <Select2
                            isMulti
                            className="text-xs"
                            classNamePrefix="select"
                            placeholder="Allowed units"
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
                                setUnitId("");
                              }
                            }}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2"></div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {/* <div className="w-full">
                          <label className="form-label mb-0">Image</label>
                          <Fileinput
                            preview
                            selectedFile={image}
                            label={image?.name || "Image"}
                            className=""
                            onChange={(e) => setImage(e?.target?.files[0])}
                          />
                        </div> */}

                        <div className="w-full">
                          <label className="form-label mb-0">
                            Product Images
                          </label>

                          <Fileinput
                            multiple
                            preview
                            label="Upload Images"
                            onChange={handleMultiImageChange}
                          />

                          {/* preview */}
                          <div className="mt-2 flex flex-wrap gap-2">
                            {multiImages.map((file, index) => (
                              <div key={index} className="relative">
                                <img
                                  src={URL.createObjectURL(file)}
                                  className="h-16 w-16 rounded border object-cover"
                                />
                                <button
                                  type="button"
                                  onClick={() => removeMultiImage(index)}
                                  className="absolute -right-2 -top-2 rounded bg-red-500 px-1 text-xs text-white"
                                >
                                  ✕
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                        <div className="w-full">
                          <label className="form-label mb-0">Description</label>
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
                    text={"Submit"}
                    isLoading={loading}
                    disabled={loading}
                    className="btn-dark"
                    type="submit"
                  />
                </div>
              </div>
            </form>
          </div>
        </div>
      </Card>

      <CategoryModal
        activeModal={showModal === "category"}
        onClose={() => setShowModal(null)}
        newName={newName}
        newPrefix={newPrefix}
        description={description}
        companyId={companyId}
        companies={companies}
        setNewName={setNewName}
        setNewPrefix={setNewPrefix}
        setDescription={setDescription}
        setCompanyId={setCompanyId}
        getSupplements={getSupplements}
        setShowModal={setShowModal}
      />

      <SubCategoryModal
        activeModal={showModal === "subcategory"}
        onClose={() => setShowModal(null)}
        newName={newName}
        newPrefix={newPrefix}
        description={description}
        categoryId={categoryId}
        categories={categories}
        setNewName={setNewName}
        setNewPrefix={setNewPrefix}
        setDescription={setDescription}
        setCategoryId={setCategoryId}
        getSupplements={getSupplements}
        setShowModal={setShowModal}
      />

      <ChildCategoryModal
        activeModal={showModal === "childcategory"}
        onClose={() => setShowModal(null)}
        newName={newName}
        newPrefix={newPrefix}
        description={description}
        subCategoryId={subCategoryId}
        subcategories={subcategories}
        setNewName={setNewName}
        setNewPrefix={setNewPrefix}
        setDescription={setDescription}
        setSubCategoryId={setSubCategoryId}
        getSupplements={getSupplements}
        setShowModal={setShowModal}
      />

      <BrandModal
        activeModal={showModal === "brand"}
        onClose={() => setShowModal(null)}
        categoryId={categoryId}
        categoryLabel={selectedCategoryLabel}
        newName={newName}
        contactNumber={contactNumber}
        description={description}
        setNewName={setNewName}
        setContactNumber={setContactNumber}
        setDescription={setDescription}
        getSupplements={getSupplements}
        onCreated={async (createdBrand) => {
          await loadBrandsForCategory(categoryId);
          setAddBrandName(String(createdBrand?.id ?? ""));
        }}
        setShowModal={setShowModal}
      />

      <UomGroupModal
        activeModal={showModal === "uomgroup"}
        onClose={() => setShowModal(null)}
        labelClass="hidden"
        onCreated={async (createdGroup) => {
          await loadUomGroups();
          setUomGroupId(String(createdGroup?.id ?? ""));
        }}
      />

      {/* Unit modal */}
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
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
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
              onClick={handleAddNew}
            />
          </div>
        </div>
      </Modal>
    </>
  );
};

export default ProductForm;
