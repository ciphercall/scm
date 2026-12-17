import React from "react";
import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import dayjs from "dayjs";
import PdfVerificationSeal from "@/components/printing/PdfVerificationSeal";

const styles = StyleSheet.create({
  page: { padding: 30, fontSize: 9, fontFamily: "NotoSansBengali" },
  headerContainer: { marginBottom: 10, textAlign: "center", borderBottom: 1, paddingBottom: 8 },
  reportTitle: { fontSize: 12, fontWeight: "bold", marginVertical: 10, textAlign: 'center', textDecoration: 'underline' },
  infoGrid: { flexDirection: "row", flexWrap: "wrap", marginBottom: 15, border: 1, padding: 8 },
  infoItem: { width: "33.33%", marginBottom: 5 },
  label: { fontWeight: "bold" },
  table: { display: "table", width: "100%", borderStyle: "solid", borderWidth: 1, borderColor: "#000" },
  tableRow: { flexDirection: "row", minHeight: 22, alignItems: "center" },
  tableHeader: { backgroundColor: "#f2f2f2", fontWeight: "bold" },
  tableCol: { borderRightWidth: 1, borderBottomWidth: 1, borderColor: "#000", padding: 4 },
  summaryContainer: { marginTop: 10, flexDirection: "row", justifyContent: "flex-end" },
  summaryBox: { width: 180, border: 1 },
  summaryRow: { flexDirection: "row", justifyContent: "space-between", padding: 4, borderBottom: 1 },
  grandTotal: { backgroundColor: "#eee", fontWeight: "bold" }
});

const DynamicSinglePrint = ({ data = [], config, printRecord }) => {
  // Extract data correctly
  const rawData = data?.data ? data.data[0] : (Array.isArray(data) ? data[0] : data);
  const layout = config?.layout || [];

  if (!rawData) {
    return (
      <Document>
        <Page size="A4" style={styles.page}>
          <Text>Loading data or no record found...</Text>
        </Page>
      </Document>
    );
  }

  const renderBlock = (block) => {
    switch (block.type) {
      case "info-grid":
        return (
          <View style={styles.infoGrid}>
            {block.fields.map((field, i) => (
              <View key={i} style={styles.infoItem}>
                <Text>
                  <Text style={styles.label}>{field.label}: </Text>
                  {field.render ? field.render(rawData) : (rawData[field.key] || "—")}
                </Text>
              </View>
            ))}
          </View>
        );

      case "table":
        
const items = rawData[block.key] || rawData.items || [];

        return (
          <View style={styles.table}>
            <View style={[styles.tableRow, styles.tableHeader]}>
              {block.columns.map((col, i) => (
                <View key={i} style={[styles.tableCol, { flex: col.width || 1 }]}>
                  <Text>{col.header}</Text>
                </View>
              ))}
            </View>
            {items.map((item, idx) => (
              <View key={idx} style={styles.tableRow} wrap={false}>
                {block.columns.map((col, ci) => (
                  <View key={ci} style={[styles.tableCol, { flex: col.width || 1 }]}>
                    <Text>{col.render ? col.render(item, idx) : (item[col.key] || "—")}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        );

      case "summary":
        const total = rawData.totalAmount || 0;
        return (
          <View style={styles.summaryContainer}>
            <View style={styles.summaryBox}>
              <View style={styles.summaryRow}><Text>Sub Total:</Text><Text>৳{total.toLocaleString()}</Text></View>
              <View style={styles.summaryRow}><Text>Tax/Vat:</Text><Text>0.00</Text></View>
              <View style={[styles.summaryRow, styles.grandTotal, { borderBottom: 0 }]}><Text>Grand Total:</Text><Text>৳{total.toLocaleString()}</Text></View>
            </View>
          </View>
        );
      default: return null;
    }
  };

return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.headerContainer}>
          <Text style={{ fontSize: 16, fontWeight: "bold" }}>
            Supply Chain
          </Text>
        </View>
        
        <Text style={styles.reportTitle}>{config?.documentLabel || "Report"}</Text>
        
        <PdfVerificationSeal printRecord={printRecord} />

        {/* Dynamic Blocks */}
        {layout.map((block, index) => (
          <View key={index}>{renderBlock(block)}</View>
        ))}
      </Page>
    </Document>
  );
};

export default DynamicSinglePrint;