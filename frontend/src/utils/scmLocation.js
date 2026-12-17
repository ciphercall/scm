function normalizeId(value) {
  if (value === null || value === undefined || value === "") {
    return "";
  }

  return String(value);
}

export function getSectorCompanyId(sector) {
  const record = sector?.raw || sector;

  return normalizeId(record?.companyId || record?.company?.id || record?.company_id);
}

/** Pass-through for sector lists that are already Stage-A filtered (e.g. getSectorFilterList). */
export function allSectorsForForms(sectors = []) {
  return Array.isArray(sectors) ? sectors : [];
}

export function filterSectorsByCompany(sectors = [], companyId) {
  const normalizedCompanyId = normalizeId(companyId);

  if (!normalizedCompanyId) {
    return sectors;
  }

  return sectors.filter((sector) => {
    const sectorCompanyId = getSectorCompanyId(sector);
    return !sectorCompanyId || sectorCompanyId === normalizedCompanyId;
  });
}

export function getCompanyIdFromSector(sectors = [], sectorId) {
  const normalizedSectorId = normalizeId(sectorId);

  if (!normalizedSectorId) {
    return "";
  }

  const match = sectors.find((sector) => normalizeId(sector?.value || sector?.id) === normalizedSectorId);
  return getSectorCompanyId(match);
}

export function sectorMatchesCompany(sectors = [], sectorId, companyId) {
  const normalizedCompanyId = normalizeId(companyId);
  const normalizedSectorId = normalizeId(sectorId);

  if (!normalizedSectorId || !normalizedCompanyId) {
    return true;
  }

  const sectorCompanyId = getCompanyIdFromSector(sectors, normalizedSectorId);
  return !sectorCompanyId || sectorCompanyId === normalizedCompanyId;
}