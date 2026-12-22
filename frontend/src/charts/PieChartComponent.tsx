import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';

interface Props {
  data: Record<string, any>[];
  colors?: string[];
}

export default function PieChartComponent({ data, colors = ['#5b93ff', '#4ade80', '#fbbf24', '#dc2626', '#94a3b8'] }: Props) {
  return (
    <ResponsiveContainer width="100%" height={300}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label>
          {data.map((_, index) => (
            <Cell key={index} fill={colors[index % colors.length]} />
          ))}
        </Pie>
        <Tooltip contentStyle={{ background: '#101c30', border: '1px solid rgb(148 178 232 / 0.3)', borderRadius: '10px', fontSize: '12px' }} />
      </PieChart>
    </ResponsiveContainer>
  );
}