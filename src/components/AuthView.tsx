import { useState, type FormEvent } from 'react';
import { CheckSquare, Database, KeyRound, Lock, ShieldCheck, UserPlus } from 'lucide-react';
import { apiClient, ApiProblemError } from '../api/client';
import type {
  AuthStatusResponse,
  CategoryDto,
  DbCheckResponse,
  LoginResponse,
  ProblemDetails,
  ReviewStatsResponse,
} from '../types/api';
import { ProblemAlert } from './ProblemAlert';

interface AuthViewProps {
  authStatus: AuthStatusResponse;
  categories: CategoryDto[];
  stats: ReviewStatsResponse | null;
  dbCheck: DbCheckResponse | null;
  onAuthenticated: (resp: LoginResponse) => void;
  onAuthStatusChange: () => void;
}

type AuthTab = 'login' | 'register' | 'setup-admin';

export function AuthView({
  authStatus,
  categories,
  stats,
  dbCheck,
  onAuthenticated,
  onAuthStatusChange,
}: AuthViewProps) {
  const [tab, setTab] = useState<AuthTab>(authStatus.hasAdmin ? 'login' : 'setup-admin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);

  const totalOpen = stats?.perCategory.reduce((acc, c) => acc + c.open, 0) ?? 0;
  const totalDone = stats?.perCategory.reduce((acc, c) => acc + c.done, 0) ?? 0;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setProblem(null);
    setLoading(true);

    try {
      if (tab === 'login') {
        const resp = await apiClient.login({ email, password });
        onAuthenticated(resp);
      } else if (tab === 'register') {
        await apiClient.register({ fullName, email, password });
        // Automatically sign in after successful registration
        const loginResp = await apiClient.login({ email, password });
        onAuthStatusChange();
        onAuthenticated(loginResp);
      } else {
        const resp = await apiClient.bootstrapAdmin({ fullName, email, password });
        onAuthStatusChange();
        onAuthenticated(resp);
      }
    } catch (err) {
      if (err instanceof ApiProblemError) {
        setProblem(err.problem);
      } else {
        setProblem({
          title: 'Connection Error',
          status: 500,
          detail: 'Could not reach the authentication service.',
          instance: '/api/auth',
          traceId: 'client',
        });
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-6 lg:px-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <CheckSquare className="h-5 w-5 text-blue-600" aria-hidden="true" />
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">
              TaskLedger
            </span>
          </div>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#workspace-overview" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Overview
            </a>
            <a href="#categories-preview" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Categories
            </a>
            <a href="#database-health" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Database Status
            </a>
          </nav>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setProblem(null);
              }}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              Sign In
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-10 lg:px-8 lg:py-14">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
          {/* Left Column: Real Database Overview & Live Category Summary */}
          <div id="workspace-overview" className="space-y-8 lg:col-span-7">
            <div className="space-y-3">
              <p className="text-xs font-medium text-blue-600">
                Full-Stack Task Management & Review Analytics
              </p>
              <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl [text-wrap:balance]">
                Structured task tracking with role-based permissions and live SQL reporting
              </h1>
              <p className="max-w-2xl text-base leading-relaxed text-slate-600">
                Sign in or create an account to manage tasks, filter by completion and category, post
                threaded comments, track overdue items, and run atomic bulk actions backed by SQLite.
              </p>
            </div>

            {/* Real Metrics Strip from /review/stats */}
            <div className="grid grid-cols-3 divide-x divide-slate-200 rounded-lg border border-slate-200 bg-white">
              <div className="p-5">
                <p className="text-xs font-medium text-slate-500">Open Tasks</p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                  {totalOpen}
                </p>
              </div>
              <div className="p-5">
                <p className="text-xs font-medium text-slate-500">Completed</p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
                  {totalDone}
                </p>
              </div>
              <div className="p-5">
                <p className="text-xs font-medium text-slate-500">Categories</p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                  {categories.length}
                </p>
              </div>
            </div>

            {/* Public Categories Preview (GET /api/categories) */}
            <section id="categories-preview" className="rounded-lg border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Active Workspace Categories
                </h2>
                <span className="text-xs text-slate-500">Public Directory</span>
              </div>
              <div className="divide-y divide-slate-100">
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between px-5 py-3 text-sm"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="h-3 w-3 shrink-0 rounded-[3px]"
                        style={{ backgroundColor: cat.color }}
                        aria-hidden="true"
                      />
                      <span className="font-medium text-slate-800">{cat.name}</span>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-slate-500 tabular-nums">
                      <span>{cat.openCount} open</span>
                      <span aria-hidden="true">·</span>
                      <span>{cat.todoItemsCount} total</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Database Health & Migrations (GET /db-check) */}
            <section
              id="database-health"
              className="rounded-lg border border-slate-200 bg-white px-5 py-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2.5 text-sm">
                  <Database className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <span className="font-medium text-slate-800">
                    {dbCheck?.database ?? 'SQLite (TodoDb)'}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className={dbCheck?.canConnect ? 'font-medium text-emerald-700' : 'font-medium text-red-700'}>
                    {dbCheck?.canConnect ? 'Connected' : 'Unavailable'}
                  </span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="font-mono tabular-nums text-slate-500">
                    {dbCheck?.migrationsApplied.length ?? 0} migrations applied
                  </span>
                </div>
              </div>
            </section>
          </div>

          {/* Right Column: Sign In / Register / Initial Admin Claim */}
          <div className="rounded-lg border border-slate-200 bg-white p-6 lg:col-span-5">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {!authStatus.hasAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setTab('setup-admin');
                    setProblem(null);
                  }}
                  className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    tab === 'setup-admin'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Setup Admin
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setProblem(null);
                }}
                className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  tab === 'login'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('register');
                  setProblem(null);
                }}
                className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  tab === 'register'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Register User
              </button>
            </div>

            <div className="mt-5 space-y-1">
              <h2 className="font-display text-xl font-semibold text-slate-900">
                {tab === 'setup-admin'
                  ? 'Claim Workspace Admin'
                  : tab === 'register'
                    ? 'Create Standard User Account'
                    : 'Sign in to TaskLedger'}
              </h2>
              <p className="text-sm text-slate-500">
                {tab === 'setup-admin'
                  ? 'No Admin exists yet. Create the first Admin account to unlock delete, category creation, and bulk complete-all actions.'
                  : tab === 'register'
                    ? 'Standard User accounts can create, edit, comment on, and complete tasks.'
                    : 'Authenticate with your registered email and password to receive a signed JWT.'}
              </p>
            </div>

            {problem && (
              <div className="mt-4">
                <ProblemAlert problem={problem} onDismiss={() => setProblem(null)} />
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {(tab === 'register' || tab === 'setup-admin') && (
                <div>
                  <label htmlFor="auth-fullname" className="block text-xs font-medium text-slate-700">
                    Full Name
                  </label>
                  <input
                    id="auth-fullname"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={tab === 'setup-admin' ? 'Workspace Admin' : 'Arun Kumar'}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700">
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  maxLength={100}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={tab === 'setup-admin' ? 'admin@company.com' : 'arun@mail.com'}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 whitespace-nowrap"
              >
                {tab === 'setup-admin' ? (
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                ) : tab === 'register' ? (
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {loading
                    ? 'Authenticating...'
                    : tab === 'setup-admin'
                      ? 'Create Admin Account'
                      : tab === 'register'
                        ? 'Create Account & Sign In'
                        : 'Sign In'}
                </span>
              </button>
            </form>

            <div className="mt-6 border-t border-slate-200 pt-4 text-xs text-slate-500">
              <div className="flex items-start gap-2">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <p className="leading-relaxed">
                  Passwords are salted and hashed with scrypt on the server. Session tokens are
                  verified via Bearer JWT claims on every protected API request.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
