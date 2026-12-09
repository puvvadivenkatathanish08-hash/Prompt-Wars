import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ChartDatum } from '../../services/admin.api';

const PALETTE = ['#6D28D9', '#0B1633', '#10B981', '#F59E0B', '#EC4899', '#3B82F6', '#8B5CF6'];

export function AnalyticsCharts({
  byCategory,
  byMatchStatus,
  recoveryOutcomes,
}: {
  byCategory: ChartDatum[];
  byMatchStatus: ChartDatum[];
  recoveryOutcomes: ChartDatum[];
}) {
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      {/* Reports by Category */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
        <h3 className="mb-3 font-display text-sm font-bold text-navy-900 dark:text-white">
          Reports by Category
        </h3>
        {byCategory.length === 0 ? (
          <p className="py-12 text-center text-xs text-slate-400">No report data yet</p>
        ) : (
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byCategory}>
                <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.3} />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="value" fill="#7C3AED" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Match Status */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
        <h3 className="mb-3 font-display text-sm font-bold text-navy-900 dark:text-white">
          Match Status Breakdown
        </h3>
        {byMatchStatus.length === 0 ? (
          <p className="py-12 text-center text-xs text-slate-400">No match data yet</p>
        ) : (
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={byMatchStatus}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={42}
                  outerRadius={72}
                  paddingAngle={3}
                >
                  {byMatchStatus.map((entry, idx) => (
                    <Cell key={entry.name} fill={PALETTE[idx % PALETTE.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Recovery Outcomes */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
        <h3 className="mb-3 font-display text-sm font-bold text-navy-900 dark:text-white">
          Workflow &amp; Recovery Outcomes
        </h3>
        {recoveryOutcomes.length === 0 ? (
          <p className="py-12 text-center text-xs text-slate-400">No outcome data yet</p>
        ) : (
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={recoveryOutcomes}>
                <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.3} />
                <XAxis dataKey="name" tick={{ fontSize: 9 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="value" fill="#10B981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
