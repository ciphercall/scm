import DataTable from "react-data-table-component";
import { StyleSheetManager } from "styled-components";
import { useSelector } from "react-redux";
import { getCustomStyles } from "@/components/ui/data-table-component/CustomStyles";
import initTheme from "@/components/ui/data-table-component/CustomTheme";

initTheme();

const DTC_STYLED_PROPS = new Set([
  "center", "right", "minWidth", "grow", "wrap", "compact",
  "allowOverflow", "hide", "button", "noPadding",
]);

const shouldForwardProp = (prop) => !DTC_STYLED_PROPS.has(prop);

export default function CommonDataTable(props) {
  const { darkMode } = useSelector((state) => state.layout);

  return (
    <StyleSheetManager shouldForwardProp={shouldForwardProp}>
      <DataTable
        customStyles={getCustomStyles(darkMode)}
        theme={darkMode ? "solarized" : "default"}
        striped
        {...props}
      />
    </StyleSheetManager>
  );
}
