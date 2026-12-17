import React from "react";
import { Text, View } from "@react-pdf/renderer";

const ALIGN_MAP = {
  left: "flex-start",
  center: "center",
  right: "flex-end",
};

function resolveCodeFontSize(value, maxWidth, preferred = 6) {
  const len = String(value || "").length;
  if (len <= 24) return preferred;
  return Math.max(4, Math.min(preferred, Math.floor((maxWidth / len) * 1.6)));
}

const FakeBarcode = ({
  value,
  w = 110,
  h = 20,
  align = "center",
  codeFontSize,
  codeLetterSpacing = 1.5,
  codeMaxWidth,
  wrap = true,
}) => {
  const barWidth = 1.5;
  const gapWidth = 1.5;

  // Guard against invalid dimensions that would make Array.from throw
  // "Invalid array length" (NaN / negative / huge values).
  const safeW = Number.isFinite(w) && w > 0 ? Math.min(w, 10000) : 0;
  const safeH = Number.isFinite(h) && h > 0 ? Math.min(h, 10000) : 0;
  const totalBars = safeW > 0
    ? Math.max(0, Math.min(500, Math.floor(safeW / (barWidth + gapWidth))))
    : 0;

  const alignItems = ALIGN_MAP[align] || ALIGN_MAP.center;
  const textAlign = align === "left" ? "left" : align === "right" ? "right" : "center";
  const labelWidth = codeMaxWidth ?? (safeW > 0 ? safeW : 110);
  const resolvedFontSize =
    codeFontSize ?? (wrap === false ? resolveCodeFontSize(value, labelWidth, 6) : 8);

  return (
    <View style={{ alignItems }}>
      {safeW > 0 && safeH > 0 ? (
        <View
          style={{
            flexDirection: "row",
            width: safeW,
            height: safeH,
            overflow: "hidden",
          }}
        >
          {Array.from({ length: totalBars }).map((_, i) => (
            <View
              key={i}
              style={{
                width: barWidth,
                height: safeH,
                backgroundColor: "black",
                marginRight: gapWidth,
              }}
            />
          ))}
        </View>
      ) : null}

      <View style={{ width: labelWidth, alignItems, marginTop: 2 }}>
        <Text
          wrap={wrap}
          style={{
            fontSize: resolvedFontSize,
            letterSpacing: codeLetterSpacing,
            textAlign,
            width: labelWidth,
          }}
        >
          {value}
        </Text>
      </View>
    </View>
  );
};

export default FakeBarcode;
