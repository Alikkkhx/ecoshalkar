import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

export default function TrendChart({ trend }: { trend: { day: string; total: number }[] }) {
  return <div className="trend" role="img" aria-label={trend.map((day) => day.day + ' — ' + day.total).join(', ')}>
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={trend} margin={{ left: -28, right: 20, top: 12, bottom: 2 }}>
        <CartesianGrid stroke="#e8ede9" vertical={false}/>
        <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={10} tick={{ fill: '#52635d', fontSize: 11 }} minTickGap={10}/>
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: '#52635d', fontSize: 11 }}/>
        <Tooltip labelFormatter={(label) => String(label)} formatter={(value) => [value, 'Заявки']} contentStyle={{ borderColor: '#dce4df', borderRadius: 8 }}/>
        <Area type="monotone" dataKey="total" fill="#dcefe4" stroke="#237253" strokeWidth={2.5} isAnimationActive={false}/>
      </AreaChart>
    </ResponsiveContainer>
  </div>
}
