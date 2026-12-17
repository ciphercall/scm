export const APPROVAL_CAPABILITY_KEYS = {
  vendorPaymentApprovalLimit: 'vendor_payment.approval_limit',
};

export function buildApprovalCapabilitiesPayload(assignments = []) {
  const normalized = assignments
    .map((assignment) => ({
      approvalCapabilityId: Number(assignment?.approvalCapabilityId),
      companyId:
        assignment?.companyId === '' || assignment?.companyId === null || typeof assignment?.companyId === 'undefined'
          ? null
          : Number(assignment.companyId),
      value:
        assignment?.value === null || typeof assignment?.value === 'undefined'
          ? ''
          : String(assignment.value).trim(),
    }))
    .filter((assignment) => Number.isInteger(assignment.approvalCapabilityId) && assignment.value !== '');

  return JSON.stringify(normalized);
}

export function resolveApprovalCapability(assignments = [], key, companyId = null) {
  const scopedAssignments = assignments.filter((assignment) => assignment?.key === key);

  const preferences = [
    { sourceType: 'user', companyId },
    { sourceType: 'role', companyId },
    { sourceType: 'user', companyId: null },
    { sourceType: 'role', companyId: null },
  ];

  for (const preference of preferences) {
    const match = scopedAssignments.find((assignment) => {
      if (assignment?.sourceType !== preference.sourceType) {
        return false;
      }

      if (preference.companyId === null) {
        return assignment?.companyId === null || typeof assignment?.companyId === 'undefined';
      }

      return Number(assignment?.companyId) === Number(preference.companyId);
    });

    if (match) {
      return match;
    }
  }

  return null;
}

export function formatApprovalCapabilityValue(assignment) {
  if (!assignment) {
    return 'Not set';
  }

  if (assignment?.valueType === 'decimal') {
    return `৳${Number(assignment?.value || 0).toLocaleString()}`;
  }

  return String(assignment?.value ?? '');
}

export function summarizeApprovalCapabilities(assignments = []) {
  if (!Array.isArray(assignments) || assignments.length === 0) {
    return 'Not set';
  }

  return assignments
    .map((assignment) => {
      const scopeLabel = assignment?.companyName ? ` (${assignment.companyName})` : '';
      return `${assignment?.label || assignment?.key}: ${formatApprovalCapabilityValue(assignment)}${scopeLabel}`;
    })
    .join(' | ');
}