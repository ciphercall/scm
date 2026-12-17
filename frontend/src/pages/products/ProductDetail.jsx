import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Button from "@/components/ui/Button";
import defaultVector from "@/assets/images/avatar/no-image.svg";
import ProductService from "@/services/ProductService";
import { ScmSectionSyncButton } from "@/components/scm";
import dayjs from "dayjs";
// Redux...Auto Sidebar Collapsed
import { handleSidebarCollapsed } from "@/store/layout";
import { useDispatch } from "react-redux";

export default function ProductDetail() {
  const { id } = useParams();
  const [details, setDetails] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [activeImage, setActiveImage] = useState();
  const [isDarkMode, setIsDarkMode] = useState(false);
  const dispatch = useDispatch();

  async function load() {
    const data = await new ProductService().getOne(id);
    setDetails(data);
  }

  // --------------------------------------Auto Sidebar Collapsed--------------------------------------------
  useEffect(() => {
    dispatch(handleSidebarCollapsed(true));
    setIsDarkMode(
      window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: dark)").matches,
    );
    return () => {
      dispatch(handleSidebarCollapsed(false));
    };
  }, [dispatch]);

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (details?.multiImage?.length) {
      setActiveImage(details.multiImage[0]); // default first image
    }
  }, [details]);

  if (!details)
    return (
      <div className="py-10 text-center text-slate-500 dark:text-slate-400">
        Loading...
      </div>
    );

  const syncProductRecord = async () => {
    setSyncing(true);
    try {
      await load();
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl p-6">
      {/* Back Button */}
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Product Details
        </h1>

        <div className="flex items-center gap-2">
          <ScmSectionSyncButton
            onClick={syncProductRecord}
            syncing={syncing}
            disabled={syncing}
            label="Sync product record"
          />
          <Link to="/products-index">
            <Button
              icon="heroicons:arrow-left"
              className="btn-sm bg-primary-600 text-white"
            />
          </Link>
        </div>
      </div>

      {/* HERO SECTION */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white/70 p-4 shadow-xl backdrop-blur-xl dark:border-slate-700/40 dark:bg-slate-900/70 sm:flex-row sm:items-start sm:gap-8 sm:p-8">
        {/* Image Handling */}
        <div className="flex flex-col gap-3 sm:block">
          {details?.multiImage?.length > 0 ? (
            <>
              {/* MAIN IMAGE (ACTIVE) */}
              <img
                src={activeImage}
                onError={(e) => (e.target.src = defaultVector)}
                className="h-40 w-40 rounded-2xl border border-slate-200 object-cover shadow-xl dark:border-slate-700/40"
              />

              {/* THUMBNAILS */}
              <div className="mt-3 flex gap-2 overflow-x-auto">
                {details.multiImage.map((img, index) => (
                  <img
                    key={index}
                    src={img}
                    onClick={() => setActiveImage(img)}
                    onError={(e) => (e.target.src = defaultVector)}
                    className={`h-14 w-14 cursor-pointer rounded-lg border object-cover transition hover:scale-105 ${activeImage === img ? "border-blue-500 ring-2 ring-blue-500" : "border-slate-200 dark:border-slate-700/40"} `}
                  />
                ))}
              </div>
            </>
          ) : (
            <img
              src={defaultVector}
              className="h-40 w-40 rounded-2xl border border-slate-200 object-cover shadow-xl dark:border-slate-700/40"
            />
          )}
        </div>

        {/* Right Info */}
        <div className="min-w-0 flex-1">
          <h2 className="mb-2 break-words text-xl font-semibold text-slate-900 dark:text-white">
            {details?.productName}
          </h2>

          <p className="mb-4 text-slate-600 dark:text-slate-400">
            {details?.shortName || "No short name available"}
          </p>

          <div className="mt-4 flex flex-wrap gap-2 sm:gap-4">
            <Meta
              label="Brand"
              value={details?.brand?.name || details?.brandName}
            />
            <Meta label="Category" value={details?.category?.name} />
            <Meta label="Type" value={details?.productType} />
            <Meta label="Base Price" value={details?.basePrice} />
          </div>
        </div>
      </div>

      {/* Details Grid */}
      <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-2">
        <Section title="Category & Unit Details">
          <Row label="Company" value={details?.company?.nameEn} />
          <Row label="Category" value={details?.category?.name} />
          <Row
            label="Sub Category"
            value={details?.subCategory?.subCategoryName}
          />
          <Row
            label="Child Category"
            value={details?.childCategory?.childCategoryName}
          />
          <Row label="Unit" value={details?.unit?.name} />
          <Row label="Asset Type" value={details?.assetType} />
        </Section>

        <Section title="Stock & Identification">
          <Row label="Size / Weight" value={details?.sizeOrWeight} />
          <Row label="Batch No" value={details?.batchNo} />
          <Row label="Minimum Stock" value={details?.minStock} />
          <Row label="Reorder Level" value={details?.reorderLevel} />
          <Row label="Min Quantity" value={details?.minQuantity} />
          <Row
            label="Monthly Depreciation %"
            value={details?.monthlyDepreciationPercent}
          />
          <Row label="Old Product ID" value={details?.oldProductId} />
          <Row label="Serial Number" value={details?.sn ? "Yes" : "No"} />
          <Row label="QR Code" value={details?.qrCode ? "Yes" : "No"} />
          <Row label="Is SaleAble" value={details?.isSaleAble ? "Yes" : "No"} />
          <Row
            label="is Raw Material"
            value={details?.isRawMaterial ? "Yes" : "No"}
          />
          <Row
            label="is Scale Able"
            value={details?.isScaleable ? "Yes" : "No"}
          />
          <Row label="is Foreign" value={details?.isForeign ? "Yes" : "No"} />
          <Row label="is Personal" value={details?.isPersonal ? "Yes" : "No"} />
        </Section>

        <Section title="Pricing & Warranty">
          <Row label="Base Price" value={details?.basePrice} />
          <Row label="Product Form" value={details?.productForm} />
          <Row label="Warranty" value={details?.warranty} />
        </Section>

        <Section title="System Information">
          <Row label="Created By" value={details?.crBy} />
          <Row label="Approved By" value={details?.appBy} />
          <Row label="Status" value={details?.status} />
        </Section>
      </div>

      {/* Description Section */}
      <Section title="Description" className="mt-8">
        <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          {details?.description || "No description provided."}
        </p>
      </Section>
    </div>
  );
}

/* ================================
      Reusable Components
=================================*/

const Section = ({ title, children, className }) => (
  <div
    className={`rounded-2xl border border-slate-200 bg-white/70 p-6 shadow-xl backdrop-blur-xl dark:border-slate-700/40 dark:bg-slate-900/70 ${className}`}
  >
    <h3 className="mb-4 text-xl font-semibold text-slate-900 dark:text-white">
      {title}
    </h3>
    <div className="space-y-3">{children}</div>
  </div>
);

const Row = ({ label, value }) => (
  <div className="flex justify-between border-b border-slate-100 pb-2 dark:border-slate-700/40">
    <span className="text-slate-500 dark:text-slate-400">{label}</span>
    <span className="font-medium text-slate-800 dark:text-slate-200">
      {value || "-"}
    </span>
  </div>
);

const Meta = ({ label, value }) => (
  <div className="rounded-full border border-slate-200 bg-slate-50 px-4 py-1 text-sm text-slate-700 dark:border-slate-700/50 dark:bg-slate-800 dark:text-slate-300">
    <span className="font-semibold">{label}: </span>
    {value || "-"}
  </div>
);
