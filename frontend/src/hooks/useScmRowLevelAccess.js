import { useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import UserDataAccessService from "@/services/UserDataAccessService";

function groupAccessByType(records = []) {
  return records.reduce(
    (accumulator, record) => {
      const type = record?.accessType || "unknown";

      if (!accumulator[type]) {
        accumulator[type] = [];
      }

      accumulator[type].push(record);
      return accumulator;
    },
    { sector: [], company: [], project: [], unknown: [] }
  );
}

export default function useScmRowLevelAccess() {
  const { user } = useSelector((state) => state.auth);
  const serviceRef = useRef(null);
  const [records, setRecords] = useState([]);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [statusCode, setStatusCode] = useState(null);

  if (!serviceRef.current) {
    serviceRef.current = new UserDataAccessService();
  }

  const service = serviceRef.current;

  const isAdminBypass = useMemo(
    () => Boolean(Number(user?.isSuperAdmin) || Number(user?.isAdmin)),
    [user?.isAdmin, user?.isSuperAdmin]
  );

  const groupedRecords = useMemo(() => groupAccessByType(records), [records]);

  async function loadRowAccess() {
    if (!user?.id) {
      setRecords([]);
      setStatus("anonymous");
      setError("");
      setStatusCode(null);
      return;
    }

    if (isAdminBypass) {
      setRecords([]);
      setStatus("admin-bypass");
      setError(
        "This account operates through admin or superadmin bypass, so the dashboard skips the explicit row-access inspection request."
      );
      setStatusCode(null);
      return;
    }

    setStatus("loading");
    setError("");
    setStatusCode(null);

    try {
      const nextRecords = await service.getUserAccess(user.id);
      const normalized = service.normalizeList(nextRecords);
      setRecords(normalized);
      setStatus(normalized.length ? "scoped" : "empty");
    } catch (err) {
      const nextStatusCode = err?.response?.status || null;
      setRecords([]);
      setStatusCode(nextStatusCode);

      if (nextStatusCode === 403) {
        setStatus("forbidden");
        setError("You are not allowed to inspect row-level access for this user.");
        return;
      }

      setStatus("error");
      setError(service.getErrorMessage(err, "Failed to load row-level access"));
    }
  }

  useEffect(() => {
    loadRowAccess();
  }, [user?.id, isAdminBypass]);

  return {
    user,
    records,
    groupedRecords,
    status,
    error,
    statusCode,
    isAdminBypass,
    reload: loadRowAccess,
    summary: {
      total: records.length,
      sectorCount: groupedRecords.sector.length,
      companyCount: groupedRecords.company.length,
      projectCount: groupedRecords.project.length,
    },
  };
}