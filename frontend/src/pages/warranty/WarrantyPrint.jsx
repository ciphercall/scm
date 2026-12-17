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
});

// Column widths synchronized with your system grid
const columnWidths = [
  0.4, // 0  SL
  2.4, // 1  Product / Asset Name
  1.2, // 2  Serial Number
  1.5, // 3  Vendor Details
  1.0, // 4  Warranty Type
  1.0, // 5  Start Date
  1.0, // 6  Expiry Date
  0.6, // 7  Claims
  0.9, // 8  Days Left
  1.0, // 9  Liaison
  1.0, // 10 Location/Dept
  0.7, // 11 Status
];

const today = dayjs().format("DD-MM-YYYY");

const WarrantyPrint = ({ data = [], printRecord = null }) => {
  const snapshot = printRecord?.snapshot || {};
  const rows = Array.isArray(snapshot?.rows) && snapshot.rows.length ? snapshot.rows : data;

  return (
    <Document>
      <Page size="A4" orientation="landscape" style={styles.page}>
        {/* Company Details */}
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
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            paddingVertical: 5,
          }}
        >
          <Text style={{ fontSize: 14, fontWeight: "bold" }}>Product Warranty & Coverage Report</Text>
          <Text style={{ fontSize: 10, fontWeight: "bold" }}>Date: {today}</Text>
        </View>

        <PdfVerificationSeal printRecord={printRecord} />

        {/* Table */}
        <View style={styles.table}>
          {/* Header Row */}
          <View style={[styles.row, styles.header]} wrap={false}>
            {[
              "SL",
              "Product / Asset Name",
              "Serial No",
              "Vendor",
              "Type",
              "Start Date",
              "Expiry Date",
              "Clm",
              "Remaining",
              "Liaison",
              "Location",
              "Status",
            ].map((col, i) => (
              <View
                key={i}
                style={[
                  styles.col,
                  { flex: columnWidths[i], justifyContent: "center" },
                ]}
              >
                <Text>{col}</Text>
              </View>
            ))}
          </View>

          {/* Data Rows */}
          {rows.map((row, index) => {
            const expiry = dayjs(row.warrantyEndDate);
            const daysLeft = expiry.diff(dayjs(), 'day');
            
            return (
              <View style={styles.row} key={row.id || index} wrap={false}>
                {/* SL */}
                <View style={[styles.col, { flex: columnWidths[0] }]}>
                  <Text>{index + 1}</Text>
                </View>

                {/* Product Name */}
                <View style={[styles.col, { flex: columnWidths[1], paddingHorizontal: 4, textAlign: 'left' }]}>
                  <Text style={{ fontWeight: "bold" }}>{row.productName || "—"}</Text>
                  <Text style={{ fontSize: 7 }}>Model: {row.modelNo || "N/A"}</Text>
                </View>

                {/* Serial Number */}
                <View style={[styles.col, { flex: columnWidths[2] }]}>
                  <Text style={{ fontFamily: "Courier" }}>{row.serialNo || "N/A"}</Text>
                </View>

                {/* Vendor */}
                <View style={[styles.col, { flex: columnWidths[3] }]}>
                  <Text>{row.vendorName || "—"}</Text>
                </View>

                {/* Warranty Type */}
                <View style={[styles.col, { flex: columnWidths[4] }]}>
                  <Text>{row.warrantyType?.toUpperCase() || "—"}</Text>
                </View>

                {/* Start Date */}
                <View style={[styles.col, { flex: columnWidths[5] }]}>
                  <Text>{row.warrantyStartDate || "—"}</Text>
                </View>

                {/* Expiry Date */}
                <View style={[styles.col, { flex: columnWidths[6] }]}>
                  <Text>{row.warrantyEndDate || "—"}</Text>
                </View>

                {/* Total Claims */}
                <View style={[styles.col, { flex: columnWidths[7] }]}>
                  <Text>{row.totalClaims || 0}</Text>
                </View>

                {/* Remaining Days */}
                <View style={[styles.col, { flex: columnWidths[8] }]}>
                  <Text style={{ color: daysLeft < 30 ? "#b91c1c" : "#000" }}>
                    {daysLeft > 0 ? `${daysLeft}d` : "Expired"}
                  </Text>
                </View>

                {/* Liaison */}
                <View style={[styles.col, { flex: columnWidths[9] }]}>
                  <Text>{row.liaisonPerson || "Procurement"}</Text>
                </View>

                {/* Location */}
                <View style={[styles.col, { flex: columnWidths[10] }]}>
                  <Text>{row.location || "Hatchery"}</Text>
                </View>

                {/* Status */}
                <View style={[styles.col, { flex: columnWidths[11] }]}>
                  <Text style={{ 
                    fontWeight: "bold", 
                    color: row.status === 'active' ? "#065f46" : "#b91c1c" 
                  }}>
                    {row.status === 'active' ? "ACT" : "EXP"}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>

        {/* Signature Footer */}
        <View
          style={{
            marginTop: 40,
            flexDirection: "row",
            justifyContent: "space-between",
            paddingHorizontal: 20,
          }}
        >
          <View style={{ borderTopWidth: 1, width: 160, textAlign: "center", paddingTop: 5 }}>
            <Text>Maintenance Manager</Text>
            <Text style={{ fontSize: 6, color: "#666" }}>Verified By</Text>
          </View>
          <View style={{ borderTopWidth: 1, width: 160, textAlign: "center", paddingTop: 5 }}>
            <Text>Procurement Dept.</Text>
            <Text style={{ fontSize: 6, color: "#666" }}>Vendor Liaison</Text>
          </View>
        </View>

        {/* System Footer */}
        <View style={{ position: "absolute", bottom: 20, right: 10 }}>
            <Text style={{ fontSize: 6, color: "#666" }}>
                Printed: {dayjs().format("YYYY-MM-DD HH:mm")} | SCM Management System
            </Text>
        </View>
      </Page>
    </Document>
  );
};

export default WarrantyPrint;