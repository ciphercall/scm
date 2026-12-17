import React, { useState, useEffect } from 'react';
import DeshboardService from '@/services/DashboardService';

const DonutChart = ({}) => {
  const [empcount, setEmpcount] = useState({});

  useEffect(() => {
    getSectorEmpcount();
  }, []);

  async function getSectorEmpcount() {
    try {
      const data = await new DeshboardService().getSectorEmpcount();
      if (data && data['Sector-wise Employee Count']) {
        setEmpcount(data['Sector-wise Employee Count']);
      }
    } catch (err) {
      console.log(err);
    }
  }

  return (
    <div>
      {Object.entries(empcount).map(([sector, count], i) => (
        <div key={i}>
          <span>
            {sector}: {count}
          </span>
        </div>
      ))}
    </div>
  );
};

export default DonutChart;
