import React from "react";
import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import dayjs from "dayjs";
import PdfVerificationSeal from "@/components/printing/PdfVerificationSeal";

const styles = StyleSheet.create({
  page: { padding: 10, fontSize: 9, fontFamily: "NotoSansBengali" },
  table: {
    display: "table",
    width: "auto",
    borderStyle: "solid",
    borderColor: "#000",
    borderWidth: 1,
    borderRightWidth: 0,
    borderBottomWidth: 0,
  },
  row: { flexDirection: "row", minHeight: 24 },
  col: {
    flex: 1,
    borderStyle: "solid",
    borderColor: "#000",
    borderBottomWidth: 1,
    borderRightWidth: 1,
    borderTopWidth: 1,
    textAlign: "center",
    justifyContent: "center",
    paddingVertical: 2,
  },
  header: { backgroundColor: "#eee", fontWeight: "bold" },
  footer: { position: "absolute", bottom: 20, left: 10, fontSize: 6, color: "#666" }
});

// Grid column widths for Stock Ledger
const columnWidths = [
  0.4, // 0  SL
  1.0, // 1  Date
  2.5, // 2  Product & Sector
  1.2, // 3  Tran. Type
  1.3, // 4  Reference
  0.8, // 5  In (+)
  0.8, // 6  Out (-)
  1.0, // 7  Balance
];

const today = dayjs().format("DD-MM-YYYY");

const StockLedgerPrint = ({ data = [], printRecord = null, filters = null }) => {
  const snapshot = printRecord?.snapshot || {};
  const rows = Array.isArray(snapshot?.rows) && snapshot.rows.length ? snapshot.rows : data;
  const effectiveFilters = filters || snapshot?.filters || {};

  return (
    <Document>
      <Page size="A4" orientation="landscape" style={styles.page}>
        {/* Standard Company Header */}
        <View style={{ marginBottom: 10, textAlign: "center" }}>
          <Text style={{ fontSize: 18, fontWeight: "bold" }}>
            Supply Chain
          </Text>
          <Text style={{ fontSize: 12, marginTop: 2 }}>
            OFFICE: 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor, Maghbazar, Dhaka-1217.
          </Text>
          <Text style={{ fontSize: 10, marginTop: 1, color: "#444" }}>
            Farm: Shanbandha, Sagardighi, Ghatail, Tangail | Contact: 01705463375, 02-9356947
          </Text>
        </View>

        {/* Title & Filter Info */}
        <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 5, borderBottom: 1, marginBottom: 5 }}>
          <View>
            <Text style={{ fontSize: 14, fontWeight: "bold" }}>STOCK MOVEMENT LEDGER</Text>
            <Text style={{ fontSize: 8, color: "#555" }}>
              Period: {effectiveFilters?.startDate || "Opening"} to {effectiveFilters?.endDate || today} | Type: {effectiveFilters?.type || "All Transactions"}
            </Text>
          </View>
          <Text style={{ fontSize: 10, fontWeight: "bold" }}>Print Date: {today}</Text>
        </View>

        <PdfVerificationSeal printRecord={printRecord} />

        {/* Ledger Table */}
        <View style={styles.table}>
          {/* Header Row */}
          <View style={[styles.row, styles.header]}>
            {["SL", "Date", "Product & Sector Details", "Tran. Type", "Reference", "In (+)", "Out (-)", "Balance"].map((col, i) => (
              <View key={i} style={[styles.col, { flex: columnWidths[i] }]}>
                <Text>{col}</Text>
              </View>
            ))}
          </View>

          {/* Data Rows */}
          {rows?.map((item, i) => (
            <View style={styles.row} key={i} wrap={false}>
              <View style={[styles.col, { flex: columnWidths[0] }]}>
                <Text>{i + 1}</Text>
              </View>
              <View style={[styles.col, { flex: columnWidths[1] }]}>
                <Text>{item.date || "—"}</Text>
              </View>
              <View style={[styles.col, { flex: columnWidths[2], textAlign: "left", paddingLeft: 4 }]}>
                <Text style={{ fontWeight: "bold" }}>{item.productName}</Text>
                <Text style={{ fontSize: 7, color: "#555" }}>Sector: {item.sectorName}</Text>
              </View>
              <View style={[styles.col, { flex: columnWidths[3] }]}>
                <Text style={{ fontSize: 8 }}>{item.transactionTypeLabel}</Text>
              </View>
              <View style={[styles.col, { flex: columnWidths[4] }]}>
                <Text>{item.referenceNo || "—"}</Text>
              </View>
              <View style={[styles.col, { flex: columnWidths[5] }]}>
                <Text style={{ color: item.inQty > 0 ? "green" : "#000" }}>{item.inQty || 0}</Text>
              </View>
              <View style={[styles.col, { flex: columnWidths[6] }]}>
                <Text style={{ color: item.outQty > 0 ? "red" : "#000" }}>{item.outQty || 0}</Text>
              </View>
              <View style={[styles.col, { flex: columnWidths[7], backgroundColor: "#f9f9f9" }]}>
                <Text style={{ fontWeight: "bold" }}>{item.balanceQty}</Text>
              </View>
            </View>
          ))}
        </View>

        {/* Signature Section */}
        <View style={{ marginTop: 60, flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 10 }}>
          {["Prepared By", "Store In-Charge", "Verified By", "Authorized By"].map((label, i) => (
            <View key={i} style={{ width: 140, alignItems: "center" }}>
              <View style={{ borderTopWidth: 1, width: "100%", marginBottom: 2 }} />
              <Text style={{ fontSize: 9 }}>{label}</Text>
            </View>
          ))}
        </View>

        {/* System Footer */}
        <View style={styles.footer}>
          <Text>SCM - Inventory Ledger System | Generated by SCM Module | Page 1 of 1</Text>
        </View>
      </Page>
    </Document>
  );
};

export default StockLedgerPrint;