import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { describeError, humanizeDataType } from "@/lib/errorEnvelope";
// import TWorkshopService from "@/services/TWorkshopService";
import EmployeeService from "@/services/EmployeeService";
// import TpVehiclesService from "@/services/TpVehiclesService";
import DealerService from "@/services/DealerService";
import VendorService from "@/services/VendorService";
import VendorInfoService from "@/services/VendorInfoService";
import VendorKpiService from "@/services/VendorKpiService";
import VendorCategoryCapabilitiesService from "@/services/VendorCategoryCapabilitiesService";
import VendorContractItemService from "@/services/VendorContractItemService";
import VendorContractService from "@/services/VendorContractService";
import CategoryService from "@/services/CategoryService.js";
import SubCategoryService from "@/services/SubCategoryService.js";
import ProductService from "@/services/ProductService.js";
import SectorService, { sectorCodeOf, sectorLabel } from "@/services/SectorService.js";
import CompanyService from "@/services/CompanyService.js";
// import TripServices from "@/services/TripServices";
import AccountLedgerNameService from "@/services/AccountLedgerNameService.js";
// import SettingAreaService from "@/services/SettingAreaService.js";
import BankListService from "@/services/BankListService.js";
import DepartmentService from "@/services/DepartmentService.js";
import TaxRulesService from "@/services/TaxRulesService.js";
import ZoneService from "@/services/ZoneService.js";
import FrightRulesService from "@/services/FrightRulesService.js";
import QcParameterService from "@/services/QcParameterService.js";
import CreditNotesService from "@/services/CreditNotesService.js";
import DebitNotesService from "@/services/DebitNotesService.js";
import GoodsReceiveNotesService from "@/services/GoodsReceiveNotesService.js";
import SupplierInvoiceService from "@/services/SupplierInvoiceService.js";
import InventoryService from "@/services/InventoryService.js";
import UnitService from "@/services/UnitService.js";
import BrandService from "@/services/BrandService.js";
import UomGroupService from "@/services/UomGroupService.js";
import { toast } from "react-toastify";

const GlobalDataContext = createContext();
const SELECTOR_CACHE_TTL_MS = 5 * 60 * 1000 * 10000;
const SELECTOR_CACHE_TYPES = new Set(["sectors", "allSectors", "companies", "vendor", "products"]);

function isFreshSelectorCacheEntry(entry) {
  return Boolean(entry && Date.now() - entry.loadedAt < SELECTOR_CACHE_TTL_MS);
}

export const GlobalDataProvider = ({ children }) => {
  // State for all types of data
  const [employeesData, setEmployeesData] = useState([]);
  const [vehiclesData, setVehiclesData] = useState([]);
  const [dealersData, setDealersData] = useState([]);
  const [workshopsData, setWorkshopsData] = useState([]);
  const [sectorData, setSectorData] = useState([]);
  // Unfiltered — every approved sector, no UserManagesSectors scoping.
  // Kept separate from sectorData (which is intentionally assignment-scoped
  // and consumed as such across most of the app, e.g. Stock Issue, RFQ,
  // Purchase Requisition filters). Use this only where "any sector" is
  // genuinely needed, e.g. the To Sector picker on Product Requests.
  const [allSectorsData, setAllSectorsData] = useState([]);
  const [companiesData, setCompaniesData] = useState([]);
  const [tripsData, setTripsData] = useState([]);
  const [accountLedgerNamesData, setAccountLedgerNamesData] = useState([]);
  const [areasData, setAreasData] = useState([]);
  const [suppliersData, setSuppliersData] = useState([]);
  const [customerData, setCustomerData] = useState([]);
  const [bankListsData, setBankListsData] = useState([]);
  const [incomesAllData, setIncomesAllData] = useState([]);
  const [expensesAllData, setExpensesAllData] = useState([]);
  const [vendorData, setVendorData] = useState([]);
  const [vendorInfoData, setVendorInfoData] = useState([]);
  const [vendorCapabilityData, setVendorCapabilityData] = useState([]);
  const [vendorKpiData, setVendorKpiData] = useState([]);
  const [vendorContractData, setVendorContractData] = useState([]);
  const [categoryData, setCategoryData] = useState([]);
  const [subCategoryData, setSubCategoryData] = useState([]);
  const [productData, setProductData] = useState([]);
  const [vendorContractItemData, setVendorContractItemData] = useState([]);
  const [departmentsData, setDepartmentsData] = useState([]);
  const [taxData, setTaxData] = useState([]);
  const [frightData, setFrightData] = useState([]);
  const [zoneData, setZoneData] = useState([]);
  const [qcparaData, setQcparaData] = useState([]);
  const [debitNotesData, setDebitNotesData] = useState([]);
  const [creditNotesData, setCreditNotesData] = useState([]);
  const [invoicesData, setInvoicesData] = useState([]);
  const [grnData, setGrnData] = useState([]);
  const [inventoryData, setInventoryData] = useState([]);
  const [unitData, setUnitData] = useState([]);
  const [brandsData, setBrandsData] = useState([]);
  const [uomGroupsData, setUomGroupsData] = useState([]);

  const [loading, setLoading] = useState(false);

  // Phase D2 perf: dedupe in-flight requests by `type` so rapid consecutive
  // calls (e.g. multiple components mounting simultaneously) hit the network
  // only once. Map<type, Promise>.
  const inFlightRef = useRef(new Map());
  const selectorCacheRef = useRef(new Map());

  // Generic fetch function (memoized so the Provider value is stable)
  const fetchData = useCallback(async (type, options = {}) => {
    const force = Boolean(options?.force);

    if (force && SELECTOR_CACHE_TYPES.has(type)) {
      selectorCacheRef.current.delete(type);
      inFlightRef.current.delete(type);
    }

    if (!force && SELECTOR_CACHE_TYPES.has(type)) {
      const cachedEntry = selectorCacheRef.current.get(type);

      if (isFreshSelectorCacheEntry(cachedEntry)) {
        return cachedEntry.data;
      }
    }

    if (inFlightRef.current.has(type)) {
      return inFlightRef.current.get(type);
    }

    const cacheSelectorData = (data = []) => {
      if (SELECTOR_CACHE_TYPES.has(type)) {
        selectorCacheRef.current.set(type, {
          data,
          loadedAt: Date.now(),
        });
      }

      return data;
    };

    const promise = (async () => {
      setLoading(true);
      try {
      let response = [];
      switch (type) {
        // case "employees":
        //   response = await new EmployeeService().getSalesEmpList();

        //   setEmployeesData(
        //     Array.isArray(response)
        //       ? response
        //           .filter((e) => !e.departmentName || e.departmentName === "Production Farm")
        //           .map((e) => ({ value: e.id, label: e.employeeName }))
        //       : [],
        //   );
        //   break;

        // case "employees":
        //   response = await new EmployeeService().getSalesEmpList();

        //   setEmployeesData(
        //     Array.isArray(response)
        //       ? response
        //           .filter((e) => !e.departmentName || e.departmentName === "Production Farm")
        //           .map((e) => ({ value: e.employeeId ?? e.id, label: e.employeeName }))   // ✅ use employeeId
        //       : [],
        //   );
        //   break;

         case "employees":
          response = await new EmployeeService().getSalesEmpList();

          setEmployeesData(
            Array.isArray(response)
              ? response
                  .filter((e) => !e.departmentName || e.departmentName === "Production Farm")
                  .map((e) => ({
                    value: e.employeeId ?? e.id,   // ✅ use employeeId
                    label: e.employeeName,
                    hrmEmployeeId: e.hrmEmployeeId ?? e.hrm_employee_id ?? null,
                    sectorId: e.sectorId,
                    sectorName: e.sectorName,
                    departmentName: e.departmentName,
                  }))
              : [],
          );
          break;

        case "vehicles":
          // Phase D2 cleanup: TpVehiclesService was removed; the case is kept
          // as a no-op so legacy callers don't ReferenceError. Returns the
          // last-known data and exits.
          setVehiclesData((prev) => prev);
          break;

        case "dealers":
          response = await new DealerService().getDealList();
          setDealersData(
            Array.isArray(response)
              ? response.map((d) => ({ value: d.id, label: d.tradeName }))
              : [],
          );
          break;

        case "workshops":
          // Phase D2 cleanup: TWorkshopService no longer present; no-op.
          setWorkshopsData((prev) => prev);
          break;

        // case "sectors":
        //   response = await new SectorService().getSalesPointFilterList();
        //   setSectorData(cacheSelectorData(
        //     Array.isArray(response)
        //       ? response.map((s) => ({ value: s.id, label: s.name }))
        //       : [],
        //   ));
        //   break;

  //       case "sectors":
  // if (!force && sectorData.length > 0) return;
  // // 1. Call the method that returns all sectors (Depots, Mills, and Sales Points)
  // response = await new SectorService().getSelector(); 
  // setSectorData(
  //   cacheSelectorData(
  //     Array.isArray(response) ? response : [] // Pass down the complete objects so we can use storeType, company, etc.
  //   )
  // );
  // break;

  // case "sectors":
  //         if (!force && sectorData.length > 0) return;
  //         response = await new SectorService().getSelector(); 
  //         setSectorData(
  //           cacheSelectorData(
  //             Array.isArray(response) 
  //               ? response.map((s) => ({
  //                   value: s.id,
  //                   label: s.name || s.sectorName || `Sector ${s.id}`,
  //                   ...s 
  //                 })) 
  //               : []
  //           )
  //         );
  //         break;

  case "sectors":
  if (!force && sectorData.length > 0) return;

  response = await new SectorService().getSectorFilterList({
    status: "approved",
  });

  setSectorData(
    cacheSelectorData(
      Array.isArray(response)
        ? response.map((s) => ({
            ...s,
            value: s.id,
            // `Name (SectorCode)` — the code is HRM-assigned and read-only.
            label: sectorLabel({ ...s, name: s.name || s.sectorName }, `Sector ${s.id}`),
            code: sectorCodeOf(s),
          }))
        : []
    )
  );
  break;

  // Unfiltered — every approved sector regardless of UserManagesSectors
  // assignment. Backed by SectorController::getSectorList() via
  // SectorService.getSecList(). Only fetch this where "any sector" is
  // genuinely required (e.g. Product Request's To Sector filter/form) —
  // most consumers should keep using "sectors" above.
  case "allSectors":
  if (!force && allSectorsData.length > 0) return;

  response = await new SectorService().getSecList();

  setAllSectorsData(
    cacheSelectorData(
      Array.isArray(response)
        ? response.map((s) => ({
            ...s,
            value: s.id,
            // `Name (SectorCode)` — the code is HRM-assigned and read-only.
            label: sectorLabel({ ...s, name: s.name || s.sectorName }, `Sector ${s.id}`),
            code: sectorCodeOf(s),
          }))
        : []
    )
  );
  break;

        case "companies":
          response = await new CompanyService().getSelector();
          setCompaniesData(cacheSelectorData(
            Array.isArray(response)
              ? response.map((c) => ({ value: c.id, label: c.nameEn }))
              : [],
          ));
          break;

        case "trips":
          // Phase D2 cleanup: TripServices removed; no-op.
          setTripsData((prev) => prev);
          break;

        case "accountLedgerNames":
          response = await new AccountLedgerNameService().getSelector();

          setAccountLedgerNamesData(
            Array.isArray(response)
              ? response.map((c) => ({ value: c.id, label: c.name }))
              : [],
          );
          break;

        case "areas":
          // Phase D2 cleanup: SettingAreaService removed; no-op.
          setAreasData((prev) => prev);
          break;

        case "suppliers":
          response = await new DealerService().getSupplierTransporterDealList();

          setSuppliersData(
            Array.isArray(response)
              ? response.map((c) => ({
                  value: c.id,
                  label: c.tradeName,
                }))
              : [],
          );
          break;

        case "customers":
          response = await new DealerService().getCustomerPartnerDealList();

          setCustomerData(
            Array.isArray(response)
              ? response.map((c) => ({
                  value: c.id,
                  label: c.tradeName,
                }))
              : [],
          );
          break;

        case "bankLists":
          response = await new BankListService().getBankList();

          setBankListsData(
            Array.isArray(response)
              ? response.map((c) => ({
                  value: c.id,
                  label: c.shortName,
                }))
              : [],
          );
          break;

        case "incomeNames":
          response = await new AccountLedgerNameService().getAllIncomeNames();

          setIncomesAllData(
            Array.isArray(response)
              ? response.map((c) => ({ value: c.id, label: c.name }))
              : [],
          );
          break;

        case "expenseNames":
          response = await new AccountLedgerNameService().getAllExpenseNames();

          setExpensesAllData(
            Array.isArray(response)
              ? response.map((c) => ({ value: c.id, label: c.name }))
              : [],
          );
          break;

        // case "vendor":
        //   response = await new VendorService().getSelector();

        //   setVendorData(cacheSelectorData(
        //     Array.isArray(response?.data)
        //       ? response.data.map((c) => ({
        //           value: c.id,
        //           label: c.displayName || c.display_name,
        //         }))
        //       : [],
        //   ));
        //   break;

        case "vendor":
        response = await new VendorService().getSelector();
        const vendorList = Array.isArray(response)
          ? response
          : Array.isArray(response?.data)
            ? response.data
            : [];
        setVendorData(cacheSelectorData(
          vendorList.map((c) => ({
            value: c.id,
            label: c.displayName || c.display_name,
          }))
        ));
        break;

          
        case "vendorInfo":
          response = await new VendorInfoService().getAll();

          setVendorInfoData(
            Array.isArray(response)
              ? response.map((c) => ({ value: c.id, label: c.contact_name }))
              : [],
          );
          break;  

          
        case "vendorCapabilities":
          response = await new VendorCategoryCapabilitiesService().getAll();

          setVendorCapabilityData(
            Array.isArray(response)
              ? response.map((c) => ({ value: c.id, label: c.capability_level }))
              : [],
          );
          break;  

          
        case "vendorKpi":
          response = await new VendorKpiService().getAll();

          setVendorKpiData(
            Array.isArray(response)
              ? response.map((c) => ({ value: c.id, label: c.year }))
              : [],
          );
          break;  

          
        case "vendorContract":
          response = await new VendorContractService().getAll();

          setVendorContractData(
            Array.isArray(response)
              ? response.map((c) => ({ value: c.id, label: c.contractNo }))
              : [],
          );
          break;  

          
        case "vendorContractItem":
          response = await new VendorContractItemService().getAll();

          setVendorContractItemData(
            Array.isArray(response)
              ? response.map((c) => ({ value: c.id, label: c.contract_price }))
              : [],
          );
          break;  

           case "categories":
          response = await new CategoryService().getSelector();

          setCategoryData(
            Array.isArray(response)
              ? response.map((c) => ({ value: c.id, label: c.name }))
              : [],
          );
          break;  
          case "subCategories":
            response = await new SubCategoryService().getSelector();

            setSubCategoryData(
              Array.isArray(response)
                ? response.map((c) => ({
                    value: c.id,
                    label: c.label || c.subCategoryName,
                    categoryId: c.categoryId,
                  }))
                : [],
            );
            break;



          //   case "products":
          // response = await new ProductService().getSelector({ limit: 10000 });

          // const productList = Array.isArray(response)
          //   ? response
          //   : Array.isArray(response?.data)
          //     ? response.data
          //     : [];

          // setProductData(
          //   cacheSelectorData(
          //     productList.map((product) => ({
          //       value: product.id,
          //       label:
          //         product.productName ||
          //         product.name ||
          //         product.productId ||
          //         `Product ${product.id}`,
          //       // Human-readable unique product code (e.g. "P266416") —
          //       // distinct from `value`/`product.id`, which is the internal
          //       // numeric id. Consumers that need to display the code
          //       // (e.g. filter dropdowns) read this field.
          //       productId: product.productId ?? null,
          //       categoryId:
          //         product.categoryId ??
          //         product.category?.id ??
          //         product.category_id ??
          //         null,
          //       subCategoryId:
          //         product.subCategoryId ??
          //         product.subCategory?.id ??
          //         product.sub_category_id ??
          //         null,
          //       raw: product,
          //     }))
          //   )
          // );
          // break;


        case "products":
          response = await new ProductService().getSelector({ limit: 10000 });

          const productList = Array.isArray(response)
            ? response
            : Array.isArray(response?.data)
              ? response.data
              : [];

          setProductData(
          cacheSelectorData(
            productList.map((product) => ({
              value: product.id,
              label:
                product.productName ||
                product.name ||
                product.productId ||
                `Product ${product.id}`,
              productId: product.productId ?? null,

              // ADD THESE THREE — downstream productOptions reads them
              // directly off each productData entry, not off `raw`.
              isSecretCode: product.isSecretCode ?? false,
              secretCode: product.secretCode ?? null,
              productName: product.productName ?? null,

              categoryId:
                product.categoryId ??
                product.category?.id ??
                product.category_id ??
                null,
              subCategoryId:
                product.subCategoryId ??
                product.subCategory?.id ??
                product.sub_category_id ??
                null,
              raw: product,
            }))
          )
        );
          break;

      

          case "department":
          response = await new DepartmentService().getAll();

          setDepartmentsData(
            Array.isArray(response)
              ? response.map((c) => ({ value: c.id, label: c.name }))
              : [],
          );
          break;

          case "tax":
          response = await new TaxRulesService().getAll();

          setTaxData(
            Array.isArray(response)
              ? response.map((c) => ({ value: c.id, label: c.taxName }))
              : [],
          );
          break;

          case "fright":
          response = await new FrightRulesService().getAll();

          setFrightData(
            Array.isArray(response)
              ? response.map((c) => ({ value: c.id, label: c.ruleName }))
              : [],
          );
          break;

          case "zone":
          response = await new ZoneService().getAll();

          setZoneData(
            Array.isArray(response)
              ? response.map((c) => ({ value: c.id, label: c.zoneName }))
              : [],
          );
          break;

          case "qcpara":
          response = await new QcParameterService().getAll();

          setQcparaData(
            Array.isArray(response)
              ? response.map((c) => ({ value: c.id, label: c.zoneName }))
              : [],
          );
          break;
          case "debit":
          response = await new DebitNotesService().getAll();

          setDebitNotesData(
            Array.isArray(response)
              ? response.map((c) => ({ value: c.id, label: c.zoneName }))
              : [],
          );
          break;
          case "credit":
          response = await new CreditNotesService().getAll();

          setCreditNotesData(
            Array.isArray(response)
              ? response.map((c) => ({ value: c.id, label: c.zoneName }))
              : [],
          );
          break;

          case "invoice":
          response = await new SupplierInvoiceService().getAll();

          setInvoicesData(
            Array.isArray(response)
              ? response.map((c) => ({ value: c.id, label: c.vendorInvoiceNo }))
              : [],
          );
          break;

          case "grn":
          response = await new GoodsReceiveNotesService().getAll();

          setGrnData(
            Array.isArray(response)
              ? response.map((c) => ({ value: c.id, label: c.driverName }))
              : [],
          );
          break;

          case "inventory":
          response = await new InventoryService().getAll();

          setInventoryData(
            Array.isArray(response)
              ? response.map((c) => ({ value: c.id, label: c.name }))
              : [],
          );
          break;

          case "unit":
          response = await new UnitService().getSelector();

          setUnitData(
            Array.isArray(response)
              ? response.map((c) => ({ value: c.id, label: c.name }))
              : [],
          );
          break;

           case "brand":
          response = await new BrandService().getSelector();

          setBrandsData(
            Array.isArray(response)
              ? response.map((c) => ({ value: c.id, label: c.name }))
              : [],
          );
          break;

           case "uomGroup":
          response = await new UomGroupService().getSelector();

          setUomGroupsData(
            Array.isArray(response)
              ? response.map((c) => ({ value: c.id, label: c.name }))
              : [],
          );
          break;


        default:
          throw new Error("Unknown data type");
      }

      if (SELECTOR_CACHE_TYPES.has(type)) {
        return selectorCacheRef.current.get(type)?.data || [];
      }
    } catch (error) {
      console.error(`Error fetching ${type}:`, error);
      const described = describeError(error, { action: `load ${type}` });
      // A session expiry is handled once by the shared interceptor; do not
      // stamp one "failed to load" toast per selector on top of it.
      if (described.kind !== "auth") {
        toast.error(`Could not load ${humanizeDataType(type)}: ${described.message}`);
      }
    } finally {
      setLoading(false);
    }
    })();

    inFlightRef.current.set(type, promise);
    try {
      return await promise;
    } finally {
      inFlightRef.current.delete(type);
    }
  }, []);

  const clearCachedData = useCallback((type) => {
    if (type) {
      selectorCacheRef.current.delete(type);
      inFlightRef.current.delete(type);
      return;
    }

    selectorCacheRef.current.clear();
    inFlightRef.current.clear();
  }, []);

  // Phase D2 perf: memoize the Provider value so consumers only re-render
  // when one of the underlying state slices actually changes — not on every
  // unrelated parent update.
  const value = useMemo(() => ({
    employeesData,
    vehiclesData,
    dealersData,
    workshopsData,
    sectorData,
    allSectorsData,
    companiesData,
    tripsData,
    areasData,
    suppliersData,
    customerData,
    accountLedgerNamesData,
    bankListsData,
    incomesAllData,
    expensesAllData,
    vendorData,
    vendorInfoData,
    vendorCapabilityData,
    vendorKpiData,
    vendorContractData,
    vendorContractItemData,
    categoryData,
    subCategoryData,
    productData,
    brandsData,
    uomGroupsData,
    departmentsData,
    taxData,
    frightData,
    zoneData,
    qcparaData,
    debitNotesData,
    creditNotesData,
    invoicesData,
    grnData,
    inventoryData,
    unitData,
    loading,
    fetchData,
    clearCachedData,
  }), [
    employeesData, vehiclesData, dealersData, workshopsData, sectorData, allSectorsData, companiesData,
    tripsData, areasData, suppliersData, customerData, accountLedgerNamesData, bankListsData,
    incomesAllData, expensesAllData, vendorData, vendorInfoData, vendorCapabilityData,
    vendorKpiData, vendorContractData, vendorContractItemData, categoryData, subCategoryData, productData,brandsData,uomGroupsData,
    departmentsData, taxData, frightData, zoneData, qcparaData, debitNotesData,
    creditNotesData, invoicesData, grnData, inventoryData, unitData, loading, fetchData, clearCachedData,
  ]);

  return (
    <GlobalDataContext.Provider value={value}>
      {children}
    </GlobalDataContext.Provider>
  );
};

// Hook to use global data
export const useGlobalData = () => useContext(GlobalDataContext);