import {
  PRINT_CREATED_LABEL,
  PRINT_UPDATED_LABEL,
  formatPrintTimestamp,
  resolvePrintTimestamps,
} from "./printTimestamps";

const stripStyle = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  columnGap: "24px",
  rowGap: "4px",
  fontSize: "12px",
  lineHeight: 1.4,
  color: "#374151",
};

const labelStyle = {
  fontWeight: 600,
  marginRight: "4px",
  color: "#111827",
};

export default function PrintTimestampsInline({ record, style }) {
  const { createdAt, updatedAt } = resolvePrintTimestamps(record);

  return (
    <div style={{ ...stripStyle, ...style }}>
      <span>
        <span style={labelStyle}>{PRINT_CREATED_LABEL}:</span>
        {formatPrintTimestamp(createdAt)}
      </span>
      <span>
        <span style={labelStyle}>{PRINT_UPDATED_LABEL}:</span>
        {formatPrintTimestamp(updatedAt)}
      </span>
    </div>
  );
}
