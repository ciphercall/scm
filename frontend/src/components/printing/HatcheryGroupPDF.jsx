import React from "react";
import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import CompanyHeaderPDF from "@/components/printing/CompanyHeaderPDF.jsx";
import dayjs from "dayjs";

const styles = StyleSheet.create({
  page: {
    padding: 20,
    fontSize: 9,
    fontFamily: "NotoSansBengali",
  },
  table: {
    display: "table",
    width: "auto",
    borderStyle: "solid",
    borderColor: "#000",
    borderWidth: 1,
    borderRightWidth: 0,
    borderBottomWidth: 0,
  },
  row: {
    flexDirection: "row",
    minHeight: 24,
  },
  col: {
    flex: 1,
    borderStyle: "solid",
    borderColor: "#000",
    borderBottomWidth: 1,
    borderRightWidth: 1,
    borderTopWidth: 1, // <--- Add top border here
    textAlign: "center",
    justifyContent: "center",
    paddingVertical: 2,
  },
  header: {
    backgroundColor: "#eee",
    fontWeight: "bold",
  },
});

const columnWidths = [0.4, 1.0, 2.0, 2.5, 2.0, 1.3, 0.4];
const Status = [
  {
    value: "delivered",
    label: "DLD",
  },
  {
    value: "Approved",
    label: "APD",
  },
  {
    value: "declined",
    label: "DND",
  },
];

const HatcheryGroupPDF = ({
  rows,
  invDate,
  selectedRoutes,
  selectedSector,
  companyLabel,
}) => (
  <Document>
    <Page size="A4" orientation="landscape" style={styles.page}>
      <CompanyHeaderPDF
        date={invDate}
        routes={selectedRoutes}
        sector={selectedSector}
        title="Hatchery Group"
        poweredBy="company"
        companyLabel={companyLabel} //add
      />

      <View style={styles.table}>
        {/* Header row */}
        <View style={[styles.row, styles.header]} wrap={false}>
          {[
            "ID",
            "Sector & Dates",
            "Distribution",
            "Products",
            "Address",
            "Note",
            "Status",
          ].map((col, i) => (
            <View
              style={[
                styles.col,
                { flex: columnWidths[i], justifyContent: "center" },
              ]}
              key={col}
            >
              <Text>{col}</Text>
            </View>
          ))}
        </View>

        {/* Data rows */}
        {rows.map((row, index) => (
          <View
            style={styles.row}
            key={row.id}
            wrap={false} // keep row together
          >
            {/* ID */}
            <View style={[styles.col, { flex: columnWidths[0] }]}>
              <Text>{index + 1}</Text>
            </View>

            {/* Sector */}
            <View style={[styles.col, { flex: columnWidths[1] }]}>
              {!selectedSector && <Text>{row.sector || "—"}</Text>}
              <Text
                style={{
                  fontSize: 8,
                }}
              >
                S ID: {row.chicks || "—"}
              </Text>
              <Text>
                IN D:{" "}
                {row.invoiceDate
                  ? dayjs(row.invoiceDate).format("DD-MM-YYYY")
                  : "—"}
              </Text>
              <Text>
                {" "}
                Dl D:{" "}
                {row.deliveryDate
                  ? dayjs(row.deliveryDate).format("DD-MM-YYYY")
                  : "—"}
              </Text>
            </View>

            {/* Distribution */}
            <View style={[styles.col, { flex: columnWidths[2] }]}>
              {row.mainDelivery && (
                <Text
                  style={{
                    textAlign: "center",
                    borderBottomWidth: row.subDeliveries?.length ? 1 : 0,
                    borderColor: "#000",
                  }}
                >
                  (M) {row.mainDelivery.dealer?.tradeName || "—"}{" "}
                  {row.mainDelivery.dealer?.dealerCode || "—"} —{" "}
                  {row.mainDelivery?.recPhone}
                </Text>
              )}
              {row.subDeliveries?.map((sub, subIndex) => (
                <Text
                  key={sub.id || subIndex}
                  style={{
                    textAlign: "center",
                    borderBottomWidth:
                      subIndex < row.subDeliveries.length - 1 ? 1 : 0,
                    borderColor: "#000",
                  }}
                >
                  (S) {sub.recName || "—"} — {sub.recPhone || "—"}
                </Text>
              ))}
            </View>

            {/* Products */}
            <View style={[styles.col, { flex: columnWidths[3] }]}>
              <View
                style={{
                  borderBottomWidth: row.subDeliveries?.length ? 1 : 0,
                  borderColor: "#000",
                }}
              >
                {row.mainDelivery?.delivery_details?.map((item, i) => {
                  const boxCount =
                    parseFloat(item.sQty || 0) /
                    parseFloat(item.product?.sizeOrWeight || 1);
                  return (
                    <Text
                      key={`main-${i}`}
                      style={{ textAlign: "center", paddingVertical: 1 }}
                    >
                      {item.product?.shortName || "—"} [S:{item.sQty}, Box:{" "}
                      {boxCount % 1 !== 0 ? Math.floor(boxCount) + 1 : boxCount}
                      ]
                    </Text>
                  );
                })}
              </View>

              {row.subDeliveries?.map((sub, subIndex) => {
                return (
                  <View
                    key={sub.id}
                    style={{
                      borderBottomWidth:
                        subIndex < row.subDeliveries.length - 1 ? 1 : 0,
                      borderColor: "#000",
                      paddingBottom: 2,
                    }}
                  >
                    {sub.delivery_details?.map((item, i) => {
                      const boxCount =
                        parseFloat(item.sQty || 0) /
                        parseFloat(item.product?.sizeOrWeight || 1);
                      return (
                        <Text
                          key={`${sub.id}-${i}`}
                          style={{ textAlign: "center", paddingVertical: 1 }}
                        >
                          {item.product?.shortName || "—"} [S:{item.sQty}, Box:{" "}
                          {boxCount % 1 !== 0
                            ? Math.floor(boxCount) + 1
                            : boxCount}
                          ]
                        </Text>
                      );
                    })}
                  </View>
                );
              })}
            </View>

            {/* Address */}
            <View style={[styles.col, { flex: columnWidths[4] }]}>
              {row.mainDelivery && (
                <Text
                  style={{
                    textAlign: "center",
                    borderBottomWidth: row.subDeliveries?.length ? 1 : 0,
                    borderColor: "#000",
                  }}
                >
                  {row.mainDelivery?.dAddress || "—"}
                </Text>
              )}
              {row.subDeliveries?.map((sub, subIndex) => (
                <Text
                  key={sub.id || subIndex}
                  style={{
                    textAlign: "center",
                    borderBottomWidth:
                      subIndex < row.subDeliveries.length - 1 ? 1 : 0,
                    borderColor: "#000",
                  }}
                >
                  {sub.dAddress || "—"}
                </Text>
              ))}
            </View>

            {/* Note */}
            <View style={[styles.col, { flex: columnWidths[5] }]}>
              <Text>{row.note || "—"}</Text>
            </View>

            {/* Status */}
            {/* Status */}
            <View style={[styles.col, { flex: columnWidths[6] }]}>
              <Text>
                {Status.find(
                  (s) =>
                    s.value.toLowerCase() === (row.status || "").toLowerCase(),
                )?.label || "—"}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </Page>
  </Document>
);

export default HatcheryGroupPDF;
