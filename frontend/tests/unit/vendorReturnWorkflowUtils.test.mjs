import assert from "node:assert/strict";
import { resolveVendorReturnAllowedActions } from "../../src/utils/vendorReturnWorkflowUtils.js";

const permissions = { canUpdate: true, canApprove: true };

assert.deepEqual(
  resolveVendorReturnAllowedActions(
    {
      status: "received_by_vendor",
      expectedResolution: "replacement",
      canReceiveReplacement: true,
      canClose: false,
    },
    permissions,
  ),
  ["receiveReplacement"],
);

assert.deepEqual(
  resolveVendorReturnAllowedActions(
    {
      status: "received_by_vendor",
      expectedResolution: "credit_note",
      canLinkCreditNote: true,
      canClose: false,
    },
    permissions,
  ),
  ["linkCreditNote"],
);

assert.deepEqual(
  resolveVendorReturnAllowedActions(
    {
      status: "replacement_received",
      expectedResolution: "replacement",
      canClose: true,
    },
    permissions,
  ),
  ["close"],
);

console.log("vendorReturnWorkflowUtils.test.mjs passed");
