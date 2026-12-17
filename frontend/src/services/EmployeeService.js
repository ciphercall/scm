import ServiceBase from "./ServiceBase";

class EmployeeService extends ServiceBase {
  // async getAll() {
  //   try {
  //     const url = `${this.baseURL}/api/v2/employees`;
  //     const res = await this.axios.get(url);

  //     return res?.data.data || [];
  //   } catch (err) {
  //     throw err;
  //   }
  // }

  async getAll(
    emp_id = "",
    full_name = "",
    phone_number = "",
    email = "",
    status = "",
    start = "",
    end = "",
    page = 1,
  ) {
    try {
      // Modify URL like this
      const url = `${this.baseURL}/api/v2/employees?emp_id=${emp_id}&full_name=${full_name}&phone_number=${phone_number}&email=${email}&status=${status}&startDate=${start}&endDate=${end}&page=${page}`;
      const res = await this.axios.get(url);

      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getPaginatedResponse(
    emp_id = "",
    full_name = "",
    phone_number = "",
    email = "",
    status = "",
    start = "",
    end = "",
    page = 1,
  ) {
    try {
      // Modify URL like this
      const url = `${this.baseURL}/api/v2/employees?emp_id=${emp_id}&full_name=${full_name}&phone_number=${phone_number}&email=${email}&status=${status}&startDate=${start}&endDate=${end}&page=${page}`;
      const res = await this.axios.get(url);

      const { data, totalCount } = res?.data;

      return { data, totalCount };
    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/employees/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/employees`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async update(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/employees/${id}`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/employees/${id}`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async updateStatus(id, status) {
    try {
      const payload = { status };
      const url = `${this.baseURL}/api/v2/emp/status/update/${id}`;
      const res = await this.axios.post(url, payload);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async options() {
    try {
      const list = await this.getAll();
      const optList = list?.map((item) => ({
        value: item?.id,
        label: `${item?.first_name} ${item?.last_name} - ${item?.emp_id}`,
      }));
      return optList;
    } catch (err) {
      throw err;
    }
  }

  async getEmpList() {
    try {
      const url = `${this.baseURL}/api/v2/employees-options`;
      const res = await this.axios.get(url);
      //console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async employeeOptionsForOutsideMeal() {
    try {
      const url = `${this.baseURL}/api/v2/employees-options-meals`;
      const res = await this.axios.get(url);

      const result = res?.data?.data?.map((item) => ({
        label: `${item?.first_name} ${item?.last_name} (${item?.emp_id}, ${item?.sectorName})`,
        empId: item?.emp_id,
        value: item?.employeeId,
      }));

      return result;
    } catch (err) {
      throw err;
    }
  }

  async getEmpFoundList() {
    try {
      const url = `${this.baseURL}/api/v2/get-emp-options`;
      const res = await this.axios.get(url);
      //console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  //out project
  // async getSalesEmpList() {
  //   try {
  //     const url = `https://hrm.ciphercall.dev/api/get-all-employee-list`;
  //     const res = await this.axios.get(url);
  //     // console.log(res);
  //     return res?.data?.data || [];
  //   } catch (err) {
  //     throw err;
  //   }
  // }

  //json
  // async getSalesEmpList() {
  //   try {
  //     // Hardcoded employee data (copied from your JSON)
  //     const hardcodedSalesEmployees = [
  //       {
  //         "employeeId": 1,
  //         "employeeName": "Md Nazrul Islam Liton (emp-100)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "General Manager"
  //       },
  //       {
  //         "employeeId": 2,
  //         "employeeName": "Sirajul Islam (emp-101)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Asst.General Manager"
  //       },
  //       {
  //         "employeeId": 4,
  //         "employeeName": "Ananda Kumar Saha (emp-103)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Sr. Manager"
  //       },
  //       {
  //         "employeeId": 6,
  //         "employeeName": "Dr Tarikul Gany Khan (emp-105)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Sr. Deputy Manager"
  //       },
  //       {
  //         "employeeId": 8,
  //         "employeeName": "Md Mamun Chowdhury (emp-107)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Regional Sales Manager"
  //       },
  //       {
  //         "employeeId": 9,
  //         "employeeName": "Sujat Ali (emp-108)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Regional Sales Manager"
  //       },
  //       {
  //         "employeeId": 12,
  //         "employeeName": "Md Yousuf Ahmed (emp-111)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Sr.Executive"
  //       },
  //       {
  //         "employeeId": 13,
  //         "employeeName": "Harun Or Rashid (emp-112)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Executive"
  //       },
  //       {
  //         "employeeId": 17,
  //         "employeeName": "Dulal Hossain (emp-116)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Sr.Officer"
  //       },
  //       {
  //         "employeeId": 19,
  //         "employeeName": "Shuntu Mia (emp-118)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Officer"
  //       },
  //       {
  //         "employeeId": 24,
  //         "employeeName": "Palash Chandra Banik (emp-123)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Regional Sales Manager"
  //       },
  //       {
  //         "employeeId": 26,
  //         "employeeName": "Kamal Hossen (emp-125)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Deputy Manager"
  //       },
  //       {
  //         "employeeId": 27,
  //         "employeeName": "Md Jahangir Alom Rasel (emp-126)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Executive"
  //       },
  //       {
  //         "employeeId": 32,
  //         "employeeName": "Nur Hossen Nishat (emp-131)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Asst. Jr. Officer"
  //       },
  //       {
  //         "employeeId": 33,
  //         "employeeName": "Md Kamrul Islam (emp-132)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Officer"
  //       },
  //       {
  //         "employeeId": 831,
  //         "employeeName": "SURUJ ALI (emp-831)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Officer"
  //       },
  //       {
  //         "employeeId": 869,
  //         "employeeName": "MD RASEL MIA (emp-869)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Jr.Officer"
  //       },
  //       {
  //         "employeeId": 916,
  //         "employeeName": "MD ABDUR RAHMAN (emp-916)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Jr.Officer"
  //       },
  //       {
  //         "employeeId": 917,
  //         "employeeName": "ABDUL BATEN (emp-917)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Officer"
  //       },
  //       {
  //         "employeeId": 1123,
  //         "employeeName": "Md. Rubel Rana (emp-1123)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Area Manager"
  //       },
  //       {
  //         "employeeId": 1129,
  //         "employeeName": "MD FARDIN ISLAM (emp-1129)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Asst. Jr. Officer"
  //       },
  //       {
  //         "employeeId": 1184,
  //         "employeeName": "MD. FAZLUR RAHMAN (emp-1184)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Sr.Executive"
  //       },
  //       {
  //         "employeeId": 1185,
  //         "employeeName": "MD. OMAR FARUQ (emp-1185)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Sr.Officer"
  //       },
  //       {
  //         "employeeId": 1186,
  //         "employeeName": "MD. EKRAMUL HAQUE (emp-1186)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Sr. AGM"
  //       },
  //       {
  //         "employeeId": 1187,
  //         "employeeName": "MD. JASHIM UDDIN BHUIYAN (emp-1187)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Sr. AGM"
  //       },
  //       {
  //         "employeeId": 1188,
  //         "employeeName": "MD. SHAHINUR RAHMAN (emp-1188)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Regional Sales Manager"
  //       },
  //       {
  //         "employeeId": 1234,
  //         "employeeName": "MD ABDULLAH AL MAMUN (emp-1234)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Sr.Executive"
  //       },
  //       {
  //         "employeeId": 1236,
  //         "employeeName": "MD RAZAUN AHAMED (emp-1236)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Officer"
  //       },
  //       {
  //         "employeeId": 1237,
  //         "employeeName": "MD ANAMUL HOQ BHUIYAN (emp-1237)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Manager (Sales)"
  //       },
  //       {
  //         "employeeId": 1269,
  //         "employeeName": "MD. FOYSALUR RAHMAN (emp-1269)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Deputy Manager"
  //       },
  //       {
  //         "employeeId": 1286,
  //         "employeeName": "MD MAMUNUR RASHID (emp-1286)",
  //         "companyName": "Supply Chain",
  //         "sectorName": "Head Office",
  //         "departmentName": "Sales & Marketing",
  //         "designationName": "Regional Sales Manager"
  //       }
  //     ];

  //     // Optional: simulate a small delay like an API call
  //     return new Promise((resolve) => {
  //       setTimeout(() => {
  //         resolve(hardcodedSalesEmployees);
  //       }, 200);
  //     });
  //   } catch (err) {
  //     throw err;
  //   }
  // }

  //this project
  async getSalesEmpList() {
    try {
      const url = `${this.baseURL}/api/v2/sales-employees-flat`;
      const res = await this.axios.get(url);
      // console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  //this project without transport
  async withoutProductionFarm() {
    try {
      const url = `${this.baseURL}/api/v2/sales-employees-flat-without-transport`;
      const res = await this.axios.get(url);
      // console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  //localStorage
  // async getSalesEmpList() {
  //   const cacheKey = "salesEmpList";

  //   const cachedData = localStorage.getItem(cacheKey);
  //   if (cachedData) {
  //     return JSON.parse(cachedData);
  //   }

  //   try {
  //     const url = `${this.baseURL}/api/v2/sales-employees-flat`;
  //     const res = await this.axios.get(url);
  //     const data = res?.data?.data || [];

  //     localStorage.setItem(cacheKey, JSON.stringify(data));
  //     return data;
  //   } catch (err) {
  //     throw err;
  //   }
  // }


  async getSelector(params = {}) {
    try {
      const { sectorId, limit = 1000 } = params;
      // Adjust the endpoint path or query params according to your backend API specification
      const url = `${this.baseURL}/api/v2/employees?sectorId=${sectorId || ""}&limit=${limit}`;
      const res = await this.axios.get(url);

      // Normalizing return payload
      return res?.data?.data || res?.data || [];
    } catch (err) {
      throw err;
    }
  }

  // All approved employees, no 1000-row cap: walks every page of
  // /api/v2/employees until the list (or totalCount) is exhausted.
  async getAllApproved() {
    const MAX_PAGES = 500; // safety stop
    const byId = new Map();
    let totalCount = null;

    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const url = `${this.baseURL}/api/v2/employees?emp_id=&full_name=&phone_number=&email=&status=&startDate=&endDate=&page=${page}`;
      const res = await this.axios.get(url);
      const rows = res?.data?.data || [];
      if (totalCount === null) totalCount = Number(res?.data?.totalCount) || null;

      const before = byId.size;
      rows.forEach((emp) => {
        if (emp?.id != null) byId.set(emp.id, emp);
      });

      // No rows, no new rows (backend ignoring `page`), or everything fetched
      if (!rows.length || byId.size === before) break;
      if (totalCount && byId.size >= totalCount) break;
    }

    // Approved only. Same status rule as getBySector; records that carry
    // no status field at all are kept rather than silently dropped.
    return Array.from(byId.values()).filter((emp) => {
      if (emp?.status === undefined || emp?.status === null) return true;
      const status = String(emp.status).trim().toLowerCase();
      return status === "approved" || status === "active" || status === "1";
    });
  }

  // Live HRM employees grouped by sector 


  // async getBySector(sectorName = null) {
  //   try {
  //     const url = `${this.baseURL}/api/v2/employees/by-sector${
  //       sectorName ? `?sectorName=${encodeURIComponent(sectorName)}` : ""
  //     }`;
  //     const res = await this.axios.get(url);
  //     const groups = res?.data?.data || [];

  //     // Filter each sector group to only include approved employees
  //     return groups
  //       .map((group) => {
  //         const approvedEmployees = (group.employees || []).filter((emp) => {
  //           const status = String(emp.status || "").toLowerCase();
  //           return status === "approved" || status === "active" || status === "1";
  //         });

  //         return {
  //           ...group,
  //           count: approvedEmployees.length,
  //           employees: approvedEmployees,
  //         };
  //       })
  //       .filter((group) => group.employees.length > 0); // Optional: remove empty sectors
  //   } catch (err) {
  //     throw err;
  //   }
  // }


// async getBySector(sectorName = null) {
//   try {
//     const url = `${this.baseURL}/api/v2/employees/by-sector${
//       sectorName ? `?sectorName=${encodeURIComponent(sectorName)}` : ""
//     }`;
//     const res = await this.axios.get(url);
//     const groups = res?.data?.data || [];

//     return groups
//       .map((group) => {
//         const approvedEmployees = (group.employees || []).filter((emp) => {
//           const status = String(emp.status || "").toLowerCase();
//           return status === "approved" || status === "active" || status === "1";
//         });

//         return {
//           ...group,
//           count: approvedEmployees.length,
//           employees: approvedEmployees.map((emp) => ({
//             ...emp,
//             id: emp.id || emp.employeeId,
//             value: String(emp.id || emp.employeeId),
//             label:
//               emp.fullName ||
//               emp.name ||
//               emp.employeeName ||
//               `${emp.first_name || ""} ${emp.last_name || ""}`.trim() ||
//               `Employee #${emp.id || emp.employeeId}`,
//           })),
//         };
//       })
//       .filter((group) => group.employees.length > 0);
//   } catch (err) {
//     throw err;
//   }
// }

//   // Optional helper method for standard option formatting
//   normalizeList(list = []) {
//   return (Array.isArray(list) ? list : []).map((emp) => {
//     const id = emp.id ?? emp.employeeId ?? emp.value;
//     return {
//       value: String(id),
//       label:
//         emp.label ||
//         emp.employeeName ||
//         emp.nameEn ||
//         emp.name ||
//         emp.fullName ||
//         `${emp.first_name || ''} ${emp.last_name || ''}`.trim() ||
//         `Employee #${id}`,
//     };
//   });
// }


async getBySector(sectorName = null) {
  try {
    const url = `${this.baseURL}/api/v2/employees/by-sector${
      sectorName ? `?sectorName=${encodeURIComponent(sectorName)}` : ""
    }`;

    const res = await this.axios.get(url);
    const groups = res?.data?.data || [];

    return groups
      .map((group) => {
        const approvedEmployees = (group.employees || []).filter((emp) => {
          const status = String(emp.status || "")
            .trim()
            .toLowerCase();

          return (
            status === "approved" ||
            status === "active" ||
            status === "1"
          );
        });

        return {
          ...group,
          count: approvedEmployees.length,

          employees: approvedEmployees.map((emp) => {
            // IMPORTANT:
            // employeeId = actual HRM employee ID
            // id = facility / flat record ID হতে পারে
            const employeeId =
              emp.employeeId ??
              emp.hrmEmployeeId ??
              emp.id;

            return {
              ...emp,

              // original id untouched রাখছি
              employeeId,

              // dropdown/filter must use employeeId
              value: String(employeeId),

              label:
                emp.label ||
                emp.employeeName ||
                emp.fullName ||
                emp.name ||
                `${emp.first_name || ""} ${emp.last_name || ""}`.trim() ||
                `Employee #${employeeId}`,
            };
          }),
        };
      })
      .filter((group) => group.employees.length > 0);
  } catch (err) {
    throw err;
  }
}


// Standard employee dropdown normalization
normalizeList(list = []) {
  return (Array.isArray(list) ? list : []).map((emp) => {
    // employeeId must get priority
    const employeeId =
      emp.employeeId ??
      emp.hrmEmployeeId ??
      emp.value ??
      emp.id;

    return {
      ...emp,

      value: String(employeeId),

      employeeId,

      label:
        emp.label ||
        emp.employeeName ||
        emp.nameEn ||
        emp.name ||
        emp.fullName ||
        `${emp.first_name || ""} ${emp.last_name || ""}`.trim() ||
        `Employee #${employeeId}`,
    };
  });
}

  async getEmployeeOptionsDemo() {
  try {
    const demoEmployees = [
      {
        id: 1,
        first_name: "Tanvir",
        last_name: "ahmed",
        emp_id: "emp-001",
      },
      {
        id: 2,
        first_name: "Sirajul",
        last_name: "Islam",
        emp_id: "emp-101",
      },
      {
        id: 3,
        first_name: "Ananda",
        last_name: "Saha",
        emp_id: "emp-103",
      },
      {
        id: 4,
        first_name: "Mamun",
        last_name: "Chowdhury",
        emp_id: "emp-107",
      },
    ];

    return demoEmployees.map((item) => ({
      value: item.id,
      label: `${item.first_name} ${item.last_name} (${item.emp_id})`,
    }));
  } catch (err) {
    throw err;
  }
}
}

export default EmployeeService;