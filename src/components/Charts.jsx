import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

const tooltipStyle = {
  border: '1px solid var(--line)',
  borderRadius: 4,
  background: 'var(--surface)',
  color: 'var(--ink)',
  fontSize: 12,
}

function ForecastChart({ data }) {
  if (!data.length) return <div className="chart-empty">No historical AQI records available for this city.</div>
  return (
    <div className="chart-box">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 14, right: 12, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="aqiFade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#328261" stopOpacity={0.19} />
              <stop offset="100%" stopColor="#328261" stopOpacity={0.015} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 5" vertical={false} />
          <XAxis dataKey="date" tick={{ fill: 'var(--chart-label)', fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={20} />
          <YAxis tick={{ fill: 'var(--chart-label)', fontSize: 10 }} axisLine={false} tickLine={false} width={34} />
          <Tooltip contentStyle={tooltipStyle} />
          <Area dataKey="actual" name="Historical AQI" type="monotone" stroke="#328261" strokeWidth={2} fill="url(#aqiFade)" connectNulls={false} />
          <Area dataKey="estimate" name="Model estimate" type="monotone" stroke="#d59640" strokeDasharray="5 5" strokeWidth={2} fill="none" connectNulls={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

function ComparisonChart({ data, colors }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 12, right: 12, left: -18, bottom: 0 }}>
        <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 5" vertical={false} />
        <XAxis dataKey="city" tick={{ fill: 'var(--chart-label)', fontSize: 11 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fill: 'var(--chart-label)', fontSize: 10 }} axisLine={false} tickLine={false} />
        <Tooltip contentStyle={tooltipStyle} />
        <Bar dataKey="aqi" name="Latest available AQI" radius={[3, 3, 0, 0]}>
          {data.map((entry, index) => <Cell key={entry.city} fill={colors[index % colors.length]} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

function HourlyChart({ data }) {
  return (
    <>
      <div className="hourly-chart-area">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 12, right: 12, left: -18, bottom: 0 }}>
            <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 5" vertical={false} />
            <XAxis dataKey="Datetime" tick={{ fill: 'var(--chart-label)', fontSize: 9 }} axisLine={false} tickLine={false} minTickGap={25} />
            <YAxis tick={{ fill: 'var(--chart-label)', fontSize: 10 }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={tooltipStyle} />
            <Legend />
            <Line type="monotone" dataKey="AQI" stroke="#328261" dot={false} strokeWidth={2} connectNulls />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="chart-note">Hourly source observations · not current measurements.</p>
    </>
  )
}

export default function Charts({ type, ...props }) {
  if (type === 'comparison') return <ComparisonChart {...props} />
  if (type === 'hourly') return <HourlyChart {...props} />
  return <ForecastChart {...props} />
}