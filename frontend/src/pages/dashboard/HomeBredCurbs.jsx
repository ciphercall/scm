import React, { useState, useEffect } from "react";
import dayjs from "dayjs";
import Datepicker from "react-tailwindcss-datepicker";
import SpinnerSquare from "@/components/common/SpinnerSquare.jsx";

const COLORS = [
  "blue",
  "orange",
  "yellow",
  "red",
  "purple",
  "amber",
  "lime",
  "green",
  "emerald",
  "teal",
  "cyan",
  "sky",
  "indigo",
  "violet",
  "fuchsia",
  "pink",
  "rose",
];

const HomeBredCurbs = ({ title, setFilters, loading, filter }) => {
  const today = dayjs();

  const [value, setValue] = useState({
    startDate: dayjs().startOf("month").toDate(),
    endDate: today.toDate(),
  });

  const shortcutConfigs = {
    shortcuts: {
      today: {
        text: "Today",
        period: {
          start: dayjs().toDate(),
          end: dayjs().toDate(),
        },
      },
      yesterday: {
        text: "Yesterday",
        period: {
          start: dayjs().subtract(1, "day").toDate(),
          end: dayjs().subtract(1, "day").toDate(),
        },
      },
      last7Days: {
        text: "Last 7 Days",
        period: {
          start: dayjs().subtract(7, "day").toDate(),
          end: dayjs().subtract(1, "day").toDate(),
        },
      },
      last30Days: {
        text: "Last 30 Days",
        period: {
          start: dayjs().subtract(30, "day").toDate(),
          end: dayjs().subtract(1, "day").toDate(),
        },
      },
      thisMonth: {
        text: "This Month",
        period: {
          start: dayjs().startOf("month").toDate(),
          end: today.toDate(),
        },
      },
      lastMonth: {
        text: "Last Month",
        period: {
          start: dayjs().subtract(1, "month").startOf("month").toDate(),
          end: dayjs().subtract(1, "month").endOf("month").toDate(),
        },
      },
      last3Months: {
        text: "Last 3 Months",
        period: {
          start: dayjs().subtract(3, "month").startOf("month").toDate(),
          end: dayjs().subtract(1, "month").endOf("month").toDate(),
        },
      },
      last6Months: {
        text: "Last 6 Months",
        period: {
          start: dayjs().subtract(6, "month").startOf("month").toDate(),
          end: dayjs().subtract(1, "month").endOf("month").toDate(),
        },
      },
      last1Year: {
        text: "Last 1 Year",
        period: {
          start: dayjs().subtract(1, "year").startOf("month").toDate(),
          end: dayjs().subtract(1, "month").endOf("month").toDate(),
        },
      },
    },
  };

  // 🌈 Random color state
  const [primaryColor, setPrimaryColor] = useState("emerald");

  if (!filter) return null;

  // 🔥 Sync date with parent filters
  useEffect(() => {
    if (value?.startDate && value?.endDate) {
      setFilters((prev) => ({
        ...prev,
        start: dayjs(value.startDate).format("YYYY-MM-DD"),
        end: dayjs(value.endDate).format("YYYY-MM-DD"),
      }));
    }
  }, [value, setFilters]);

  // 🎨 Change color on mount
  useEffect(() => {
    const randomColor = COLORS[Math.floor(Math.random() * COLORS.length)];
    setPrimaryColor(randomColor);
  }, []); // run once when component mounts

  return (
    <div className="mb-6 flex flex-wrap items-center justify-between">
      <h4 className="inline-block text-xl font-medium capitalize text-slate-900 lg:text-2xl">
        {title}
      </h4>

      {loading && <SpinnerSquare />}

      <div className="date-range-custom2 relative">
        <Datepicker
          value={value}
          onChange={setValue}
          startFrom={dayjs().startOf("month").toDate()}
          maxDate={today.toDate()}
          inputClassName="input-class"
          containerClassName="container-class"
          showShortcuts={true}
          configs={shortcutConfigs}
          primaryColor={primaryColor} // use random color
        />
      </div>
    </div>
  );
};

export default HomeBredCurbs;
