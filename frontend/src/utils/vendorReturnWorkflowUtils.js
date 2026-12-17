export function resolveVendorReturnAllowedActions(record, { canUpdate, canApprove }) {
  const actions = [];

  if (record?.canSubmit && canUpdate) {
    actions.push("submit");
  }
  if (record?.canApprove && canApprove) {
    actions.push("approve");
  }
  if (record?.canShip && canApprove) {
    actions.push("ship");
  }
  if (record?.canMarkReceived && canApprove) {
    actions.push("receive");
  }
  if (record?.canReceiveReplacement && canApprove) {
    actions.push("receiveReplacement");
  }
  if (record?.canLinkCreditNote && canApprove) {
    actions.push("linkCreditNote");
  }
  if (record?.canClose && canApprove) {
    actions.push("close");
  }
  if (record?.canCancel && canApprove) {
    actions.push("cancel");
  }

  return actions;
}
