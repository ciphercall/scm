import { ResponsiveContainer } from 'recharts';


export const ChartCard = ({ title, children }) => (
  <div className="bg-white dark:bg-slate-800 p-5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
    <h3 className="text-slate-700 dark:text-slate-200 font-semibold mb-4">{title}</h3>
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  </div>
);