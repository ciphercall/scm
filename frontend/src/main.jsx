import React from "react";
import ReactDOM from "react-dom/client";
import { Font } from "@react-pdf/renderer";
import notoSansBengaliRegular from "./assets/fonts/NotoSansBengali-Regular.ttf";
import notoSansBengaliBold from "./assets/fonts/NotoSansBengali-Bold.ttf";
import { StyleSheetManager } from "styled-components";
import "leaflet/dist/leaflet.css";
// import "@fontsource-variable/inter/index.css";
import App from "./App";
import "simplebar-react/dist/simplebar.min.css";
import "flatpickr/dist/themes/light.css";
import "../src/assets/scss/app.scss";
import { BrowserRouter } from "react-router-dom";
import "react-toastify/dist/ReactToastify.css";
import { Provider } from "react-redux";
import store from "./store";
import "./styles/global.css";
import { PrimeReactProvider } from "primereact/api";
import "primereact/resources/primereact.min.css";
import "primeicons/primeicons.css"; // Icons
import { installSweetAlertAlertBridge } from "./utils/sweetAlertToast";
import { installDisableNumberInputScroll } from "./utils/disableNumberInputScroll";
import { installGlobalErrorHandlers } from "./lib/errorEnvelope";
import { notifyError } from "./lib/toast";
import ErrorBoundary from "./components/common/ErrorBoundary";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import dateOnlyParse from "./utils/dateOnlyPlugin";

installSweetAlertAlertBridge();
installDisableNumberInputScroll();
installGlobalErrorHandlers((message) => notifyError(message, { id: "global-error" }));

Font.register({
  family: "NotoSansBengali",
  fonts: [
    { src: notoSansBengaliRegular, fontWeight: "normal" },
    { src: notoSansBengaliBold, fontWeight: "bold" },
  ],
});
dayjs.extend(dateOnlyParse);

const DTC_STYLED_PROPS = new Set([
  "center", "right", "minWidth", "grow", "wrap", "compact",
  "allowOverflow", "hide", "button", "noPadding",
]);

ReactDOM.createRoot(document.getElementById("root")).render(
  <StyleSheetManager shouldForwardProp={(prop) => !DTC_STYLED_PROPS.has(prop)}>
    <BrowserRouter
      future={{
        v7_startTransition: true,
        v7_relativeSplatPath: true,
      }}
    >
      <PrimeReactProvider>
        <Provider store={store}>
          <ErrorBoundary>
            <App />
          </ErrorBoundary>
        </Provider>
      </PrimeReactProvider>
    </BrowserRouter>
  </StyleSheetManager>
);
