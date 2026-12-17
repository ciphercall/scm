export const getMergedVendorData = (vendors, capabilities, contracts, contractItems, kpis) => {
  return vendors.map(vendor => ({
    ...vendor,
    capabilities: capabilities.filter(c => c.vendor.id === vendor.id),
    contracts: contracts.filter(con => con.vendor.id === vendor.id),
    contractItems: contractItems.filter(ci => ci.contract.vendor_id === vendor.id),
    kpis: kpis.filter(k => k.id === vendor.id)
  }));
};