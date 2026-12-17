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
  summaryBox: { 
    flexDirection: "row", 
    justifyContent: "space-between", 
    padding: 6, 
    borderWidth: 1, 
    borderColor: "#000", 
    marginBottom: 8, 
    backgroundColor: "#f9fafb" 
  },
  footer: { position: "absolute", bottom: 20, left: 10, fontSize: 6, color: "#666" }
});

// Synced column widths for Stock Reservation Report
const columnWidths = [
  0.4, // 0  SL
  1.4, // 1  Doc Ref
  2.5, // 2  Product / Sector
  0.8, // 3  Reserved
  0.8, // 4  Issued
  0.8, // 5  Remaining
  1.2, // 6  Req. Date
  1.2, // 7  Department
  0.8, // 8  Status
];

const today = dayjs().format("DD-MM-YYYY");

const StockReservationPrint = ({ data = [], printRecord = null }) => {
  const snapshot = printRecord?.snapshot || {};
  const rows = Array.isArray(snapshot?.rows) && snapshot.rows.length ? snapshot.rows : data;
  const totals = {
    qty: rows?.reduce((s, r) => s + (r.reservedQty || 0), 0),
    active: rows?.filter(r => !r.isCancelled && !r.isFulfilled).length
  };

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
          <Text style={{ fontSize: 12, marginTop: 1 }}>
            Mobile: 01705463375, 01735-011700, 01763-542551 (Office), 02-9356947
          </Text>
          <Text style={{ fontSize: 12, marginTop: 1 }}>
            FARM: Shanbandha, Sagardighi, Ghatail, Tangail, Mobile: 01705463354
          </Text>
        </View>

        {/* Title Section */}
        <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 5 }}>
          <Text style={{ fontSize: 14, fontWeight: "bold" }}>STOCK RESERVATION SUMMARY REPORT</Text>
          <Text style={{ fontSize: 10, fontWeight: "bold" }}>Date: {today}</Text>
        </View>

        <PdfVerificationSeal printRecord={printRecord} />

        {/* KPI / Summary Box */}
        <View style={styles.summaryBox}>
          <Text style={{ fontWeight: "bold" }}>Total Items: {rows?.length || 0}</Text>
          <Text style={{ fontWeight: "bold" }}>Gross Reserved Qty: {totals.qty}</Text>
          <Text style={{ fontWeight: "bold" }}>Active Reservations: {totals.active}</Text>
        </View>

        {/* Table Section */}
        <View style={styles.table}>
          {/* Table Header */}
          <View style={[styles.row, styles.header]}>
            {["SL", "Doc Ref", "Product / Sector Information", "Reserved", "Issued", "Rem.", "Req. Date", "Department", "Status"].map((col, i) => (
              <View key={i} style={[styles.col, { flex: columnWidths[i] }]}>
                <Text>{col}</Text>
              </View>
            ))}
          </View>

          {/* Data Rows */}
          {rows?.map((item, i) => (
            <View style={styles.row} key={item.id || i} wrap={false}>
              <View style={[styles.col, { flex: columnWidths[0] }]}>
                <Text>{i + 1}</Text>
              </View>
              <View style={[styles.col, { flex: columnWidths[1] }]}>
                <Text style={{ fontWeight: "bold" }}>{item.documentNo || "—"}</Text>
              </View>
              <View style={[styles.col, { flex: columnWidths[2], textAlign: "left", paddingLeft: 4 }]}>
                <Text style={{ fontWeight: "bold" }}>{item.productName}</Text>
                <Text style={{ fontSize: 7, color: "#444" }}>Sector: {item.sectorName}</Text>
              </View>
              <View style={[styles.col, { flex: columnWidths[3] }]}>
                <Text>{item.reservedQty || 0}</Text>
              </View>
              <View style={[styles.col, { flex: columnWidths[4] }]}>
                <Text>{item.issuedQty || 0}</Text>
              </View>
              <View style={[styles.col, { flex: columnWidths[5] }]}>
                <Text style={{ fontWeight: "bold" }}>{item.remainingQty || 0}</Text>
              </View>
              <View style={[styles.col, { flex: columnWidths[6] }]}>
                <Text>{item.requiredDate || "—"}</Text>
              </View>
              <View style={[styles.col, { flex: columnWidths[7] }]}>
                <Text>{item.departmentName || "General"}</Text>
              </View>
              <View style={[styles.col, { flex: columnWidths[8] }]}>
                <Text style={{ fontWeight: "bold" }}>
                  {item.status?.toUpperCase().substring(0, 3) || "—"}
                </Text>
              </View>
            </View>
          ))}
        </View>

        {/* Signature Footer */}
        <View style={{ marginTop: 50, flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 20 }}>
          <View style={{ borderTopWidth: 1, width: 160, textAlign: "center", paddingTop: 5 }}>
            <Text>Inventory Controller</Text>
            <Text style={{ fontSize: 6, color: "#666" }}>Stock Verified By</Text>
          </View>
          <View style={{ borderTopWidth: 1, width: 160, textAlign: "center", paddingTop: 5 }}>
            <Text>Warehouse Manager</Text>
            <Text style={{ fontSize: 6, color: "#666" }}>Authorized By</Text>
          </View>
          <View style={{ borderTopWidth: 1, width: 160, textAlign: "center", paddingTop: 5 }}>
            <Text>Dept. Head</Text>
            <Text style={{ fontSize: 6, color: "#666" }}>Acknowledgment</Text>
          </View>
        </View>

        {/* System Footer */}
        <View style={styles.footer}>
          <Text>SCM - Inventory Management | Generated: {dayjs().format("YYYY-MM-DD HH:mm")}</Text>
        </View>
      </Page>
    </Document>
  );
};

export default StockReservationPrint;