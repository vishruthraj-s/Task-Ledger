import { useEffect, useState } from 'react';
import { BarChart3, Database, RefreshCw } from 'lucide-react';
import { apiClient, ApiProblemError } from '../api/client';
import type { DbCheckResponse, ProblemDetails, ReviewStatsResponse } from '../types/api';
import { ProblemAlert } from './ProblemAlert';

interface StatsViewProps {
  onSelectTodo: (id: number) => void;
}

export function StatsView({ onSelectTodo }: StatsViewProps) {
  const [stats, setStats] = useState<ReviewStatsResponse | null>(null);
  const [dbCheck, setDbCheck] = useState<DbCheckResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);

  async function loadAll() {
    setLoading(true);
    setProblem(null);
    try {
      const [statsRes, dbRes] = await Promise.all([
        apiClient.getReviewStats(),
        apiClient.checkDb(),
      ]);
      setStats(statsRes);
      setDbCheck(dbRes);
    } catch (err) {
      if (err instanceof ApiProblemError) setProblem(err.problem);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  if (loading && !stats) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-lg bg-slate-200" />
        <div className="h-56 animate-pulse rounded-lg bg-slate-100" />
      </div>
    );
  }

  const totalOpen = stats?.perCategory.reduce((acc, row) => acc + row.open, 0) ?? 0;
  const totalDone = stats?.perCategory.reduce((acc, row) => acc + row.done, 0) ?? 0;

  return (
    <div className="space-y-6">
      {problem && <ProblemAlert problem={problem} onDismiss={() => setProblem(null)} />}

      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-600">
          Live SQL aggregations from <span className="font-mono text-xs text-slate-800">/review/stats</span>{' '}
          and connectivity from <span className="font-mono text-xs text-slate-800">/db-check</span>.
        </p>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Refresh Stats</span>
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Categorized Open Tasks</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {totalOpen}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Categorized Done Tasks</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
            {totalDone}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Empty Categories</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {stats?.emptyCategories.length ?? 0}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Per-Category Open vs Done Table */}
        <section className="rounded-lg border border-slate-200 bg-white lg:col-span-7 overflow-hidden">
          <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
            <BarChart3 className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Open vs Done per Category
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Open</th>
                  <th className="px-4 py-3 text-right">Done</th>
                  <th className="px-5 py-3">Completion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stats?.perCategory.map((row) => {
                  const total = row.open + row.done;
                  const pct = total > 0 ? Math.round((row.done / total) * 100) : 0;
                  return (
                    <tr key={row.name} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-medium text-slate-900">{row.name}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                        {row.open}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
                        {row.done}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full bg-blue-600"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="w-10 text-right font-mono text-xs tabular-nums text-slate-500">
                            {pct}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Top 3 Most Commented + Empty Categories + DB Migrations */}
        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Top 3 Most Commented Tasks
              </h2>
            </div>
            <div className="divide-y divide-slate-100">
              {stats?.mostCommented.length === 0 ? (
                <p className="px-5 py-4 text-sm text-slate-500">No comments recorded yet.</p>
              ) : (
                stats?.mostCommented.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTodo(item.id)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-3 text-left text-sm hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0">
                      <span className="mr-2 font-mono text-xs text-slate-400">#{item.id}</span>
                      <span className="font-medium text-slate-900 truncate">{item.title}</span>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-blue-700 whitespace-nowrap">
                      {item.comments} comments
                    </span>
                  </button>
                ))
              )}
            </div>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Empty Categories
            </h3>
            {stats && stats.emptyCategories.length > 0 ? (
              <p className="text-sm text-slate-700">{stats.emptyCategories.join(', ')}</p>
            ) : (
              <p className="text-sm text-slate-500">All categories currently have tasks assigned.</p>
            )}
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900">
                <Database className="h-4 w-4 text-slate-500" aria-hidden="true" />
                <span>Database Connectivity & Schema</span>
              </h3>
              <span
                className={`text-xs font-medium ${
                  dbCheck?.canConnect ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {dbCheck?.canConnect ? 'Connected' : 'Disconnected'}
              </span>
            </div>
            <ul className="space-y-1 font-mono text-xs text-slate-600">
              {dbCheck?.migrationsApplied.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
