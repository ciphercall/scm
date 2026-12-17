import React, { useMemo } from "react";
import dayjs from "dayjs";
import Datepicker from "react-tailwindcss-datepicker";

function toPickerDate(value) {
  if (!value) {
    return null;
  }
  const parsed = dayjs(String(value).slice(0, 10));
  return parsed.isValid() ? parsed.toDate() : null;
}

function toApiDate(value) {
  if (!value) {
    return "";
  }
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format("YYYY-MM-DD") : "";
}

export default function ScmDateRangePicker({
  startDate,
  endDate,
  onRangeChange,
  className = "",
  inputClassName = "",
  containerClassName = "",
  maxDate = new Date(),
}) {
  const value = useMemo(
    () => ({
      startDate: toPickerDate(startDate),
      endDate: toPickerDate(endDate),
    }),
    [startDate, endDate],
  );

  const handleChange = (nextValue) => {
    onRangeChange?.({
      startDate: toApiDate(nextValue?.startDate),
      endDate: toApiDate(nextValue?.endDate),
    });
  };

  const Wrapper = "div";

  return (
    <Wrapper className={className}>
      <Datepicker
        value={value}
        onChange={handleChange}
        useRange
        showShortcuts={false}
        maxDate={maxDate}
        inputClassName={
          inputClassName ||
          "h-10 min-w-[220px] rounded-xl border border-slate-700/70 bg-slate-900/60 px-3 text-sm text-slate-200 outline-none focus:border-cyan-500/60"
        }
        containerClassName={containerClassName || "relative w-full"}
        toggleClassName="text-slate-400 hover:text-cyan-300"
        popoverDirection="down"
      />
    </Wrapper>
  );
}
