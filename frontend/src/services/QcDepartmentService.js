import ServiceBase from "./ServiceBase";

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

class QcDepartmentService extends ServiceBase {
  normalizeCategory(category = {}) {
    return {
      ...category,
      id: category?.id || null,
      name: category?.categoryName || category?.name || "Category",
    };
  }

  normalizeUser(user = {}) {
    return {
      ...user,
      id: user?.id || user?.userId || null,
      userId: user?.id || user?.userId || null,
      name: user?.name || user?.userName || user?.username || "User",
      canInspect: Boolean(user?.canInspect),
      canApprove: Boolean(user?.canApprove),
      canManage: Boolean(user?.canManage),
    };
  }

  normalizeDepartment(department = {}) {
    const categories = this.normalizeList(department?.categories).map((entry) =>
      this.normalizeCategory(entry),
    );
    const users = this.normalizeList(department?.users).map((entry) =>
      this.normalizeUser(entry),
    );

    return {
      ...department,
      id: department?.id || null,
      code: department?.code || "",
      name: department?.name || "",
      nameBn: department?.nameBn || "",
      description: department?.description || "",
      icon: department?.icon || "heroicons-outline:beaker",
      color: department?.color || "#3b82f6",
      isActive: Boolean(
        department?.isActive ?? department?.is_active ?? false,
      ),
      categories,
      users,
      inspectionCount: toNumber(
        department?.inspectionCount ?? department?.inspections_count,
        0,
      ),
      parameterCount: toNumber(
        department?.parameterCount ?? department?.parameters_count,
        0,
      ),
      planCount: toNumber(department?.planCount ?? department?.plans_count, 0),
      usersCount: toNumber(
        department?.usersCount ?? department?.users_count,
        users.length,
      ),
      pendingInspections: toNumber(department?.pendingInspections, 0),
      completedInspections: toNumber(department?.completedInspections, 0),
      passedInspections: toNumber(department?.passedInspections, 0),
      failedInspections: toNumber(department?.failedInspections, 0),
      creatorName:
        department?.creator?.name ||
        department?.creator?.userName ||
        department?.creatorName ||
        "",
    };
  }

  normalizeDepartments(records = []) {
    return this.normalizeList(records).map((entry) =>
      this.normalizeDepartment(entry),
    );
  }

  normalizeSummaryTotals(totals = {}) {
    return {
      totalDepartments: toNumber(totals?.totalDepartments, 0),
      totalInspections: toNumber(totals?.totalInspections, 0),
      pendingInspections: toNumber(totals?.pendingInspections, 0),
      completedInspections: toNumber(totals?.completedInspections, 0),
      passedInspections: toNumber(totals?.passedInspections, 0),
      failedInspections: toNumber(totals?.failedInspections, 0),
      passRate: toNumber(totals?.passRate, 0),
    };
  }

  async getAll(params = {}) {
    const res = await this.axios.get("/api/v2/qc-departments", {
      params,
    });
    return this.normalizeDepartments(this.unwrapData(res));
  }

  async getOne(id) {
    const res = await this.axios.get(`/api/v2/qc-departments/${id}`);
    return this.normalizeDepartment(this.unwrapData(res));
  }

  async getSummary() {
    const res = await this.axios.get("/api/v2/qc-departments/summary");
    const payload = res?.data || {};

    return {
      totals: this.normalizeSummaryTotals(payload?.totals || {}),
      departments: this.normalizeDepartments(payload?.departments || []),
    };
  }

  async getMyDepartments() {
    const res = await this.axios.get("/api/v2/qc-departments/my");
    return this.normalizeDepartments(this.unwrapData(res));
  }

  async create(data) {
    const res = await this.axios.post("/api/v2/qc-departments", data);
    return this.normalizeDepartment(this.unwrapData(res));
  }

  async update(id, data) {
    const res = await this.axios.put(`/api/v2/qc-departments/${id}`, data);
    return this.normalizeDepartment(this.unwrapData(res));
  }

  async remove(id) {
    return this.axios.delete(`/api/v2/qc-departments/${id}`);
  }

  async activate(id) {
    const res = await this.axios.post(`/api/v2/qc-departments/${id}/activate`);
    return this.normalizeDepartment(this.unwrapData(res));
  }

  async deactivate(id) {
    const res = await this.axios.post(`/api/v2/qc-departments/${id}/deactivate`);
    return this.normalizeDepartment(this.unwrapData(res));
  }

  async assignUsers(id, users) {
    const res = await this.axios.post(
      `/api/v2/qc-departments/${id}/assign-users`,
      { users },
    );
    return this.normalizeDepartment(this.unwrapData(res));
  }

  async removeUser(departmentId, userId) {
    return this.axios.delete(
      `/api/v2/qc-departments/${departmentId}/users/${userId}`,
    );
  }
}

const qcDepartmentService = new QcDepartmentService();
export default qcDepartmentService;
