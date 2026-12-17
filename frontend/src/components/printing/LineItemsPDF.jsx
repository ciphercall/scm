import React, { useMemo } from "react";
import { Text, View } from "@react-pdf/renderer";
import { styles } from "./pdfStyles.jsx";
import { toNum, fmtDec, safe } from "./pdfHelpers.jsx";

const LineItemsPDF = ({ details, mode = "main", poweredBy, saleDetails }) => {
  const rows = Array.isArray(details) ? details : [];
  const saleRows = Array.isArray(saleDetails) ? saleDetails : [];

  // Helper: pick dQty if available, otherwise sQty
  const getQty = (it) => {
    const d = toNum(it?.dQty);
    const s = toNum(it?.sQty);
    return d != null && !isNaN(d) ? d : s != null && !isNaN(s) ? s : 0;
  };

  // Calculate totals
  const totals = useMemo(() => {
    let q = 0,
      b = 0,
      s = 0;

    rows.forEach((it) => {
      const qtyValue = getQty(it);
      const w = toNum(it?.product?.sizeOrWeight ?? it?.sizeOrWeight) || 0;

      const saleItem = saleRows.find(
        (sr) => sr?.pId === it?.product?.id && sr?.batchNo === it?.batchNo,
      );
      const effectivePrice = toNum(saleItem?.salePrice) || 0;

      q += qtyValue;
      s += qtyValue * effectivePrice;
      if (w > 0) b += qtyValue / w;
    });

    return { q, b, s };
  }, [rows, saleRows]);

  return (
    <View style={styles.lineItemTable}>
      {/* Header — `fixed` so it repeats on every continuation page; without
          this, a long item list that spills onto page 2+ left those pages
          with no column labels at all. Border now lives on the row itself
          (left/right/top/bottom) rather than the removed container border,
          so it can't leak past the last row when the table splits pages. */}
      <View
        fixed
        style={{
          flexDirection: "row",
          borderWidth: 1,
          padding: 5,
          fontWeight: "bold",
        }}
      >
        <Text style={{ flex: 1 }}>SL</Text>
        <Text style={{ flex: 5 }}>Product</Text>
        <Text style={{ flex: 2 }}>D Qty (Pcs)</Text>
        {poweredBy === "challan" && <Text style={{ flex: 2 }}>Box</Text>}
        {poweredBy === "invoice" && <Text style={{ flex: 2 }}>S Price</Text>}
        {poweredBy === "invoice" && <Text style={{ flex: 2 }}>Sub Total</Text>}
      </View>

      {/* Rows */}
      {rows.length === 0 ? (
        <View
          style={{
            padding: 10,
            alignItems: "center",
            borderLeftWidth: 1,
            borderRightWidth: 1,
            borderBottomWidth: 1,
          }}
        >
          <Text>No items</Text>
        </View>
      ) : (
        rows.map((it, idx) => {
          const qtyValue = getQty(it);
          const w = toNum(it?.product?.sizeOrWeight ?? it?.sizeOrWeight) || 0;
          const boxCount = w > 0 ? qtyValue / w : 0;

          const batchNo = safe(it?.batchNo ?? it?.product?.batchNo);
          const productName = safe(
            it?.product?.productName ?? it?.invoiceName ?? it?.product?.name,
          );
          const productDisplay =
            batchNo !== "—" ? `${productName} - ${batchNo}` : productName;

          const saleItem = saleRows.find(
            (sr) => sr?.pId === it?.product?.id && sr?.batchNo === it?.batchNo,
          );
          const salesPrice = toNum(saleItem?.salePrice) || 0;
          const salesTotal = qtyValue * salesPrice;

          return (
            <View
              key={`line-${mode}-${it?.id ?? idx}`}
              wrap={false}
              style={{
                flexDirection: "row",
                borderLeftWidth: 1,
                borderRightWidth: 1,
                borderBottomWidth: 1,
                padding: 5,
              }}
            >
              <Text style={{ flex: 1 }}>{idx + 1}</Text>
              <Text style={{ flex: 5 }}>{productDisplay}</Text>
              <Text style={{ flex: 2 }}>{fmtDec(qtyValue)} Pcs</Text>
              {poweredBy === "challan" && (
                <Text style={{ flex: 2 }}>
                  {w > 0 ? `${fmtDec(boxCount)} Box` : "—"}
                </Text>
              )}
              {poweredBy === "invoice" && (
                <Text style={{ flex: 2 }}>{fmtDec(salesPrice)}</Text>
              )}
              {poweredBy === "invoice" && (
                <Text style={{ flex: 2 }}>{fmtDec(salesTotal)}</Text>
              )}
            </View>
          );
        })
      )}

      {/* Totals — closes the table's bottom edge; the item row above it
          already supplies the border line separating it from the last row. */}
      <View
        wrap={false}
        style={{
          flexDirection: "row",
          borderLeftWidth: 1,
          borderRightWidth: 1,
          borderBottomWidth: 1,
          padding: 5,
          fontWeight: "bold",
        }}
      >
        <Text style={{ flex: 6 }}>Total</Text>
        <Text style={{ flex: 2 }}>{fmtDec(totals.q)} Pcs</Text>
        {poweredBy === "challan" && (
          <Text style={{ flex: 2 }}>
            {totals.b > 0 ? `${fmtDec(totals.b)} Box` : "—"}
          </Text>
        )}
        {poweredBy === "invoice" && <Text style={{ flex: 2 }}></Text>}
        {poweredBy === "invoice" && (
          <Text style={{ flex: 2 }}>{fmtDec(totals.s)} /=</Text>
        )}
      </View>
    </View>
  );
};

export default LineItemsPDF;
