let draftItemKeyCounter = 0;

function hasValue(value) {
  return value !== undefined && value !== null && value !== "";
}

export function createDraftItem(template, overrides = {}, options = {}) {
  const {
    prefix = "draft-item",
    stableFields = [],
    keyField = "clientKey",
  } = options;

  draftItemKeyCounter += 1;

  const stableKey = stableFields
    .map((field) => overrides[field])
    .find(hasValue);

  return {
    ...template,
    ...overrides,
    [keyField]: hasValue(overrides[keyField]) ? String(overrides[keyField]) : hasValue(stableKey) ? String(stableKey) : `${prefix}-${draftItemKeyCounter}`,
  };
}