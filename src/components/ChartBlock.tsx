import React from 'react';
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
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import type { ChartSpec } from '../types/apex';

const PALETTE = ['#2E7BFF', '#7C5CFF', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899'];

interface ChartBlockProps {
  spec: ChartSpec;
}

export const ChartBlock: React.FC<ChartBlockProps> = ({ spec }) => {
  const handleDownloadCsv = () => {
    if (!spec.data.length) return;
    const keys = Object.keys(spec.data[0]);
    const rows = [
      keys.join(','),
      ...spec.data.map((row) =>
        keys
          .map((k) => {
            const val = String(row[k] ?? '');
            return val.includes(',') ? `"${val.replace(/"/g, '""')}"` : val;
          })
          .join(',')
      ),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(spec.title || 'apexnova-chart').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const firstSeriesKey = spec.series[0]?.key || 'value';

  return (
    <div className="my-4 rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1120] p-4">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h4 className="text-sm font-semibold font-display text-slate-900 dark:text-[#F4F7FC] truncate">
            {spec.title}
          </h4>
          {spec.subtitle && (
            <p className="text-xs text-slate-500 dark:text-[#8A9AB8] mt-0.5">{spec.subtitle}</p>
          )}
        </div>
        <button
          type="button"
          onClick={handleDownloadCsv}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] text-xs font-medium text-slate-600 dark:text-[#A5B4CF] hover:text-slate-900 dark:hover:text-white rounded-lg border border-slate-200 dark:border-[#1C2742] hover:bg-slate-50 dark:hover:bg-[#131C33] transition-colors whitespace-nowrap shrink-0"
          title="Download chart data as CSV"
        >
          <Download className="w-3.5 h-3.5" />
          <span>CSV</span>
        </button>
      </div>

      <div className="w-full h-64 sm:h-72 text-xs font-mono tabular-nums">
        <ResponsiveContainer width="100%" height="100%">
          {spec.type === 'line' ? (
            <LineChart data={spec.data} margin={{ top: 6, right: 16, left: 0, bottom: 6 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.16)" />
              <XAxis dataKey={spec.xKey} stroke="#64748B" tick={{ fontSize: 11 }} />
              <YAxis stroke="#64748B" tick={{ fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0C1222',
                  borderColor: '#1C2742',
                  borderRadius: '10px',
                  color: '#F4F7FC',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              {spec.series.map((s, idx) => (
                <Line
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stroke={s.color || PALETTE[idx % PALETTE.length]}
                  strokeWidth={2.25}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                />
              ))}
            </LineChart>
          ) : spec.type === 'area' ? (
            <AreaChart data={spec.data} margin={{ top: 6, right: 16, left: 0, bottom: 6 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.16)" />
              <XAxis dataKey={spec.xKey} stroke="#64748B" tick={{ fontSize: 11 }} />
              <YAxis stroke="#64748B" tick={{ fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0C1222',
                  borderColor: '#1C2742',
                  borderRadius: '10px',
                  color: '#F4F7FC',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              {spec.series.map((s, idx) => {
                const color = s.color || PALETTE[idx % PALETTE.length];
                return (
                  <Area
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    name={s.label}
                    stroke={color}
                    fill={color}
                    fillOpacity={0.18}
                    strokeWidth={2}
                  />
                );
              })}
            </AreaChart>
          ) : spec.type === 'pie' ? (
            <PieChart>
              <Pie
                data={spec.data}
                dataKey={firstSeriesKey}
                nameKey={spec.xKey}
                cx="50%"
                cy="50%"
                outerRadius={88}
                label={({ name, percent }) => `${name} (${((percent ?? 0) * 100).toFixed(0)}%)`}
              >
                {spec.data.map((_, idx) => (
                  <Cell key={`cell-${idx}`} fill={PALETTE[idx % PALETTE.length]} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0C1222',
                  borderColor: '#1C2742',
                  borderRadius: '10px',
                  color: '#F4F7FC',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
            </PieChart>
          ) : (
            <BarChart data={spec.data} margin={{ top: 6, right: 16, left: 0, bottom: 6 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.16)" />
              <XAxis dataKey={spec.xKey} stroke="#64748B" tick={{ fontSize: 11 }} />
              <YAxis stroke="#64748B" tick={{ fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0C1222',
                  borderColor: '#1C2742',
                  borderRadius: '10px',
                  color: '#F4F7FC',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              {spec.series.map((s, idx) => (
                <Bar
                  key={s.key}
                  dataKey={s.key}
                  name={s.label}
                  fill={s.color || PALETTE[idx % PALETTE.length]}
                  radius={[5, 5, 0, 0]}
                />
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
};
