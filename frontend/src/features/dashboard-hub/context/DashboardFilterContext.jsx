import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import dayjs from "dayjs";

const DashboardFilterContext = createContext(null);

export function buildPresetRange(presetKey) {
  const end = dayjs().format("YYYY-MM-DD");
  const map = {
    today: 0,
    last_3_days: 2,
    last_7_days: 6,
    last_15_days: 14,
    last_30_days: 29,
  };
  const days = map[presetKey] ?? 6;
  const start = dayjs().subtract(days, "day").format("YYYY-MM-DD");
  return { startDate: start, endDate: end, preset: presetKey };
}

export function DashboardFilterProvider({ children, defaultRange }) {
  const normalizedDefault = defaultRange
    ? {
        startDate: defaultRange.startDate || defaultRange.start_date,
        endDate: defaultRange.endDate || defaultRange.end_date,
        preset: defaultRange.preset || "last_7_days",
      }
    : null;
  const initial = normalizedDefault?.startDate
    ? normalizedDefault
    : buildPresetRange("last_7_days");

  const [range, setRange] = useState(initial);
  const [refreshToken, setRefreshToken] = useState(0);

  const setPreset = useCallback((presetKey) => {
    setRange(buildPresetRange(presetKey));
  }, []);

  const setManualRange = useCallback((startDate, endDate) => {
    setRange({ startDate, endDate, preset: "custom" });
  }, []);

  const refresh = useCallback(() => {
    setRefreshToken((value) => value + 1);
  }, []);

  const value = useMemo(
    () => ({
      range,
      refreshToken,
      setPreset,
      setManualRange,
      refresh,
    }),
    [range, refreshToken, setPreset, setManualRange, refresh],
  );

  return <DashboardFilterContext.Provider value={value}>{children}</DashboardFilterContext.Provider>;
}

export function useDashboardFilter() {
  const context = useContext(DashboardFilterContext);
  if (!context) {
    throw new Error("useDashboardFilter must be used within DashboardFilterProvider");
  }
  return context;
}
