import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

interface Props {
  data: Record<string, any>[];
  dataKey: string;
  color?: string;
}

export default function LineChartComponent({ data, dataKey, color = '#5b93ff' }: Props) {
  return (
    <ResponsiveContainer width="100%" height={300}>
      <LineChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgb(148 178 232 / 0.16)" vertical={false} />
        <XAxis dataKey="label" stroke="#a9bcd8" fontSize={12} tickLine={false} axisLine={{ stroke: 'rgb(148 178 232 / 0.3)' }} />
        <YAxis stroke="#a9bcd8" fontSize={12} tickLine={false} axisLine={false} />
        <Tooltip contentStyle={{ background: '#101c30', border: '1px solid rgb(148 178 232 / 0.3)', borderRadius: '10px', fontSize: '12px' }} />
        <Line type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2} dot={{ fill: color }} />
      </LineChart>
    </ResponsiveContainer>
  );
}