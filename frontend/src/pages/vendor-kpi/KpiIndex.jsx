import React, { useEffect, useState, useMemo } from "react";
import VendorKpiService from "@/services/VendorKpiService";
import { KpiCard } from "@/components/common/KpiCard"; 
import { ChartCard } from "@/components/common/ChartCard";
import SpinnerSquare from "@/components/common/SpinnerSquare";
import { AreaChart, Area, XAxis, YAxis, Tooltip, BarChart, Bar, CartesianGrid } from 'recharts';

const kpiService = new VendorKpiService();

// --- DEMO DATA GENERATOR --- remove after kpi data is inserted
const generateDemoData = () => {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return months.map((m, index) => ({
    id: index + 1,
    month: m,
    total_spend: Math.floor(Math.random() * 50000) + 10000,
    ontime_delivery_rate: (Math.random() * (100 - 85) + 85).toFixed(2), // 85% to 100%
    qc_pass_rate: (Math.random() * (100 - 90) + 90).toFixed(2),       // 90% to 100%
    defect_rate: (Math.random() * 3).toFixed(2),                      // 0% to 3%
    po_count: Math.floor(Math.random() * 20) + 5
  }));
};

export default function KpiIndex() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ year: 2026 }); 
  const [isDemo, setIsDemo] = useState(true); // remove after kpi data is inserted

  const fetchData = async () => {
   
   
    if (isDemo) {
      setData(generateDemoData());
      setLoading(false);
      return;
    }  // remove after kpi data is inserted

    try {
      setLoading(true);
      const params = {
        vendor_id: filters.vendor?.value || filters.vendor || "", 
        year: filters.year || "",
        month: filters.month || "",
        company_id: filters.company?.value || filters.company || ""
      };
      const res = await kpiService.getAll(params);
      setData(res?.data || []);
    } catch (error) {
      console.error("KPI Fetch Error:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, [filters, isDemo]);

  const stats = useMemo(() => {
    if (!data.length) return [];
    
    const totalSpend = data.reduce((acc, curr) => acc + parseFloat(curr.total_spend || 0), 0);
    const avgOntime = data.reduce((acc, curr) => acc + parseFloat(curr.ontime_delivery_rate || 0), 0) / data.length;
    const avgDefect = data.reduce((acc, curr) => acc + parseFloat(curr.defect_rate || 0), 0) / data.length;

    return [
      { 
        title: "Total Annual Spend", 
        value: `$${totalSpend.toLocaleString()}`, 
        change: isDemo ? 12.5 : 0, 
        status: 'up' 
      },
      { 
        title: "Avg. Delivery Rate", 
        value: `${avgOntime.toFixed(1)}%`, 
        change: isDemo ? 2.4 : 0, 
        status: avgOntime > 90 ? 'up' : 'down' 
      },
      { 
        title: "Avg. Defect Rate", 
        value: `${avgDefect.toFixed(1)}%`, 
        change: isDemo ? 0.5 : 0, 
        status: avgDefect < 2 ? 'up' : 'down' 
      },
    ];
  }, [data, isDemo]);

  if (loading) return <div className="p-10 flex justify-center"><SpinnerSquare /></div>;

  return (
    <div className="p-6 space-y-6 bg-slate-50 dark:bg-slate-900 min-h-screen">
   
      {/* KPI Section */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {stats.map((item, idx) => (
          <KpiCard key={idx} {...item} />
        ))}
      </div>

      {/* Chart Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartCard title="Monthly Spend Analysis">
          <AreaChart data={data}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="month" tick={{ fontSize: 12 }} />
            <YAxis tick={{ fontSize: 12 }} />
            <Tooltip />
            <Area type="monotone" dataKey="total_spend" stroke="#3b82f6" fill="#93c5fd" fillOpacity={0.3} />
          </AreaChart>
        </ChartCard>

        <ChartCard title="Delivery vs Quality">
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="month" tick={{ fontSize: 12 }} />
            <YAxis tick={{ fontSize: 12 }} />
            <Tooltip />
            <Bar dataKey="ontime_delivery_rate" fill="#10b981" radius={[4, 4, 0, 0]} name="On-Time %" />
            <Bar dataKey="qc_pass_rate" fill="#f59e0b" radius={[4, 4, 0, 0]} name="QC Pass %" />
          </BarChart>
        </ChartCard>
      </div>
    </div>
  );
}