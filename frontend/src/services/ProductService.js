import ServiceBase from "./ServiceBase";
import { clearFoundationPackMemory } from "./foundationPackCache";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";

class ProductService extends ServiceBase {
  
  normalizeSecretProduct(product) {
    if (!product || typeof product !== "object" || Array.isArray(product)) {
      return product;
    }

    const rawSecretFlag =
      product.isSecretCode ??
      product.is_secret_code ??
      false;

    const isSecretCode =
      rawSecretFlag === true ||
      rawSecretFlag === 1 ||
      rawSecretFlag === "1" ||
      String(rawSecretFlag).toLowerCase() === "true";

    return {
      ...product,

      isSecretCode,

      secretCode:
        product.secretCode ??
        product.secret_code ??
        null,

      // IMPORTANT:
      // If backend hides productName because user does not have
      // product.view_secret_name permission,
      // never recreate/fallback that real name here.
      productName:
        Object.prototype.hasOwnProperty.call(product, "productName")
          ? product.productName
          : null,
    };
  }

  normalizeSecretProductList(products = []) {
    return (Array.isArray(products) ? products : []).map((product) =>
      this.normalizeSecretProduct(product),
    );
  }

  invalidateProductCaches() {
    clearFoundationPackMemory();
    this.clearSharedCache((key) => /\/api\/v2\/products/i.test(String(key)));
  }

  async getAll(
    productId = "",
    productName = "",
    categoryId = "",
    subCategoryId = "",
    childCategoryId = "",
    status = "",
    oldProductId = "",
    page = 1,
    limit = 10000,
  ) {
    try {
      const url = `${this.baseURL}/api/v2/products?productId=${
        productId || ""
      }&productName=${productName || ""}&categoryId=${
        categoryId || ""
      }&subCategoryId=${subCategoryId || ""}&childCategoryId=${
        childCategoryId || ""
      }&status=${status}&oldProductId=${oldProductId || ""}&page=${page}&limit=${limit}`;

      const res = await this.axios.get(url, {
        noCache: true,
      });

      const data = this.normalizeSecretProductList(
        res?.data?.data || [],
      );

      return {
        data,
        meta: this.normalizePaginationMeta(res?.data?.meta || {}, {
          total: resolveServerPaginationTotal({
            meta: res?.data?.meta,
            items: data,
          }),
        }),
      };
    } catch (err) {
      throw err;
    }
  }

  // async getSelector(params = {}, requestConfig = {}) {
  //   try {
  //     const {
  //       productId = "",
  //       productName = "",
  //       search = "",
  //       categoryId = "",
  //       subCategoryId = "",
  //       status = "approved",
  //       page = 1,
  //       limit = 500,
  //     } = params;
  //     const query = this.buildQuery({
  //       productId,
  //       productName,
  //       search,
  //       categoryId,
  //       subCategoryId,
  //       status,
  //       page,
  //       limit,
  //     });
  //     const url = `${this.baseURL}/api/v2/products/selector${query}`;
  //     const res = await this.axios.get(url, requestConfig);

  //     return {
  //       data: res?.data?.data || [],
  //       meta: res?.data?.meta || { current_page: 1, last_page: 1, per_page: limit, total: (res?.data?.data || []).length },
  //     };
  //   } catch (err) {
  //     throw err;
  //   }
  // }

  async getAllUnpaged(params = {}) {
    const allItems = [];
    let page = 1;
    let lastPage = 1;

    do {
      const response = await this.getSelector({ ...params, page, limit: 1000 }, { noCache: true });
      allItems.push(...this.normalizeList(response));
      const meta = response?.meta || {};
      lastPage = meta.lastPage || meta.last_page || 1;
      page += 1;
    } while (page <= lastPage);

    return allItems;
  }

  async getSelector(params = {}, requestConfig = {}) {
  try {
    const {
      productId = "",
      productName = "",
      search = "",
      categoryId = "",
      subCategoryId = "",
      childCategoryId = "",   // add this
      status = "",
      page = 1,
      limit = 10000,
    } = params;
    const query = this.buildQuery({
      productId,
      productName,
      search,
      categoryId,
      subCategoryId,
      childCategoryId,        // add this
      status,
      page,
      limit,
    });
    const url = `${this.baseURL}/api/v2/products/selector${query}`;

    const res = await this.axios.get(url, {
      ...requestConfig,
      noCache: true,
    });

    const data = this.normalizeSecretProductList(
      res?.data?.data || [],
    );
    return {
      data,
      meta: this.normalizePaginationMeta(res?.data?.meta || {}, {
        total: resolveServerPaginationTotal({
          meta: res?.data?.meta,
          items: data,
        }),
      }),
    };
  } catch (err) {
    throw err;
  }
}

  async getOne(id) {
  try {
    const url = `${this.baseURL}/api/v2/products/${id}`;

    const res = await this.axios.get(url, {
      noCache: true,
    });

    return this.normalizeSecretProduct(
      res?.data?.data,
    );
  } catch (err) {
    throw err;
  }
}

  async getUomEditContext(id) {
    try {
      const url = `${this.baseURL}/api/v2/products/${id}/uom-edit-context`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async getUnitOptions(productId, params = {}) {
    try {
      const { usage = "purchase", vendorId } = params;
      const query = this.buildQuery({
        usage,
        vendorId: vendorId || undefined,
      });
      const url = `${this.baseURL}/api/v2/products/${productId}/unit-options${query}`;
      const res = await this.axios.get(url);

      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

async getBySelection(params = {}) {
  try {
    const {
      categoryId = "",
      subCategoryId = "",
      childCategoryId = "",
      sort = "productName",
    } = params;
    const query = this.buildQuery({ categoryId, subCategoryId, childCategoryId, sort });
    const url = `${this.baseURL}/api/v2/products/by-selection${query}`;
    const res = await this.axios.get(url);

    return res?.data?.data || [];
  } catch (err) {
    throw err;
  }
}

async checkDuplicate({ field, value, exclude_id }) {
  try {
    const query = this.buildQuery({ field, value, exclude_id: exclude_id || "" });
    const url = `${this.baseURL}/api/v2/products/check-duplicate${query}`;
    const res = await this.axios.get(url);

    return res?.data; // { exists, product }
  } catch (err) {
    throw err;
  }
}

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/products`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      this.invalidateProductCaches();
      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async update(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/products/${id}`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      this.invalidateProductCaches();
      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/products/${id}`;
      const res = await this.axios.delete(url);

      this.invalidateProductCaches();
      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async updateStatus(id, status) {
    try {
      const payload = { status };
      const url = `${this.baseURL}/api/v2/pro/status/update/${id}`;
      const res = await this.axios.post(url, payload);

      this.invalidateProductCaches();
      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async getProList() {
    try {
      const url = `${this.baseURL}/api/v2/get-pro-list`;
      const res = await this.axios.get(url);
      //console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getApproveProList(
    productId = "",
    productName = "",
    shortName = "",
    categoryId = "",
    oldProductId = "",
    sn = "",
    status = "approved",
  ) {
    try {
      const url = `${this.baseURL}/api/v2/products?productId=${
        productId || ""
      }&productName=${productName || ""}&shortName=${
        shortName || ""
      }&categoryId=${categoryId || ""}&oldProductId=${oldProductId || ""}&sn=${sn || ""}&status=${status}`;

      const res = await this.axios.get(url);
      //console.log(res);

      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getProductsWithStock(id, sector) {
    try {
      const url = `${this.baseURL}/api/v2/pro/c-category/${id}?sectorId=${sector}`;

      const res = await this.axios.get(url);
      //console.log(res);

      return res?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getProCateList() {
    try {
      const url = `${this.baseURL}/api/v2/get-cate-pro-list`;
      const res = await this.axios.get(url);
      //console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  // async getProductsByChildCategory(id) {
  //   try {
  //     const url = `${this.baseURL}/api/v2/products/child-category/${id}`;
  //     console.log('Constructed URL:', url);
  //     const res = await this.axios.get(url);
  //     console.log('API Response:', res);
  //     return res?.data?.data || [];
  //   } catch (err) {
  //     throw err;
  //   }
  // }

  async getProductsByChildCategory(childCategoryId, sectorId) {
    try {
      // console.log(
      //   'Received parameters - childCategoryId:',
      //   childCategoryId,
      //   'sectorId:',
      //   sectorId
      // );

      if (!sectorId) {
        throw new Error("sectorId is required");
      }

      const url = `${this.baseURL}/api/v2/products/child-category/${childCategoryId}?sectorId=${sectorId}`;
      console.log("Constructed URL:", url);
      const res = await this.axios.get(url);
      console.log("API Response:", res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getProductById(productId) {
    try {
      const data = await this.getOne(productId);
      // console.log('data', data);

      const unitId = data?.unit?.id;
      const unitName = data?.unit?.name;
      return { unitId, unitName };
    } catch (err) {
      console.error("Error fetching product data:", err);
      return { unitId: "", unitName: "" };
    }
  }

  async getProductDetailsById(productId) {
    try {
      const data = await this.getOne(productId);
      return data;
    } catch (err) {
      console.error("Error fetching product data:", err);
    }
  }

  // filtering childCategory to product eggStock
  async getChildCateProApproveList() {
    try {
      const url = `${this.baseURL}/api/v2/getChildCateProList`;
      const res = await this.axios.get(url);
      //console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  // filtering subCategory to product
  async getSubCateProductApproveList(subCategoryId, sectorId) {
    try {
      const url = `${this.baseURL}/api/v2/getSubCateProList?subCategoryId=${subCategoryId}&sectorId=${sectorId}`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getSubCateProductApproveList(subCategoryId = null, sectorId = null) {
    try {
      let params = [];

      if (subCategoryId) {
        params.push(`subCategoryId=${subCategoryId}`);
      }

      if (sectorId) {
        params.push(`sectorId=${sectorId}`);
      }

      const queryString = params.length ? `?${params.join("&")}` : "";

      const url = `${this.baseURL}/api/v2/getSubCateProList${queryString}`;

      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  //Feed sales
  async getFeedProductsWithStock(id, sector) {
    try {
      const url = `${this.baseURL}/api/v2/pro/fc-category/${id}?sectorId=${sector}`;

      const res = await this.axios.get(url);
      //console.log(res);

      return res?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getFeedProductsCateWithStock(id, sector) {
    try {
      const url = `${this.baseURL}/api/v2/pro/f-cate-category/${id}?sectorId=${sector}`;

      const res = await this.axios.get(url);
      //console.log(res);

      return res?.data || [];
    } catch (err) {
      throw err;
    }
  }
  async getFeedProductsByChildCategory(childCategoryId, sectorId) {
    try {
      // console.log(
      //   'Received parameters - childCategoryId:',
      //   childCategoryId,
      //   'sectorId:',
      //   sectorId
      // );

      if (!sectorId) {
        throw new Error("sectorId is required");
      }

      const url = `${this.baseURL}/api/v2/feed-products/child-category/${childCategoryId}?sectorId=${sectorId}`;
      console.log("Constructed URL:", url);
      const res = await this.axios.get(url);
      console.log("API Response:", res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  //
  async getFeedProductsByCategory(categoryId, sectorId) {
    try {
      // console.log(
      //   'Received parameters - childCategoryId:',
      //   childCategoryId,
      //   'sectorId:',
      //   sectorId
      // );

      if (!sectorId) {
        throw new Error("sectorId is required");
      }

      const url = `${this.baseURL}/api/v2/feed-products/category/${categoryId}?sectorId=${sectorId}`;
      console.log("Constructed URL:", url);
      const res = await this.axios.get(url);
      console.log("API Response:", res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  //

  async getApprovedFeedProducts() {
    try {
      const url = `${this.baseURL}/api/v2/approved-feed-products`;
      const res = await this.axios.get(url);
      //console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getApproveChicksProducts() {
    try {
      const url = `${this.baseURL}/api/v2/approved-chicks-products`;
      const res = await this.axios.get(url);
      //console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getChicksProductsByChildCategory(childCategoryId, sectorId) {
    try {
      // console.log(
      //   'Received parameters - childCategoryId:',
      //   childCategoryId,
      //   'sectorId:',
      //   sectorId
      // );

      if (!sectorId) {
        throw new Error("sectorId is required");
      }

      const url = `${this.baseURL}/api/v2/chicks-products/child-category/${childCategoryId}?sectorId=${sectorId}`;
      console.log("Constructed URL:", url);
      const res = await this.axios.get(url);
      console.log("API Response:", res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  //Chicks sales
  async getChicksProductsWithStock(id, sector) {
    try {
      const url = `${this.baseURL}/api/v2/pro/chc-category/${id}?sectorId=${sector}`;

      const res = await this.axios.get(url);
      //console.log(res);

      return res?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getApproveChicksAllProducts() {
    try {
      const url = `${this.baseURL}/api/v2/all-chicks-products`;
      const res = await this.axios.get(url);
      //console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getAvailableChicksStocks(sectorId) {
    try {
      const url = `${this.baseURL}/api/v2/chicks-products-stock?sectorId=${sectorId}`;
      const res = await this.axios.get(url);
      return res?.data || []; // your controller returns array directly, not under `.data`
    } catch (err) {
      throw err;
    }
  }

  //
  async getLatestProductId() {
    try {
      const url = `${this.baseURL}/api/v2/products/latest-id`;
      const res = await this.axios.get(url);
      // console.log(res.data);
      return res.data?.nextId || null;
    } catch (err) {
      console.error("Error fetching latest product ID:", err);
      throw err;
    }
  }

  async getByChildCategory(childCategoryId) {
    try {
      const url = `${this.baseURL}/api/v2/products/by-child/${childCategoryId}`;
      const res = await this.axios.get(url);
      return res.data?.data || [];
    } catch (err) {
      console.error("Error loading products:", err);
      throw err;
    }
  }

  async updateSecretCode(id, secretCode) {
  try {
    const url = `${this.baseURL}/api/v2/products/${id}/secret-code`;
    const res = await this.axios.post(url, { secretCode });

    this.invalidateProductCaches();
    return res?.data;
  } catch (err) {
    throw err;
  }
}

 async updateUnit(id, unit) {
  try {
    const url = `${this.baseURL}/api/v2/products/${id}/unit`;
    const res = await this.axios.post(url, { unitId: Number(unit) });

    this.invalidateProductCaches();
    return res?.data;
  } catch (err) {
    throw err;
  }
}

}

export default ProductService;
