// Demo data for select fields
export const loadTypes = [
  { value: "full_load", label: "Full Load" },
  { value: "part_load", label: "Part Load" },
  { value: "ltl", label: "Less Than Truckload (LTL)" },
];

export const unloadTypes = [
  { value: "direct", label: "Direct" },
  { value: "multi_drop", label: "Multi-Drop" },
  { value: "cross_dock", label: "Cross Dock" },
];

export const clients = [
  { value: "client_1", label: "ABC Corporation" },
  { value: "client_2", label: "XYZ Industries" },
  { value: "client_3", label: "Acme Ltd" },
  { value: "client_4", label: "Globex Corporation" },
];

export const departments = [
  { value: "dept_1", label: "Logistics" },
  { value: "dept_2", label: "Procurement" },
  { value: "dept_3", label: "Sales" },
  { value: "dept_4", label: "Operations" },
];

export const vehicleSources = [
  { value: "ownVehicle", label: "Own Vehicle" },
  { value: "fromMarket", label: "From Market Vehicle" },
];

export const vehicles = [
  { value: 1, label: "Truck #1234 (12 Ton)" },
  { value: 2, label: "Trailer #5678 (20 Ton)" },
  { value: 3, label: "Pickup #9012 (1 Ton)" },
];

export const drivers = [
  { value: 1, label: "John Doe (DL: 12345678)" },
  { value: 2, label: "Jane Smith (DL: 87654321)" },
  { value: 3, label: "Robert Johnson (DL: 56781234)" },
];

export const helpers = [
  { value: 1, label: "Mike Brown" },
  { value: 2, label: "Sarah Wilson" },
  { value: 3, label: "David Miller" },
];

export const fuelTypes = [
  { value: "diesel", label: "Diesel" },
  { value: "petrol", label: "Petrol" },
  { value: "cng", label: "CNG" },
  { value: "electric", label: "Electric" },
  { value: "lpg", label: "LPG" },
  { value: "bioDiesel", label: "BioDiesel" },
  { value: "hybrid", label: "Hybrid" },
  { value: "other", label: "Other" },
];

export const aboutGoods = [
  { value: "general", label: "General Goods" },
  { value: "perishable", label: "Perishable Goods" },
  { value: "hazardous", label: "Hazardous Materials" },
  { value: "fragile", label: "Fragile Items" },
];

export const vehicleTypes = [
  { value: 1, label: "Truck" },
  { value: 2, label: "Trailer" },
  { value: 3, label: "Pickup" },
  { value: 4, label: "Van" },
  { value: 5, label: "Cargo Van" },
  { value: 6, label: "Box Truck" },
  { value: 7, label: "Flatbed" },
  { value: 8, label: "Reefer" },
  { value: 8, label: "Covered Van" },

];

export const vehicleSizes = [
  { value: "small", label: "Small" },
  { value: "medium", label: "Medium" },
  { value: "large", label: "Large" },
  { value: "extraLarge", label: "Extra Large" },
  { value: "light", label: "Light" },
  { value: "heavy", label: "Heavy" },
  { value: "mini", label: "Mini" },
  { value: "standard", label: "Standard" },
  { value: "jumbo", label: "Jumbo" },
  { value: "custom", label: "Custom" },
];

export const duties = [
  { value: "loading", label: "Loading" },
  { value: "unloading", label: "Unloading" },
  { value: "loading_and_unloading", label: "Loading and Unloading" },
];

export const BillTypes = [
  { value: "rent", label: "Rent" },
  { value: "demurrage", label: "Demurrage" },
  { value: "full_cost", label: "Full cost" },
  { value: "extra_kilometer", label: "Extra kilometer" },
  { value: "other", label: "Other" },
];

export const paymentTypes = [
  { value: "cash", label: "Cash" },
  { value: "credit", label: "Credit" },
  { value: "bank transfer", label: "Bank Transfer" },
  { value: "mobile payment", label: "Mobile Payment" },
];

export const tripExpenseTypes = [
  { value: "police", label: "Police" },
  { value: "labour", label: "Labour" },
  { value: "fuel", label: "Fuel" },
  { value: "servicing", label: "Servicing" },
  { value: "route cost", label: "Route cost" },
  { value: "toll", label: "Toll" },
  { value: "other", label: "Other" },
];

export const pumpTypes = [
  { value: "pump_1", label: "Pump 1" },
  { value: "pump_2", label: "Pump 2" },
  { value: "pump_3", label: "Pump 3" },
  { value: "pump_3", label: "Pump 3" },
];

export const subExpenseTypes = [
  { value: "tyre repair", label: "Tyre repair" },
  { value: "looking glass", label: "Looking glass" },
  { value: "other", label: "Other" },
];

export const vehicleArrangements = [
  { value: "own vehicle", label: "Own Vehicle" },
  { value: "out vehicle", label: "Out Vehicle" },
];

export const loadPoints = [
  { value: 1, label: "Load Point 1" },
  { value: 2, label: "Load Point 2" },
  { value: 3, label: "Load Point 3" },
];

export const unloadPoints = [
  { value: 1, label: "Unload Point 1" },
  { value: 2, label: "Unload Point 2" },
  { value: 3, label: "Unload Point 3" },
];

export const vehicleCC = [
  { value: "1200", label: "1200" },

  { value: "1500", label: "1500" },
  { value: "1800", label: "1800" },
  { value: "2000", label: "2000" },
  { value: "2500", label: "2500" },
  { value: "3000", label: "3000" },
  { value: "3500", label: "3500" },
  { value: "4000", label: "4000" },
  { value: "other", label: "Other" },

];

export const bodyTypes = [
  { value: "box", label: "Box" },
  { value: "flat", label: "Flat" },
  { value: "reefer", label: "Reefer" },
  { value: "tanker", label: "Tanker" },
  { value: "other", label: "Other" },

];

export const engineDowns = [
  { value: "half", label: "Half" },
  { value: "full", label: "Full" },
];

export const paperType = [
  { value: "registration", label: "Registration" },
  { value: "fitness", label: "Fitness" },
  { value: "route_permit", label: "Road permit" },
  { value: "tax_token", label: "Tax token" },
  { value: "import_documents", label: "Import documents" },
  { value: "pollution", label: "Pollution" },
  { value: "lease_agreement", label: "Lease agreement" },
  { value: "other", label: "Other" },
];

export const maintenanceType = [
  { value: "tire", label: "Tire" },
  { value: "mobil", label: "Mobil" },
  { value: "gear oil", label: "Gear oil" },
  { value: "battery", label: "Battery" },
  { value: "servicing", label: "Servicing" },
  { value: "grease", label: "Grease" },
  { value: "pump servicing", label: "Pump servicing" },
  { value: "air filter", label: "Air filter" },
  { value: "engined down", label: "Engined down" },
  { value: "gear box down", label: "Gear box down" },
  { value: "clutch plate", label: "Clutch plate" },
  { value: "nozzle servicing", label: "Nozzle servicing" },
];

export const partsPositions = [
  { value: "front_left", label: "Front Left" },
  { value: "front_right", label: "Front Right" },
  { value: "rear_left", label: "Rear Left" },
  { value: "rear_right", label: "Rear Right" },
];

export const vehicleModels = [
  // Tata
  { value: 1, label: "Tata Ace EX2" },
  { value: 2, label: "Tata Ace Gold" },
  { value: 3, label: "Tata Intra V10" },
  { value: 4, label: "Tata Intra V20" },
  { value: 5, label: "Tata Intra V30" },

  // Ashok Leyland
  { value: 6, label: "Ashok Leyland Dost" },
  { value: 7, label: "Ashok Leyland Dost Plus" },
  { value: 8, label: "Ashok Leyland Dost Strong" },
  { value: 9, label: "Ashok Leyland Partner" },

  // Mahindra
  { value: 10, label: "Mahindra Maxximo" },
  { value: 11, label: "Mahindra Jeeto" },
  { value: 12, label: "Mahindra Supro" },
  { value: 13, label: "Mahindra Bolero Pickup" },

  // Eicher 
  { value: 14, label: "Eicher Pro 2049" },
  { value: 15, label: "Eicher Pro 2050" },
  { value: 15, label: "Eicher pro 10.75" },
    // Tata LPT
    { value: 20, label: "Tata LPT 407" },
    { value: 21, label: "Tata LPT 709" },
    { value: 22, label: "Tata LPT 712" },
  
    // Eicher
    { value: 23, label: "Eicher Pro 3015" },
    { value: 24, label: "Eicher Pro 3018" },
  
    // Isuzu
    { value: 25, label: "Isuzu NPR" },
    { value: 26, label: "Isuzu NQR" },
  
    // Hino
    { value: 27, label: "Hino 300 Series" },
      // Tata Prima / Signa / Prisma
  { value: 40, label: "Tata PRIMA 2830.K" },
  { value: 41, label: "Tata PRIMA 3530.K" },
  { value: 42, label: "Tata PRIMA 4030.S" },
  { value: 43, label: "Tata PRIMA 5530.S" },
  { value: 44, label: "Tata PRISMA FL 5530.S" },

  // Tata Signa
  { value: 45, label: "Tata SIGNA 4018.S" },
  { value: 46, label: "Tata SIGNA 4923.S" },

  // Ashok Leyland
  { value: 47, label: "Ashok Leyland U-Truck 2518" },
  { value: 48, label: "Ashok Leyland U-Truck 3120" },

  // Volvo (Used in BD – limited but exists)
  { value: 49, label: "Volvo FM 400" },

  { value: 60, label: "Mahindra Tractor (Farm Use)" },
  { value: 61, label: "TAFE Tractor" },
  { value: 62, label: "Sonalika Tractor" },
  { value: 70, label: "Toyota HiAce" },
  { value: 70, label: "Toyota NOAH" },
  { value: 71, label: "Nissan Caravan" },
  { value: 72, label: "Hyundai H100" },
  { value: 73, label: "Isuzu Elf Microbus" },
];

export const ownershipTypes = [
  { value: "owned", label: "Owned" },
  { value: "leased", label: "Leased" },
  { value: "rented", label: "Rented" },
  { value: "contract", label: "Contract" },
];

export const capacityUnits = [
  { value: "kg", label: "Kilograms (kg)" },
  { value: "ton", label: "Tons" },
  { value: "litre", label: "Litres" },
  { value: "bag", label: "Bags" },
];

export const odometerUnits = [
  { value: "km", label: "Kilometers (km)" },
  { value: "mile", label: "Miles" },
];

export const fuelTankCapacities = [
  { value: 50, label: "50 Litres" },
  { value: 100, label: "100 Litres" },
  { value: 150, label: "150 Litres" },
  { value: 200, label: "200 Litres" },
];

export const color = [
  { value: "white", label: "White" },
  { value: "black", label: "Black" },
  { value: "silver", label: "Silver" },
  { value: "gray", label: "Gray" },
  { value: "blue", label: "Blue" },
  { value: "red", label: "Red" },
  { value: "green", label: "Green" },
  { value: "yellow", label: "Yellow" },
  { value: "orange", label: "Orange" },
  { value: "brown", label: "Brown" },
];

export const tireSizes = [
  { value: "295/80R22.5", label: "295/80R22.5" },
  { value: "315/80R22.5", label: "315/80R22.5" },
  { value: "385/65R22.5", label: "385/65R22.5" },
  { value: "225/75R16", label: "225/75R16" },
  { value: "245/75R17", label: "245/75R17" },
  { value: "275/70R18", label: "275/70R18" },
  { value: "10R17.5", label: "10R17.5" },
  { value: "14.5R15", label: "14.5R15" },
];

export const TripType = [
  { value: "company", label: "Company Pick & Drop" },
  { value: "outside", label: "Outside" },
];

export const UnitType = [
  { value: 1, label: "Kg" },
  { value: 2, label: "Litre" },
  { value: 3, label: "Bag" },
  { value: 4, label: "Ton" },
  { value: 5, label: "Box" },
  { value: 6, label: "Other" },
];

export const ProductType = [
  { value: "feed", label: "Feed" },
  { value: "egg", label: "Egg" },
  { value: "chick", label: "Chick" },
  { value: "other", label: "Other" },
];

// supplier, dealer, customer, transporter, farmer, service')
export const dealerGroup = [
  { value: "supplier", label: "Supplier" },
  { value: "dealer", label: "Dealer" },
  { value: "customer", label: "Customer" },
  { value: "transporter", label: "Transporter" },
  { value: "farmer", label: "Farmer" },
  { value: "service", label: "Service" },
];

export const supplierName = [
  { value: 1, label: "ABC Corporation" },
  { value: 2, label: "XYZ Industries" },
  { value: 3, label: "Acme Ltd" },
  { value: 4, label: "Globex Corporation" },
];

export const divisionName = [
  { value: 1, label: "Logistics" },
  { value: 2, label: "Procurement" },
  { value: 3, label: "Sales" },
  { value: 4, label: "Operations" },
];

export const districtName = [
  { value: 1, label: "District 1" },
  { value: 2, label: "District 2" },
  { value: 3, label: "District 3" },
  { value: 4, label: "District 4" },
];

export const thanaName = [
  { value: 1, label: "Thana 1" },
  { value: 2, label: "Thana 2" },
  { value: 3, label: "Thana 3" },
  { value: 4, label: "Thana 4" },
];

export const unionName = [
  { value: 1, label: "Union 1" },
  { value: 2, label: "Union 2" },
  { value: 3, label: "Union 3" },
  { value: 4, label: "Union 4" },
];

export const CompanyName = [
  { value: 1, label: "ABC Corporation" },
  { value: 2, label: "XYZ Industries" },
  { value: 3, label: "Acme Ltd" },
  { value: 4, label: "Globex Corporation" },
];

export const sectorName = [
  { value: 1, label: "Logistics" },
  { value: 2, label: "Procurement" },
  { value: 3, label: "Sales" },
  { value: 4, label: "Operations" },
];

export const areaTypes = [
  { value: "depot", label: "Depot" },
  { value: "hatchery", label: "Hatchery" },
  { value: "salesPoint", label: "SalesPoint" },
  { value: "farm", label: "Farm" },
  { value: "office", label: "Office" },
  { value: "others", label: "Others" },
];

export const paymentMethodList = [
  { value: "Cash", label: "Cash" },
  // { value: "Cheque", label: "Cheque" },
  { value: "Mobile Banking", label: "Mobile Banking" },
  { value: "Current Account", label: "Online Banking" },
];

export const issueTypes = [
  { value: "brake noise", label: "Brake Noise" },
  { value: "engine overheating", label: "Engine Overheating" },
  { value: "oil leak", label: "Oil Leak" },
  { value: "battery problem", label: "Battery Problem" },
  { value: "gear slipping", label: "Gear Slipping" },
  { value: "tire puncture", label: "Tire Puncture" },
  { value: "suspension issue", label: "Suspension Issue" },
  { value: "steering problem", label: "Steering Problem" },
  { value: "air_filter blocked", label: "Air Filter Blocked" },
  { value: "fuel_system issue", label: "Fuel System Issue" },
];

export const Station = [
  { value: 1, label: "Station 1" },
  { value: 2, label: "Station 2" },
  { value: 3, label: "Station 3" },
];

export const ledgers = [
  { value: 1, label: "Ledger 1" },
  { value: 2, label: "Ledger 2" },
  { value: 3, label: "Ledger 3" },
];
