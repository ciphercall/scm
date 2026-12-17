import React from "react";
import { StyleSheet, View } from "@react-pdf/renderer";
import FakeBarcode from "@/components/printing/FakeBarcode";

const styles = StyleSheet.create({
  sealWrap: {
    position: "absolute",
    top: 18,
    right: 22,
    alignItems: "flex-end",
    width: 180,
  },
});

export default function PdfVerificationSeal({ printRecord = null }) {
  if (!printRecord?.verificationCode) {
    return null;
  }

  return (
    <View style={styles.sealWrap} fixed>
      <FakeBarcode value={printRecord?.barcodeValue || printRecord?.verificationCode || "—"} w={150} h={16} />
    </View>
  );
}