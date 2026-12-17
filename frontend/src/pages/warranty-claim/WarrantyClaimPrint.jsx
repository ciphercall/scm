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

// Synced column widths for Warranty Claim Report
const columnWidths = [
  0.4, // 0  SL
  1.3, // 1  Claim No
  1.0, // 2  Incident Date
  2.2, // 3  Product Details
  1.5, // 4  Vendor Name
  2.0, // 5  Issue Summary
  1.0, // 6  Claim Value
  1.2, // 7  Warranty Type
  0.7, // 8  Status
];

const today = dayjs().format("DD-MM-YYYY");

const WarrantyClaimPrint = ({ data = [], printRecord = null }) => {
  const snapshot = printRecord?.snapshot || {};
  const rows = Array.isArray(snapshot?.rows) && snapshot.rows.length ? snapshot.rows : data;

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
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            paddingVertical: 5,
          }}
        >
          <Text style={{ fontSize: 14, fontWeight: "bold" }}>WARRANTY CLAIM SUBMISSION REPORT</Text>
          <Text style={{ fontSize: 10, fontWeight: "bold" }}>Date: {today}</Text>
        </View>

        <PdfVerificationSeal printRecord={printRecord} />

        {/* Table */}
        <View style={styles.table}>
          {/* Header Row */}
          <View style={[styles.row, styles.header]} wrap={false}>
            {[
              "SL",
              "Claim No",
              "Incident Date",
              "Product Details",
              "Vendor",
              "Issue Summary",
              "Claim Value",
              "Type",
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
          {rows.map((row, index) => (
            <View style={styles.row} key={row.id || index} wrap={false}>
              {/* SL */}
              <View style={[styles.col, { flex: columnWidths[0] }]}>
                <Text>{index + 1}</Text>
              </View>

              {/* Claim Code */}
              <View style={[styles.col, { flex: columnWidths[1] }]}>
                <Text style={{ fontWeight: "bold" }}>{row.code || "—"}</Text>
              </View>

              {/* Date */}
              <View style={[styles.col, { flex: columnWidths[2] }]}>
                <Text>{row.issueOccurredDate || "—"}</Text>
              </View>

              {/* Product Details */}
              <View style={[styles.col, { flex: columnWidths[3], paddingHorizontal: 4, textAlign: 'left' }]}>
                <Text style={{ fontWeight: "bold" }}>{row.productName || "—"}</Text>
                {row.serialNo && <Text style={{ fontSize: 7 }}>S/N: {row.serialNo}</Text>}
              </View>

              {/* Vendor */}
              <View style={[styles.col, { flex: columnWidths[4], paddingHorizontal: 4, textAlign: 'left' }]}>
                <Text>{row.vendorName || "—"}</Text>
              </View>

              {/* Issue Summary */}
              <View style={[styles.col, { flex: columnWidths[5], paddingHorizontal: 4, textAlign: 'left' }]}>
                <Text>{row.issueTitle || "—"}</Text>
              </View>

              {/* Claim Value */}
              <View style={[styles.col, { flex: columnWidths[6] }]}>
                <Text>{Number(row.claimAmount || 0).toLocaleString('en-BD')}</Text>
              </View>

              {/* Type */}
              <View style={[styles.col, { flex: columnWidths[7] }]}>
                <Text>{row.claimType || "Replacement"}</Text>
              </View>

              {/* Status */}
              <View style={[styles.col, { flex: columnWidths[8] }]}>
                <Text style={{ fontWeight: "bold" }}>
                  {row.status?.toUpperCase().substring(0, 3) || "—"}
                </Text>
              </View>
            </View>
          ))}
        </View>

        {/* Signature Footer */}
        <View
          style={{
            marginTop: 50,
            flexDirection: "row",
            justifyContent: "space-between",
            paddingHorizontal: 20,
          }}
        >
          <View style={{ borderTopWidth: 1, width: 140, textAlign: "center", paddingTop: 5 }}>
            <Text>Technical In-Charge</Text>
            <Text style={{ fontSize: 6, color: "#666" }}>Fault Verified By</Text>
          </View>
          <View style={{ borderTopWidth: 1, width: 140, textAlign: "center", paddingTop: 5 }}>
            <Text>SCM Manager</Text>
            <Text style={{ fontSize: 6, color: "#666" }}>Claim Authorized By</Text>
          </View>
          <View style={{ borderTopWidth: 1, width: 140, textAlign: "center", paddingTop: 5 }}>
            <Text>Vendor Agent</Text>
            <Text style={{ fontSize: 6, color: "#666" }}>Received For Inspection</Text>
          </View>
        </View>

        {/* Footer Tag */}
        <View style={{ position: "absolute", bottom: 20, left: 10 }}>
            <Text style={{ fontSize: 6, color: "#666" }}>
                SCM - Warranty Management | Ref: SCM-WC-{dayjs().year()} | Generated: {dayjs().format("YYYY-MM-DD HH:mm")}
            </Text>
        </View>
      </Page>
    </Document>
  );
};

export default WarrantyClaimPrint;