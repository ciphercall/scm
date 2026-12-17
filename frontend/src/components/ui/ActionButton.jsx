import SimpleMenu from "@/pages/vendors/SimpleMenu";
import { actions as vendorActions } from "@/pages/vendors/action";

export default function ActionButton({ row, handleAction, actions = vendorActions }) {
  const id = row?.id ?? row;

  return (
    <SimpleMenu
      actions={actions}
      handleAction={handleAction}
      id={id}
      DropClassName="left-0"
    />
  );
}
