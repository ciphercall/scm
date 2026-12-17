import React from "react";

export function getProductBrandName(product = {}) {
  const brandObjectName = product?.brand && typeof product.brand === "object"
    ? product.brand.name || product.brand.label || product.brand.brandName || ""
    : "";

  const rawBrand =
    brandObjectName ||
    product?.brandName ||
    (typeof product?.brand === "string" ? product.brand : "") ||
    product?.addBrandName ||
    "";

  return String(rawBrand || "").trim();
}

function isSecretProduct(product = {}) {
  const raw =
    product?.isSecretCode ??
    product?.is_secret_code ??
    false;

  return (
    raw === true ||
    raw === 1 ||
    raw === "1" ||
    String(raw).toLowerCase() === "true"
  );
}

function getSecretCode(product = {}) {
  return String(
    product?.secretCode ??
    product?.secret_code ??
    "",
  ).trim();
}

function hasVisibleRealProductName(product = {}) {
  return Boolean(
    String(product?.productName ?? "").trim(),
  );
}

export function getProductBaseName(product = {}) {
  const secret = isSecretProduct(product);
  const secretCode = getSecretCode(product);

  if (secret) {
    // Authorized backend response contains productName.
    if (hasVisibleRealProductName(product)) {
      return String(product.productName).trim();
    }

    // Unauthorized user must NEVER fall back to product.name/shortName.
    return secretCode || "Secret Product";
  }

  return (
    product?.productName ||
    product?.name ||
    product?.productCode ||
    product?.productId ||
    (product?.id ? `Product ${product.id}` : "-")
  );
}

/** Catalog unit cost for manual line-item product picks (Losses & Recovery forms). */
export function resolveProductUnitCost(product = {}) {
  return Number(
    product?.unitCost ??
    product?.costPrice ??
    product?.purchasePrice ??
    product?.basePrice ??
    product?.lastPurchasePrice ??
    product?.averagePurchasePrice ??
    0,
  );
}

/** Selector rows may omit prices; fall back to GET /products/:id when cost is still 0. */
export async function resolveProductUnitCostFromCatalog(
  product,
  productId,
  productService,
) {
  const fromList = resolveProductUnitCost(product);
  if (fromList > 0) {
    return fromList;
  }

  const id = productId ?? product?.id;
  if (!id || !productService?.getOne) {
    return 0;
  }

  try {
    const full = await productService.getOne(id);
    return resolveProductUnitCost(full);
  } catch {
    return 0;
  }
}

export function formatProductDisplayName(product = {}) {
  const {
    category,
    subCategory,
    baseName,
    code,
    shortName,
    isSecret,
    secretCode,
    realProductName,
  } = getProductDisplayParts(product);

  if (isSecret) {
    const names = [];

    if (secretCode) {
      names.push(`Secret: ${secretCode}`);
    }

    if (realProductName) {
      names.push(`Product: ${realProductName}`);
    }

    if (code) {
      names.push(`(${code})`);
    }

    const hierarchy = [category, subCategory]
      .filter(Boolean)
      .join(" - ");

    if (hierarchy) {
      names.push(hierarchy);
    }

    return names.join(" ") || "Secret Product";
  }

  const namePart =
    code
      ? `${baseName}(${code})`
      : baseName;

  const parts = [
    namePart,
    category,
    subCategory,
  ].filter(Boolean);

  let label = parts.join("-") || "-";

  if (
    shortName &&
    !label
      .toLowerCase()
      .includes(shortName.toLowerCase())
  ) {
    label = `${label} · ${shortName}`;
  }

  return label;
}



export function formatProductDisplayNameAvailable(product = {}) {
  const category =
    product?.category?.name ||
    product?.categoryName ||
    "";

  const subCategory =
    product?.subCategory?.subCategoryName ||
    product?.subCategoryName ||
    "";

  let baseName = getProductBaseName(product);

  baseName = baseName.replace(/[-()]+$/g, "").trim();

  const parts = [
    category,
    subCategory,
    baseName,
  ].filter(Boolean);

  let label = parts.join(" → ") || "-";

  const shortName = String(product?.shortName || "").trim();
  const baseNameNormalized = String(baseName || "").trim().toLowerCase();

  if (
    shortName
    && shortName.toLowerCase() !== baseNameNormalized
    && !label.toLowerCase().includes(shortName.toLowerCase())
  ) {
    label = `${label} · ${shortName}`;
  }

  return label;
}


/**
 * Single source of truth for the pieces that make up a product's display
 * label (name(code) - category - subCategory · shortName). Both the plain
 * text label (formatProductDisplayName) and the colored option-node renderer
 * (renderProductOptionLabel) build off this so they can never drift apart.
 */
export function getProductDisplayParts(product = {}) {
  const secret = isSecretProduct(product);
  const secretCode = getSecretCode(product);
  const canSeeRealName =
    secret && hasVisibleRealProductName(product);

  const category =
    product?.category?.name ||
    product?.categoryName ||
    "";

  const subCategory =
    product?.subCategory?.subCategoryName ||
    product?.subCategoryName ||
    "";

  const code =
    product?.productId ||
    product?.sku ||
    product?.productCode ||
    product?.code ||
    "";

  // ---------------------------------------------------
  // SECRET PRODUCT
  // ---------------------------------------------------
  if (secret) {
    return {
      category,
      subCategory,

      // For compatibility with existing formatters
      baseName: canSeeRealName
        ? String(product.productName).trim()
        : secretCode || "Secret Product",

      code,

      // New explicit secret-product fields
      isSecret: true,
      secretCode,
      realProductName: canSeeRealName
        ? String(product.productName).trim()
        : "",

      // Do not expose shortName when real name is hidden.
      shortName: canSeeRealName
        ? String(product?.shortName || "").trim()
        : "",
    };
  }

  // ---------------------------------------------------
  // NORMAL PRODUCT
  // ---------------------------------------------------
  let baseName = getProductBaseName(product);
  baseName = baseName.replace(/[-()]+$/g, "").trim();

  const shortNameRaw = String(product?.shortName || "").trim();

  const baseNameNormalized =
    String(baseName || "")
      .trim()
      .toLowerCase();

  const showShortName =
    shortNameRaw &&
    shortNameRaw.toLowerCase() !== baseNameNormalized;

  return {
    category,
    subCategory,
    baseName,
    code,
    shortName: showShortName ? shortNameRaw : "",

    isSecret: false,
    secretCode: "",
    realProductName: "",
  };
}

// export function formatProductDisplayName(product = {}) {
//   const { category, subCategory, baseName, code, shortName } = getProductDisplayParts(product);

//   const namePart = code ? `${baseName}(${code})` : baseName;
//   const parts = [namePart, category, subCategory].filter(Boolean);

//   let label = parts.join("-") || "-";

//   if (shortName && !label.toLowerCase().includes(shortName.toLowerCase())) {
//     label = `${label} · ${shortName}`;
//   }

//   return label;
// }

/**
 * JSX-node version of formatProductDisplayName for react-select's
 * formatOptionLabel — same text, layout and hyphen-joins, but the
 * productId/code gets a colored, non-truncating badge treatment.
 * Built with React.createElement (not JSX syntax) so this stays valid in a
 * plain .js file regardless of the project's esbuild/jsx loader config.
 */
export function renderProductOptionLabel(product = {}) {
  const {
    category,
    subCategory,
    baseName,
    code,
    shortName,
    isSecret,
    secretCode,
    realProductName,
  } = getProductDisplayParts(product);

  const tail = [category, subCategory]
    .filter(Boolean)
    .join(" - ");

  // ===================================================
  // SECRET PRODUCT
  // ===================================================
  if (isSecret) {
    return React.createElement(
      "span",
      {
        className:
          "flex min-w-0 flex-wrap items-center gap-1.5",
      },

      // Secret code
      React.createElement(
        "span",
        {
          className:
            "shrink-0 rounded-md bg-amber-50 px-1.5 py-0.5 font-bold text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
          title: "Secret product name",
        },
        `Secret: ${secretCode || "N/A"}`,
      ),

      // Real product name — exists ONLY when backend permission allows it
      realProductName
        ? React.createElement(
            "span",
            {
              className:
                "min-w-0 truncate rounded-md bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
              title: "Real product name",
            },
            `Product: ${realProductName}`,
          )
        : null,

      // Product ID / normal product code
      code
        ? React.createElement(
            "span",
            {
              className:
                "shrink-0 font-semibold text-sky-600 dark:text-sky-400",
            },
            `(${code})`,
          )
        : null,

      tail
        ? React.createElement(
            "span",
            {
              className:
                "truncate text-slate-400 dark:text-slate-500",
            },
            ` - ${tail}`,
          )
        : null,

      shortName
        ? React.createElement(
            "span",
            {
              className:
                "truncate text-slate-400 dark:text-slate-500",
            },
            ` · ${shortName}`,
          )
        : null,
    );
  }

  // ===================================================
  // NORMAL PRODUCT
  // ===================================================

  return React.createElement(
    "span",
    {
      className:
        "flex min-w-0 items-center gap-1 truncate",
    },

    React.createElement(
      "span",
      {
        className: "truncate",
      },
      baseName,
    ),

    code
      ? React.createElement(
          "span",
          {
            className:
              "shrink-0 font-semibold text-emerald-600 dark:text-emerald-400",
          },
          `(${code})`,
        )
      : null,

    tail
      ? React.createElement(
          "span",
          {
            className:
              "truncate text-slate-400 dark:text-slate-500",
          },
          `-${tail}`,
        )
      : null,

    shortName
      ? React.createElement(
          "span",
          {
            className:
              "truncate text-slate-400 dark:text-slate-500",
          },
          ` · ${shortName}`,
        )
      : null,
  );
}

/**
 * Drop-in formatOptionLabel for react-select. Handles the normal
 * {value,label,raw} option shape from toProductSelectOptions AND the
 * fallback pseudo-option ScmSearchableSelect builds when a selected value
 * isn't in the current options list yet (no `raw` product available).
 */
export function productOptionLabelRenderer(option = {}) {
  const product = option?.raw;

  if (product) {
    return renderProductOptionLabel(product);
  }

  return React.createElement(
    "span",
    { className: "truncate" },
    option?.label || `Product #${option?.value ?? ""}`,
  );
}

/**
 * Standard product select-option shape used across all SCM product
 * dropdowns/filters (Disposal, GlobalDataContext, useProductHierarchyFilters,
 * Recheck, Repair Order, Scrap Sale, Wastage, etc). Every product still
 * shows as its own individual row — this only standardizes the label.
 */
export function toProductSelectOptions(products = [], { includePlaceholder = false, placeholderLabel = "All products" } = {}) {
  const options = (Array.isArray(products) ? products : []).map((product) => ({
    value: String(product?.id ?? ""),
    label: formatProductDisplayName(product),
    raw: product,
  }));

  return includePlaceholder
    ? [{ value: "", label: placeholderLabel }, ...options]
    : options;
}

function removeLeadingCode(name = "", code = "") {
  if (!name || !code) return name;

  const normalized = name.trim();
  const regex = new RegExp(`^${code}\\s*[-–—]?\\s*`, "i");

  return normalized.replace(regex, "").trim();
}

export function formatProductHierarchy(product = {}) {
  const category =
    product?.category?.name ||
    product?.categoryName ||
    "";

  const subCategory =
    product?.subCategory?.name ||
    product?.subCategoryName ||
    "";

  const rawBaseName = getProductBaseName(product);

  const productNo =
    product?.productId ||
    product?.sku ||
    product?.code ||
    "";

  const baseName = removeLeadingCode(rawBaseName, productNo);

  const parts = [category, subCategory, baseName].filter(Boolean);

  let label = parts.join(" → ");

  if (productNo) {
    label += ` (${productNo})`;
  }

  return label || "-";
}

// export function formatProductOptionLabel(
//   product = {},
//   { codeFirst = false, separator = " • " } = {},
// ) {
//   const label = formatProductDisplayName(product);
//   const code =
//     product?.productId || product?.sku || product?.productCode || product?.code || "";

//   if (!code) {
//     return label;
//   }

//   return codeFirst ? `${code} - ${label}` : `${label}${separator}${code}`;
// }

export function formatProductOptionLabel(product = {}, { codeFirst = false, separator = " • " } = {}) {
  const label = formatProductDisplayName(product);
  const isSecret = isSecretProduct(product);
  const code = product?.productId || product?.sku || product?.productCode || product?.code || "";

  // formatProductDisplayName() already embeds the code for secret products.
  if (!code || isSecret) {
    return label;
  }

  return codeFirst ? `${code} - ${label}` : `${label}${separator}${code}`;
}

export function getProductSearchText(product = {}) {
  const secret = isSecretProduct(product);

  if (secret) {
    const secretCode = getSecretCode(product);
    const realProductName =
      hasVisibleRealProductName(product)
        ? String(product.productName).trim()
        : "";

    // ---------------------------------------------
    // Authorized user
    // Backend gave us productName.
    // Search by BOTH secretCode and productName.
    // ---------------------------------------------
    if (realProductName) {
      const parts = [
        secretCode,
        realProductName,
        product?.productId,
        product?.sku,
        product?.productCode,
        product?.code,
      ];

      return [
        ...new Set(
          parts
            .map((part) =>
              String(part || "").trim(),
            )
            .filter(Boolean),
        ),
      ]
        .join(" ")
        .toLowerCase();
    }

    // ---------------------------------------------
    // Unauthorized user
    // Search ONLY using secret name/code.
    // Do NOT use productName, name, shortName etc.
    // ---------------------------------------------
    return String(secretCode || "")
      .trim()
      .toLowerCase();
  }

  // Normal products keep existing behavior.
  const parts = [
    product?.productId,
    product?.sku,
    product?.productCode,
    product?.code,
    product?.id,
    product?.productName,
    product?.name,
    product?.shortName,
    product?.category?.name,
    product?.categoryName,
    product?.subCategory?.subCategoryName,
    product?.subCategory?.name,
    product?.subCategoryName,
    product?.childCategory?.childCategoryName,
    product?.childCategoryName,
    formatProductDisplayName(product),
  ];

  return [
    ...new Set(
      parts
        .map((part) =>
          String(part || "").trim(),
        )
        .filter(Boolean),
    ),
  ]
    .join(" ")
    .toLowerCase();
}

export function buildProductSelectOption(
  product = {},
  { codeFirst = true, separator = " - " } = {},
) {
  const value = product?.id ? String(product.id) : "";
  const label = formatProductOptionLabel(product, { codeFirst, separator });
  const searchText = getProductSearchText(product);

  return {
    value,
    label,
    searchText,
    raw: product,
  };
}

export function filterProductSelectOption(option, inputValue = "") {
  const needle = String(inputValue || "").trim().toLowerCase();

  if (!needle) {
    return true;
  }

  const haystack = String(
    option?.data?.searchText
    || option?.searchText
    || option?.label
    || "",
  ).toLowerCase();

  return haystack.includes(needle);
}


/**
 * Search relevance rank (lower = shown first):
 * 0 = visible name is exactly the term        (name "36")
 * 1 = visible name starts with the term       ("36 - feed medicine")
 * 2 = productId equals / contains the term    (P2619036)
 * 3 = visible name contains the term
 * 4 = anything else (shortName, category, secretCode ...)
 *
 * Uses getProductBaseName, so secret products without permission are ranked
 * by their secretCode and never by a hidden real name.
 */
export function getProductSearchRank(product = {}, term = "") {
  const needle = String(term || "").trim().toLowerCase();
  if (!needle) {
    return 4;
  }

  const name = String(getProductBaseName(product) || "").trim().toLowerCase();
  const productNo = String(product?.productId ?? product?.productCode ?? "")
    .trim()
    .toLowerCase();

  if (name === needle) return 0;
  if (name.startsWith(needle)) return 1;
  if (productNo && productNo.includes(needle)) return 2;
  if (name.includes(needle)) return 3;
  return 4;
}

/**
 * Sort select options by search relevance. Within the same rank, shorter names
 * first (so 3, 18, 36 come before longer names), then natural A-Z.
 * Stable, and returns the input untouched when there is no search term.
 */
export function sortProductOptionsBySearch(options = [], term = "") {
  const needle = String(term || "").trim();
  if (!needle || options.length < 2) {
    return options;
  }

  return options
    .map((option, index) => {
      const product = option?.raw || {};
      const name = String(getProductBaseName(product) || "").trim();
      return {
        option,
        index,
        name,
        rank: getProductSearchRank(product, needle),
      };
    })
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        a.name.length - b.name.length ||
        a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }) ||
        a.index - b.index,
    )
    .map((entry) => entry.option);
}

export function mergeProductRecords(currentRecords = [], incomingRecords = []) {
  const nextById = new Map(
    currentRecords
      .filter((record) => record?.id)
      .map((record) => [String(record.id), record]),
  );

  incomingRecords.forEach((record) => {
    if (!record?.id) {
      return;
    }

    nextById.set(String(record.id), {
      ...nextById.get(String(record.id)),
      ...record,
    });
  });

  return Array.from(nextById.values());
}