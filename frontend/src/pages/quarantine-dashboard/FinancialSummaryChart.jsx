import { Bar } from "react-chartjs-2";
import { SectionCard } from "./ui.jsx";
import { C, baseOpts } from "./constants.js";

export default function FinancialSummaryChart({ financialSummary }) {
  const safeVal = (v) => +(Math.abs(v ?? 0) / 1e6).toFixed(2);

  console.log("financialSummary", financialSummary);

  const data = {
    labels: ["Order", "Return", "Net Sales", "Payment", "|Due|"],
    datasets: [
      {
        label: "M৳",
        data: [
          safeVal(financialSummary.orderAmount),
          safeVal(financialSummary.returnAmount),
          safeVal(financialSummary.netSalesAmount),
          safeVal(financialSummary.paymentReceiveAmount),
          safeVal(financialSummary.dueAgainstPeriod),
        ],
        backgroundColor: [
          C.skyBlue.s,
          C.rose.s,
          C.emerald.s,
          C.teal.s,
          C.violet.s,
        ],
        // subtle inner border matches fill colour at low opacity
        borderColor: [C.skyBlue.f, C.rose.f, C.emerald.f, C.teal.f, C.violet.f],
        borderWidth: 1,
        borderRadius: 6,
        borderSkipped: false,

        minBarLength: 6, // 👈 add this to ensure small values are visible
      },
    ],
  };

  // const options = {
  //   ...baseOpts((v) => `৳${v}M`),
  //   plugins: {
  //     legend: { display: false },
  //     tooltip: {
  //       ...baseOpts().plugins.tooltip,
  //       callbacks: { label: (c) => ` ৳${c.raw}M` },
  //     },
  //   },
  // };

  const options = {
    ...baseOpts((v) => `৳${v}M`),
    scales: {
      y: {
        beginAtZero: true,
      },
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        ...baseOpts().plugins.tooltip,
        callbacks: { label: (c) => ` ৳${c.raw}M` },
      },
    },
  };

  return (
    <SectionCard title="Financial summary" className="lg:col-span-2">
      <div className="h-52">
        <Bar data={data} options={options} />
      </div>
    </SectionCard>
  );
}
