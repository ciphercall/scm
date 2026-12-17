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

// Synced column widths for RFQ Report
const columnWidths = [
  0.4, // 0 SL
  1.3, // 1 RFQ Code
  2.5, // 2 RFQ Title
  1.0, // 3 Date
  1.0, // 4 Deadline
  1.1, // 5 Source PR
  1.0, // 6 Responses
  1.0, // 7 Status
];

const today = dayjs().format("DD-MM-YYYY");

const RfqPrint = ({ data = [], printRecord = null }) => {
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
        <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 5 }}>
          <Text style={{ fontSize: 14, fontWeight: "bold" }}>REQUEST FOR QUOTATION (RFQ) SUMMARY</Text>
          <Text style={{ fontSize: 10, fontWeight: "bold" }}>Date: {today}</Text>
        </View>

        <PdfVerificationSeal printRecord={printRecord} />

        {/* Table Section */}
        <View style={styles.table}>
          {/* Table Header */}
          <View style={[styles.row, styles.header]}>
            {["SL", "RFQ Code", "RFQ Title / Description", "Date", "Deadline", "Source PR", "Response", "Status"].map((col, i) => (
              <View key={i} style={[styles.col, { flex: columnWidths[i] }]}>
                <Text>{col}</Text>
              </View>
            ))}
          </View>

          {/* Data Rows */}
          {rows?.map((row, index) => (
            <View style={styles.row} key={row.id || index} wrap={false}>
              <View style={[styles.col, { flex: columnWidths[0] }]}>
                <Text>{index + 1}</Text>
              </View>

              <View style={[styles.col, { flex: columnWidths[1] }]}>
                <Text style={{ fontWeight: "bold" }}>{row.code || "—"}</Text>
              </View>

              <View style={[styles.col, { flex: columnWidths[2], textAlign: "left", paddingLeft: 4 }]}>
                <Text style={{ fontWeight: "bold" }}>{row.title || "—"}</Text>
              </View>

              <View style={[styles.col, { flex: columnWidths[3] }]}>
                <Text>{row.date ? dayjs(row.date).format("DD-MM-YY") : "—"}</Text>
              </View>

              <View style={[styles.col, { flex: columnWidths[4] }]}>
                <Text style={{ color: dayjs().isAfter(dayjs(row.deadline)) ? "red" : "black" }}>
                  {row.deadline ? dayjs(row.deadline).format("DD-MM-YY") : "—"}
                </Text>
              </View>

              <View style={[styles.col, { flex: columnWidths[5] }]}>
                <Text>{row.sourcePR || "Direct"}</Text>
              </View>

              <View style={[styles.col, { flex: columnWidths[6] }]}>
                <Text>{row.responsesReceived || 0} / {row.vendorsInvited || 0}</Text>
              </View>

              <View style={[styles.col, { flex: columnWidths[7] }]}>
                <Text style={{ fontSize: 7, fontWeight: "bold", textTransform: "uppercase" }}>
                  {row.status?.replace(/_/g, " ") || "—"}
                </Text>
              </View>
            </View>
          ))}
        </View>

        {/* Signature Footer */}
        <View style={{ marginTop: 50, flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 20 }}>
          <View style={{ borderTopWidth: 1, width: 160, textAlign: "center", paddingTop: 5 }}>
            <Text>Procurement Officer</Text>
            <Text style={{ fontSize: 6, color: "#666" }}>Prepared By</Text>
          </View>
          <View style={{ borderTopWidth: 1, width: 160, textAlign: "center", paddingTop: 5 }}>
            <Text>Purchase Manager</Text>
            <Text style={{ fontSize: 6, color: "#666" }}>Verified By</Text>
          </View>
          <View style={{ borderTopWidth: 1, width: 160, textAlign: "center", paddingTop: 5 }}>
            <Text>SCM Head / CFO</Text>
            <Text style={{ fontSize: 6, color: "#666" }}>Authorized By</Text>
          </View>
        </View>

        {/* System Footer */}
        <View style={styles.footer}>
          <Text>SCM - Procurement Management | System Generated: {dayjs().format("YYYY-MM-DD HH:mm")}</Text>
        </View>
      </Page>
    </Document>
  );
};

export default RfqPrint;