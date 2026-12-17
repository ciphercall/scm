import React from "react";
import { Page, Text, View } from "@react-pdf/renderer";
import { styles } from "./pdfStyles.jsx";
import CompanyHeaderPDF from "./CompanyHeaderPDF.jsx";
import ChallanBodyPDF from "./ChallanBodyPDF.jsx";
import dayjs from "dayjs";

const CopyPairPagePDF = ({
  delivery,
  badge = "CHALLAN",
  mainDealerForSub = null,
  deliveries = [], // New prop for invoice mode
  poweredBy,
  saleDetails = [],
}) => {
  // For challan, use delivery prop
  const headerProps = {
    date: delivery?.invoiceDate || delivery?.deliveryDate,
    challanNo: delivery?.chicks?.chicksId || `DLV-${delivery?.id}`,
  };

  return (
    <>
      {poweredBy === "challan" && (
        <Page size="A4" style={styles.page}>
          {/* Office Copy */}
          <CompanyHeaderPDF
            {...headerProps}
            delivery={delivery}
            badge={badge}
            mainDealer={mainDealerForSub}
            copyLabel="Office Copy"
            poweredBy={poweredBy}
          />
          <ChallanBodyPDF
            delivery={delivery}
            badge={badge}
            mainDealer={mainDealerForSub}
            poweredBy={poweredBy}
          />

          {/* footer */}
          <View style={styles.footer}>
            <Text>Generated on: {dayjs().format("DD MMM YYYY, HH:mm")}</Text>
            <Text>Powered by ERP • Challan</Text>
          </View>

          {/* Cut line */}
          <View style={styles.cutLine}>
            <Text>Cut Here</Text>
          </View>

          {/* Customer Copy */}
          <CompanyHeaderPDF
            {...headerProps}
            delivery={delivery}
            badge={badge}
            mainDealer={mainDealerForSub}
            copyLabel="Customer Copy"
            poweredBy={poweredBy}
          />
          <ChallanBodyPDF
            delivery={delivery}
            badge={badge}
            mainDealer={mainDealerForSub}
            poweredBy={poweredBy}
          />

          {/* footer */}
          <View style={styles.footer}>
            <Text>Generated on: {dayjs().format("DD MMM YYYY, HH:mm")}</Text>
            <Text>Powered by ERP • Challan</Text>
          </View>
        </Page>
      )}

      {poweredBy === "invoice" && (
        <Page size="A4" style={styles.page}>
          {deliveries.map((deliveryItem) => (
            <View key={deliveryItem.id} style={styles.fullPage}>
              <CompanyHeaderPDF
                date={deliveryItem?.invoiceDate || deliveryItem?.deliveryDate}
                invoiceNo={
                  deliveryItem?.chicks?.chicksId || `DLV-${deliveryItem?.id}`
                }
                delivery={deliveryItem}
                poweredBy={poweredBy}
                badge="MAIN" // ✅ always main now
                copyLabel="Invoice" // ✅ no sub-dealer copies
              />

              <ChallanBodyPDF
                delivery={deliveryItem}
                badge="MAIN"
                poweredBy={poweredBy}
                saleDetails={saleDetails}
              />

              {/* Footer */}
              <View style={styles.footer}>
                <Text>
                  Generated on: {dayjs().format("DD MMM YYYY, HH:mm")}
                </Text>
                <Text>Powered by ERP • Invoice</Text>
              </View>
            </View>
          ))}
        </Page>
      )}
    </>
  );
};

export default CopyPairPagePDF;
