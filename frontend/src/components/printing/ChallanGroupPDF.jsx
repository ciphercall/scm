import React from "react";
import { Document } from "@react-pdf/renderer";
import CopyPairPagePDF from "./CopyPairPagePDF.jsx";

const ChallanGroupPDF = ({ groups, poweredBy }) => {
  return (
    <Document title={poweredBy === "challan" ? "Challan" : "Invoice"}>
      {/* Challan */}
      {poweredBy === "challan" &&
        groups.map((group, idx) => {
          const main =
            group?.mainDelivery ||
            (group?.deliveries || []).find((d) => d?.role === "main");
          const subs =
            group?.subDeliveries ||
            (group?.deliveries || []).filter((d) => d?.role === "sub");

          if (!main && (!subs || !subs.length)) return null;

          const mainDealer = main?.dealer || null;

          return (
            <React.Fragment key={idx}>
              {/* MAIN -> own page */}
              {main && (
                <CopyPairPagePDF
                  delivery={main}
                  badge="MAIN"
                  mainDealerForSub={mainDealer}
                  poweredBy={poweredBy}
                />
              )}

              {/* Each SUB -> own page */}
              {Array.isArray(subs) &&
                subs.map((sd) => (
                  <CopyPairPagePDF
                    key={sd?.id}
                    delivery={sd}
                    badge="SUB"
                    mainDealerForSub={mainDealer}
                    poweredBy={poweredBy}
                  />
                ))}
            </React.Fragment>
          );
        })}

      {/* Invoice - All deliveries on the same page without separating by sub-dealers */}
      {poweredBy === "invoice" &&
        groups.map((group, idx) => {
          const main =
            group?.mainDelivery ||
            (group?.deliveries || []).find((d) => d?.role === "main");
          if (!main) return null; // no main found

          return (
            <CopyPairPagePDF
              key={idx}
              deliveries={[main]}
              poweredBy={poweredBy}
              saleDetails={group?.saleDetails}
            />
          );
        })}
    </Document>
  );
};

export default ChallanGroupPDF;
