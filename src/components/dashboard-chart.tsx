"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const data = [
  { month: "Jan", utilization: 62 },
  { month: "Feb", utilization: 68 },
  { month: "Mar", utilization: 71 },
  { month: "Apr", utilization: 69 },
  { month: "May", utilization: 76 },
  { month: "Jun", utilization: 81 },
];

export function DashboardChart() {
  return (
    <div className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 10, right: 5, left: -20, bottom: 0 }}
        >
          <defs>
            <linearGradient id="utilization" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#24533b" stopOpacity={0.28} />
              <stop offset="95%" stopColor="#24533b" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray="3 3"
            vertical={false}
            stroke="#e6eae3"
          />
          <XAxis
            dataKey="month"
            axisLine={false}
            tickLine={false}
            tick={{ fill: "#718078", fontSize: 12 }}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fill: "#718078", fontSize: 12 }}
            domain={[0, 100]}
          />
          <Tooltip />
          <Area
            type="monotone"
            dataKey="utilization"
            stroke="#24533b"
            strokeWidth={2.5}
            fill="url(#utilization)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
