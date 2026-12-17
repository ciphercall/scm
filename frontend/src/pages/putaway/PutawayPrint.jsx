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

// Adjusted column widths for Putaway specific data
const columnWidths = [0.4, 1.3, 1.5, 1.2, 1.0, 1.2, 1.5, 1.0, 1.3];

const PutawaySummaryPrint = ({ data = [], printRecord = null }) => {
  const snapshot = printRecord?.snapshot || {};
  const rows = Array.isArray(snapshot?.rows) && snapshot.rows.length ? snapshot.rows : data;
  
  const grandTotalQty = rows.reduce(
    (sum, row) => sum + Number(row.totalQty || 0),
    0
  );

  return (
    <Document>
      <Page size="A4" orientation="landscape" style={styles.page}>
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

        <PdfVerificationSeal printRecord={printRecord} />

        <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 5 }}>
          <Text style={{ fontSize: 14, fontWeight: "bold" }}>PUTAWAY OPERATIONS SUMMARY</Text>
          <Text style={{ fontSize: 10, fontWeight: "bold" }}>Date: {dayjs().format("DD-MM-YYYY")}</Text>
        </View>

        <View style={styles.table}>
          <View style={[styles.row, styles.header]}>
            {["SL", "Putaway No", "Sector", "Date", "SKUs", "Total Qty", "Assigned To", "Status", "Remarks"].map((col, i) => (
              <View key={i} style={[styles.col, { flex: columnWidths[i] }]}>
                <Text>{col}</Text>
              </View>
            ))}
          </View>

          {rows.map((putaway, i) => (
            <View style={styles.row} key={putaway.id || i} wrap={false}>
              <View style={[styles.col, { flex: columnWidths[0] }]}>
                <Text>{i + 1}</Text>
              </View>
              <View style={[styles.col, { flex: columnWidths[1] }]}>
                <Text style={{ fontWeight: "bold" }}>{putaway.code || "—"}</Text>
              </View>
              <View style={[styles.col, { flex: columnWidths[2] }]}>
                <Text>{putaway.sectorName || putaway.sector || "—"}</Text>
              </View>
              <View style={[styles.col, { flex: columnWidths[3] }]}>
                <Text>{putaway.putawayDate || putaway.date || "—"}</Text>
              </View>
              <View style={[styles.col, { flex: columnWidths[4] }]}>
                <Text>{putaway.totalItems || putaway.items?.length || 0}</Text>
              </View>
              <View style={[styles.col, { flex: columnWidths[5], textAlign: "right", paddingRight: 4 }]}>
                <Text>{Number(putaway.totalQty || 0).toFixed(2)}</Text>
              </View>
              <View style={[styles.col, { flex: columnWidths[6] }]}>
                <Text>{putaway.assignedToName || putaway.assignedTo || "—"}</Text>
              </View>
              <View style={[styles.col, { flex: columnWidths[7] }]}>
                <Text style={{ fontWeight: "bold" }}>
                  {putaway.status?.toUpperCase() || "—"}
                </Text>
              </View>
              <View style={[styles.col, { flex: columnWidths[8], textAlign: "left", paddingLeft: 4 }]}>
                <Text style={{ fontSize: 7 }}>{putaway.remarks || "—"}</Text>
              </View>
            </View>
          ))}

          <View style={[styles.row, { backgroundColor: "#eee" }]}>
            <View style={[styles.col, { flex: columnWidths[0] + columnWidths[1] + columnWidths[2] + columnWidths[3] + columnWidths[4], alignItems: "flex-end", paddingRight: 10 }]}>
              <Text style={{ fontWeight: "bold" }}>TOTAL QUANTITY TO PUTAWAY:</Text>
            </View>
            <View style={[styles.col, { flex: columnWidths[5], textAlign: "right", paddingRight: 4 }]}>
              <Text style={{ fontWeight: "bold" }}>{grandTotalQty.toFixed(2)}</Text>
            </View>
            <View style={[styles.col, { flex: columnWidths[6] + columnWidths[7] + columnWidths[8] }]}>
              <Text>—</Text>
            </View>
          </View>
        </View>

        <View style={{ marginTop: 50, flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 20 }}>
          <View style={{ borderTopWidth: 1, width: 160, textAlign: "center", paddingTop: 5 }}>
            <Text>Warehouse Officer</Text>
            <Text style={{ fontSize: 6, color: "#666" }}>Prepared By</Text>
          </View>
          <View style={{ borderTopWidth: 1, width: 160, textAlign: "center", paddingTop: 5 }}>
            <Text>Operations Manager</Text>
            <Text style={{ fontSize: 6, color: "#666" }}>Verified By</Text>
          </View>
          <View style={{ borderTopWidth: 1, width: 160, textAlign: "center", paddingTop: 5 }}>
            <Text>Store In-Charge</Text>
            <Text style={{ fontSize: 6, color: "#666" }}>Approved By</Text>
          </View>
        </View>

        <View style={styles.footer}>
          <Text>SCM - Putaway Management System | Generated: {dayjs().format("YYYY-MM-DD HH:mm")}</Text>
        </View>
      </Page>
    </Document>
  );
};

export default PutawaySummaryPrint;