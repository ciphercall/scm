import { StyleSheet } from "@react-pdf/renderer";

export const styles = StyleSheet.create({
  page: {
    flexDirection: "column",
    backgroundColor: "#FFFFFF",
    paddingTop: 30,
    paddingLeft: 20,
    paddingRight: 20,
    paddingBottom: 20,
    fontSize: 8,
  },
  section: {
    margin: 10,
    padding: 10,
  },
  table: {
    display: "table",
    width: "auto",
    borderStyle: "solid",
    borderWidth: 1,
    borderRightWidth: 0,
    borderBottomWidth: 0,
  },
  tableRow: {
    margin: "auto",
    flexDirection: "row",
  },
  tableCol: {
    width: "100%",
    borderStyle: "solid",
    borderWidth: 1,
    borderLeftWidth: 0,
    borderTopWidth: 0,
  },
  tableCell: {
    margin: "auto",
    marginTop: 5,
    fontSize: 10,
  },
  header: {
    fontSize: 12,
    marginBottom: 5,
    textAlign: "center",
    fontWeight: "bold",
  },
  barcode: {
    width: 140,
    height: 38,
    backgroundColor: "#000000",
    marginBottom: 5,
  },
  barcodeText: {
    fontSize: 8,
    textAlign: "right",
    fontFamily: "Courier",
  },
  companyName: {
    fontSize: 16,
    fontWeight: "extrabold",
    textAlign: "center",
    marginBottom: 5,
  },
  companyInfo: {
    fontSize: 9,
    textAlign: "center",
    marginBottom: 5,
  },
  challanInfo: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  badge: {
    textAlign: "center",
    fontWeight: "bold",
    textTransform: "uppercase",
  },
  metaContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 5,
  },
  metaLeft: {
    width: "66%",
  },
  metaRight: {
    width: "33%",
  },
  lineItemTable: {
    width: "100%",
  },
  signatureRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 20,
  },
  signatureBox: {
    width: "23%",
    alignItems: "center",
  },
  signatureLine: {
    width: "100%",
    height: 20,
    borderBottomWidth: 1,
    borderStyle: "solid",
    marginBottom: 5,
  },
  cutLine: {
    borderTopWidth: 1,
    borderStyle: "dashed",
    marginVertical: 30,
    textAlign: "center",
  },
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 9,
    marginTop: 10,
  },
  halfPage: {
    height: "48%", // half page
    borderBottomWidth: 1,
    borderStyle: "dashed",
    paddingBottom: 10,
  },
  topHalf: {
    marginBottom: 10,
  },
  bottomHalf: {
    marginTop: 10,
  },
});
