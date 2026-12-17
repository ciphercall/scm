import React from "react";
import { StyleSheet, Text, View } from "@react-pdf/renderer";
import dayjs from "dayjs";

const styles = StyleSheet.create({
  footer: {
    position: "absolute",
    left: 22,
    right: 22,
    bottom: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    gap: 12,
    fontSize: 7,
    color: "#475569",
  },
  footerLeft: {
    flex: 1,
    paddingRight: 12,
  },
  footerRight: {
    maxWidth: 220,
    textAlign: "right",
  },
  footerAudit: {
    fontSize: 7,
    color: "#334155",
  },
});

export default function PdfPrintAuditFooter({
  printRecord = null,
  leftText = "SCM integrated document print verification",
}) {
  const printedByName = printRecord?.printedByName || "System";
  const printedAt = printRecord?.printedAt
    ? dayjs(printRecord.printedAt).format("DD-MM-YYYY HH:mm")
    : dayjs().format("DD-MM-YYYY HH:mm");

  return (
    <View style={styles.footer} fixed>
      <Text style={styles.footerLeft}>{leftText}</Text>
      <View style={styles.footerRight}>
        <Text style={styles.footerAudit}>Printed by {printedByName} on {printedAt}</Text>
      </View>
    </View>
  );
}