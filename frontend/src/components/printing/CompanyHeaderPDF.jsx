import React from "react";
import { Text, View } from "@react-pdf/renderer";
import { styles } from "./pdfStyles.jsx";
import FakeBarcode from "./FakeBarcode.jsx";
import dayjs from "dayjs";

const CompanyHeaderPDF = ({
  date,
  challanNo,
  invoiceNo,
  copyLabel = "Office Copy",
  badge = "CHALLAN",
  poweredBy = "challan", // default
  sector,
  companyLabel = "CHICKS HATCHERY DISTRIBUTION", //add
}) => {
  const d = date
    ? dayjs(date).format("DD-MM-YYYY")
    : dayjs().format("DD-MM-YYYY");

  // Determine the number and label dynamically
  const number = poweredBy === "invoice" ? invoiceNo : challanNo;

  return (
    <View>
      {/* Header row */}
      <View
        style={{
          flexDirection: poweredBy === "company" ? "column" : "row",
          justifyContent: poweredBy === "company" ? "center" : "space-between",
          alignItems: "center",
          marginBottom: 10,
        }}
      >
        {/* Copy label */}
        {(poweredBy === "challan" || poweredBy === "invoice") && (
          <Text
            style={{
              fontSize: 10,
              fontWeight: "bold",
              backgroundColor: "#000",
              padding: "2px 5px",
              color: "#fff",
              borderRadius: "2px",
              height: "15px",
            }}
          >
            {copyLabel}
          </Text>
        )}

        {/* Company info */}
        <View style={{ alignItems: "center", textAlign: "center" }}>
          <Text style={styles.companyName}>
            Supply Chain
          </Text>
          <Text style={{ textAlign: "center", fontSize: 9 }}>
            OFFICE: 3 Business Avenue, 3rd Floor, Demo City,
            Demo City.
          </Text>
          <Text style={{ textAlign: "center", fontSize: 9 }}>
            Mobile: +1 555 0100 (Office) +1 555 0101
          </Text>
          <Text style={{ textAlign: "center", fontSize: 9 }}>
            FARM: Demo Farm, Demo City, Mobile: +1 555 0100
          </Text>
        </View>

        {/* Barcode */}
        <FakeBarcode value={number || "—"} />
      </View>

      {/* Info section */}
      <View style={styles.challanInfo}>
        <Text>
          <Text style={{ fontWeight: "bold" }}>
            {poweredBy === "challan" && "Challan No :"}
            {poweredBy === "invoice" && "Invoice No :"}
            {sector ? "Sector :" : "ALL SECTOR"}
          </Text>{" "}
          {sector && sector.label}
        </Text>

        {poweredBy === "challan" && (
          <View style={styles.badge}>
            <Text>{badge === "SUB" ? "SUB-Dealer" : "Main-Dealer"}</Text>
          </View>
        )}

        {/* {poweredBy === "company" && (
          <MaintenanceView style={styles.badge}>
            <Text>Chicks Hatchery Distribution</Text>
          </MaintenanceView>
        )} */}

        {poweredBy === "company" && (
          <View style={styles.badge}>
            <Text style={{ textTransform: "uppercase" }}>{companyLabel}</Text>
          </View>
        )}

        <View>
          <Text>
            <Text style={{ fontWeight: "bold" }}>Invoice Date :</Text> {d}
          </Text>

          {poweredBy === "company" && (
            <View
              style={{
                paddingTop: 5,
              }}
            >
              <Text style={{ fontWeight: "bold" }}>D : —</Text>
              <Text style={{ fontWeight: "bold" }}>H : —</Text>
              <Text style={{ fontWeight: "bold" }}>V : —</Text>
            </View>
          )}
        </View>
      </View>
    </View>
  );
};

export default CompanyHeaderPDF;
