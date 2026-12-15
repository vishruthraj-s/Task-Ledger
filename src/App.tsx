import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  BarChart3,
  CheckCheck,
  CheckCircle2,
  CheckSquare,
  Circle,
  FolderKanban,
  ListTodo,
  LogOut,
  Menu,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiClient, ApiProblemError } from './api/client';
import { AuthView } from './components/AuthView';
import { CategoriesView } from './components/CategoriesView';
import { ProblemAlert } from './components/ProblemAlert';
import { StatsView } from './components/StatsView';
import { TaskDetailDrawer } from './components/TaskDetailDrawer';
import { TaskFormModal } from './components/TaskFormModal';
import type {
  AuthStatusResponse,
  CategoryDto,
  DbCheckResponse,
  LoginResponse,
  MeResponse,
  ProblemDetails,
  ReviewStatsResponse,
  TodoDto,
} from './types/api';

type WorkspaceView = 'tasks' | 'overdue' | 'categories' | 'stats';
type StatusFilter = 'all' | 'open' | 'done';

function formatShortDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function App() {
  // Auth & Public Bootstrap State (token kept strictly in React/client memory)
  const [user, setUser] = useState<MeResponse | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse>({
    hasAdmin: true,
    userCount: 0,
  });
  const [publicCategories, setPublicCategories] = useState<CategoryDto[]>([]);
  const [publicStats, setPublicStats] = useState<ReviewStatsResponse | null>(null);
  const [dbCheck, setDbCheck] = useState<DbCheckResponse | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);

  // Workspace Navigation & Mobile Drawer
  const [activeView, setActiveView] = useState<WorkspaceView>('tasks');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Todo Query State
  const [todos, setTodos] = useState<TodoDto[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [overdueTodos, setOverdueTodos] = useState<TodoDto[]>([]);
  const [todosLoading, setTodosLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<number | undefined>(undefined);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sortBy, setSortBy] = useState<'id' | 'title' | 'created'>('id');
  const [descending, setDescending] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Admin Bulk Action State
  const [bulkCategoryId, setBulkCategoryId] = useState<string>('');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);

  // Modals / Drawers
  const [modalState, setModalState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    todo: TodoDto | null;
  }>({ open: false, mode: 'create', todo: null });
  const [detailTodoId, setDetailTodoId] = useState<number | null>(null);

  const loadPublicBootstrap = useCallback(async () => {
    try {
      const [statusRes, catRes, statsRes, dbRes] = await Promise.all([
        apiClient.getAuthStatus(),
        apiClient.getCategories(),
        apiClient.getReviewStats(),
        apiClient.checkDb(),
      ]);
      setAuthStatus(statusRes);
      setPublicCategories(catRes);
      setPublicStats(statsRes);
      setDbCheck(dbRes);
      if (catRes.length > 0 && !bulkCategoryId) {
        setBulkCategoryId(String(catRes[0].id));
      }
    } catch {
      // Handled by UI state if unreachable
    } finally {
      setBootstrapping(false);
    }
  }, [bulkCategoryId]);

  useEffect(() => {
    apiClient.setUnauthorizedHandler(() => {
      apiClient.setToken(null);
      setUser(null);
      setDetailTodoId(null);
      setModalState({ open: false, mode: 'create', todo: null });
    });
    void loadPublicBootstrap();
    return () => {
      apiClient.setUnauthorizedHandler(null);
    };
  }, [loadPublicBootstrap]);

  // Debounce live search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 200);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadWorkspaceData = useCallback(async () => {
    if (!user) return;
    setTodosLoading(true);
    setProblem(null);

    try {
      const isCompleted =
        statusFilter === 'all' ? undefined : statusFilter === 'done' ? true : false;

      const [todosRes, overdueRes, catsRes] = await Promise.all([
        apiClient.getTodos({
          isCompleted,
          categoryId: categoryFilter,
          search: debouncedSearch || undefined,
          sortBy,
          descending,
          page,
          pageSize,
        }),
        apiClient.getOverdueTodos(),
        apiClient.getCategories(),
      ]);

      setTodos(todosRes.items);
      setTotalCount(todosRes.totalCount);
      setOverdueTodos(overdueRes);
      setPublicCategories(catsRes);
    } catch (err) {
      if (err instanceof ApiProblemError) {
        setProblem(err.problem);
      }
    } finally {
      setTodosLoading(false);
    }
  }, [user, statusFilter, categoryFilter, debouncedSearch, sortBy, descending, page, pageSize]);

  useEffect(() => {
    if (user) {
      void loadWorkspaceData();
    }
  }, [user, loadWorkspaceData]);

  function handleAuthenticated(resp: LoginResponse) {
    apiClient.setToken(resp.token);
    setUser({
      id: resp.user.id,
      email: resp.user.email,
      name: resp.user.fullName,
      role: resp.user.role,
    });
    setActiveView('tasks');
    setProblem(null);
    setActionMessage(null);
  }

  function handleSignOut() {
    apiClient.setToken(null);
    setUser(null);
    setTodos([]);
    setOverdueTodos([]);
    setDetailTodoId(null);
    setModalState({ open: false, mode: 'create', todo: null });
    void loadPublicBootstrap();
  }

  async function handleToggleStatus(todo: TodoDto) {
    setProblem(null);
    setActionMessage(null);
    try {
      await apiClient.setTodoStatus(todo.id, !todo.isCompleted);
      await loadWorkspaceData();
    } catch (err) {
      if (err instanceof ApiProblemError) setProblem(err.problem);
    }
  }

  async function handleDeleteTodo(todoId: number) {
    setProblem(null);
    setActionMessage(null);
    try {
      await apiClient.deleteTodo(todoId);
      setActionMessage(`Deleted task #${todoId}.`);
      await loadWorkspaceData();
    } catch (err) {
      if (err instanceof ApiProblemError) setProblem(err.problem);
    }
  }

  async function handleClearCompleted() {
    setProblem(null);
    setActionMessage(null);
    setBulkBusy(true);
    try {
      const res = await apiClient.deleteCompletedTodos();
      setActionMessage(
        `Removed ${res.deletedCount} completed task${res.deletedCount === 1 ? '' : 's'}.`,
      );
      setPage(1);
      await loadWorkspaceData();
    } catch (err) {
      if (err instanceof ApiProblemError) setProblem(err.problem);
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleCompleteAllInCategory() {
    if (!bulkCategoryId) return;
    setProblem(null);
    setActionMessage(null);
    setBulkBusy(true);
    try {
      const res = await apiClient.completeAllInCategory(Number(bulkCategoryId));
      setActionMessage(
        `Marked ${res.completedCount} open task${res.completedCount === 1 ? '' : 's'} completed in bulk transaction.`,
      );
      await loadWorkspaceData();
    } catch (err) {
      if (err instanceof ApiProblemError) setProblem(err.problem);
    } finally {
      setBulkBusy(false);
    }
  }

  if (bootstrapping) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-sm text-slate-500">
        Loading workspace...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthView
        authStatus={authStatus}
        categories={publicCategories}
        stats={publicStats}
        dbCheck={dbCheck}
        onAuthenticated={handleAuthenticated}
        onAuthStatusChange={() => void loadPublicBootstrap()}
      />
    );
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const startIndex = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIndex = Math.min(totalCount, page * pageSize);

  const viewTitle =
    activeView === 'tasks'
      ? 'All Tasks'
      : activeView === 'overdue'
        ? 'Overdue Tasks'
        : activeView === 'categories'
          ? 'Categories'
          : 'Review Stats';

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar (256px) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-150 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-6">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <CheckSquare className="h-5 w-5 text-blue-600" aria-hidden="true" />
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">
              TaskLedger
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-4 py-5" aria-label="Workspace navigation">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => {
                setActiveView('tasks');
                setCategoryFilter(undefined);
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                activeView === 'tasks' && categoryFilter === undefined
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <ListTodo className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>All Tasks</span>
              </span>
              <span className="font-mono text-xs tabular-nums text-slate-500">{totalCount}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveView('overdue');
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                activeView === 'overdue'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Overdue</span>
              </span>
              <span
                className={`font-mono text-xs tabular-nums ${
                  overdueTodos.length > 0 ? 'font-semibold text-red-700' : 'text-slate-500'
                }`}
              >
                {overdueTodos.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveView('categories');
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                activeView === 'categories'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <FolderKanban className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Categories</span>
              </span>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {publicCategories.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveView('stats');
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                activeView === 'stats'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <BarChart3 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Review Stats</span>
              </span>
            </button>
          </div>

          <div className="border-t border-slate-200 pt-5">
            <p className="px-3 text-xs font-medium text-slate-500">Filter by Category</p>
            <div className="mt-2 space-y-1">
              {publicCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setActiveView('tasks');
                    setCategoryFilter(cat.id);
                    setPage(1);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-sm transition-colors whitespace-nowrap ${
                    activeView === 'tasks' && categoryFilter === cat.id
                      ? 'bg-blue-50 font-medium text-blue-700'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                      style={{ backgroundColor: cat.color }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{cat.name}</span>
                  </span>
                  <span className="font-mono text-xs tabular-nums text-slate-400">
                    {cat.openCount}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </nav>

        {/* Signed-in Account Footer */}
        <div className="border-t border-slate-200 p-4 space-y-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-slate-900">{user.name}</p>
            <p className="truncate text-xs text-slate-500">
              {user.email} · <span className="font-medium text-slate-700">{user.role}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header Bar: 3-Zone Contract */}
        <header className="flex h-16 items-center justify-between gap-8 border-b border-slate-200 bg-white px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="font-display text-lg font-semibold text-slate-900 whitespace-nowrap shrink-0">
              {viewTitle}
            </h1>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => {
                setActiveView('tasks');
                setStatusFilter('all');
                setPage(1);
              }}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                activeView === 'tasks' && statusFilter === 'all' ? 'text-slate-900 underline underline-offset-8' : ''
              }`}
            >
              Tasks
            </button>
            <button
              type="button"
              onClick={() => setActiveView('overdue')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                activeView === 'overdue' ? 'text-slate-900 underline underline-offset-8' : ''
              }`}
            >
              Overdue
            </button>
            <button
              type="button"
              onClick={() => setActiveView('categories')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                activeView === 'categories' ? 'text-slate-900 underline underline-offset-8' : ''
              }`}
            >
              Categories
            </button>
            <button
              type="button"
              onClick={() => setActiveView('stats')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                activeView === 'stats' ? 'text-slate-900 underline underline-offset-8' : ''
              }`}
            >
              Stats
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setModalState({ open: true, mode: 'create', todo: null })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Task</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-6 lg:px-8 space-y-6">
          {problem && <ProblemAlert problem={problem} onDismiss={() => setProblem(null)} />}

          {actionMessage && (
            <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
              <span>{actionMessage}</span>
              <button
                type="button"
                onClick={() => setActionMessage(null)}
                className="rounded p-1 text-emerald-700 hover:bg-emerald-100"
                aria-label="Dismiss notice"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {activeView === 'tasks' && (
            <div className="space-y-4">
              {/* Filter, Search & Sort Controls Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5">
                <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
                  <div className="relative flex-1 min-w-[200px] max-w-xs">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="Search title or description..."
                      className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  {/* Segmented Status Filter */}
                  <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                    {(['all', 'open', 'done'] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => {
                          setStatusFilter(status);
                          setPage(1);
                        }}
                        className={`rounded-md px-3 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                          statusFilter === status
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>

                  <select
                    aria-label="Filter by category"
                    value={categoryFilter != null ? String(categoryFilter) : ''}
                    onChange={(e) => {
                      setCategoryFilter(e.target.value ? Number(e.target.value) : undefined);
                      setPage(1);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">All Categories</option>
                    {publicCategories.map((cat) => (
                      <option key={cat.id} value={String(cat.id)}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    aria-label="Sort field"
                    value={sortBy}
                    onChange={(e) => {
                      setSortBy(e.target.value as 'id' | 'title' | 'created');
                      setPage(1);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="id">Sort: ID</option>
                    <option value="title">Sort: Title</option>
                    <option value="created">Sort: Created</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => {
                      setDescending((prev) => !prev);
                      setPage(1);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{descending ? 'Desc' : 'Asc'}</span>
                  </button>

                  <select
                    aria-label="Page size"
                    value={String(pageSize)}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 tabular-nums focus:border-blue-600 focus:outline-none"
                  >
                    <option value="5">5 / page</option>
                    <option value="10">10 / page</option>
                    <option value="20">20 / page</option>
                  </select>
                </div>
              </div>

              {/* Admin Bulk Action Strip */}
              {user.role === 'Admin' && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-medium text-slate-600">Admin Bulk Actions:</span>
                    <select
                      aria-label="Select category for bulk completion"
                      value={bulkCategoryId}
                      onChange={(e) => setBulkCategoryId(e.target.value)}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800"
                    >
                      {publicCategories.map((cat) => (
                        <option key={cat.id} value={String(cat.id)}>
                          {cat.name} ({cat.openCount} open)
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={bulkBusy || !bulkCategoryId}
                      onClick={() => void handleCompleteAllInCategory()}
                      className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 font-medium text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
                    >
                      <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Complete All in Category</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => void handleClearCompleted()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-1.5 font-medium text-red-700 hover:bg-red-50 disabled:opacity-60 whitespace-nowrap"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Clear Completed</span>
                  </button>
                </div>
              )}

              {/* Task Table */}
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                {todosLoading && todos.length === 0 ? (
                  <div className="divide-y divide-slate-100">
                    {Array.from({ length: 5 }).map((_, idx) => (
                      <div key={idx} className="flex items-center gap-4 px-5 py-3.5">
                        <div className="h-4 w-4 animate-pulse rounded-full bg-slate-200" />
                        <div className="h-4 w-1/3 animate-pulse rounded bg-slate-200" />
                        <div className="ml-auto h-4 w-24 animate-pulse rounded bg-slate-100" />
                      </div>
                    ))}
                  </div>
                ) : todos.length === 0 ? (
                  <div className="px-6 py-12 text-center space-y-3">
                    <p className="text-sm font-medium text-slate-900">
                      No tasks match your current filters
                    </p>
                    <p className="text-xs text-slate-500">
                      Try clearing your search or create a new task to get started.
                    </p>
                    <div className="flex items-center justify-center gap-3 pt-2">
                      {(searchInput || statusFilter !== 'all' || categoryFilter !== undefined) && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchInput('');
                            setStatusFilter('all');
                            setCategoryFilter(undefined);
                            setPage(1);
                          }}
                          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                        >
                          Reset Filters
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setModalState({ open: true, mode: 'create', todo: null })}
                        className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
                      >
                        Create New Task
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {todos.map((todo) => {
                      const dueText = formatShortDate(todo.dueDate);
                      return (
                        <div
                          key={todo.id}
                          className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 hover:bg-slate-50/80 transition-colors"
                        >
                          <div className="flex min-w-0 flex-1 items-start gap-3.5">
                            <button
                              type="button"
                              onClick={() => void handleToggleStatus(todo)}
                              className="mt-0.5 shrink-0 text-slate-400 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                              aria-label={
                                todo.isCompleted
                                  ? `Mark "${todo.title}" open`
                                  : `Mark "${todo.title}" completed`
                              }
                            >
                              {todo.isCompleted ? (
                                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                              ) : (
                                <Circle className="h-5 w-5" />
                              )}
                            </button>

                            <div className="min-w-0 flex-1 space-y-0.5">
                              <button
                                type="button"
                                onClick={() => setDetailTodoId(todo.id)}
                                className="block max-w-full text-left focus-visible:outline-none"
                              >
                                <span className="mr-2 font-mono text-xs tabular-nums text-slate-400">
                                  #{todo.id}
                                </span>
                                <span
                                  className={`text-sm font-medium hover:text-blue-700 ${
                                    todo.isCompleted
                                      ? 'line-through text-slate-400'
                                      : 'text-slate-900'
                                  }`}
                                >
                                  {todo.title}
                                </span>
                              </button>

                              {todo.description && (
                                <p className="truncate text-xs text-slate-500">
                                  {todo.description}
                                </p>
                              )}

                              {/* Zero-pill clean unboxed metadata */}
                              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-slate-500 tabular-nums">
                                <span>{todo.categoryName ?? 'Uncategorized'}</span>
                                <span aria-hidden="true">·</span>
                                <span>{dueText ? `Due ${dueText}` : 'No due date'}</span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {todo.commentCount} comment{todo.commentCount === 1 ? '' : 's'}
                                </span>
                                {todo.isOverdue && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-medium text-red-700">Overdue</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setDetailTodoId(todo.id)}
                              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                            >
                              Details
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setModalState({ open: true, mode: 'edit', todo })
                              }
                              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                            >
                              Edit
                            </button>
                            {user.role === 'Admin' && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteTodo(todo.id)}
                                className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap"
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Pagination Footer driven by X-Total-Count */}
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 bg-slate-50/70 px-5 py-3 text-xs text-slate-600">
                  <span className="font-mono tabular-nums">
                    Showing {startIndex}–{endIndex} of {totalCount} (X-Total-Count)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="rounded-md border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                    >
                      Previous
                    </button>
                    <span className="font-mono tabular-nums text-slate-700">
                      Page {page} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="rounded-md border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeView === 'overdue' && (
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Overdue Tasks ({overdueTodos.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Open tasks with a due date earlier than the current UTC timestamp.
                  </p>
                </div>
              </div>

              {overdueTodos.length === 0 ? (
                <div className="px-6 py-10 text-center text-sm text-slate-500">
                  All tasks are on schedule. Nothing is overdue right now.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {overdueTodos.map((todo) => (
                    <div
                      key={todo.id}
                      className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 hover:bg-slate-50/70"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <button
                          type="button"
                          onClick={() => setDetailTodoId(todo.id)}
                          className="text-left text-sm font-medium text-slate-900 hover:text-blue-700"
                        >
                          <span className="mr-2 font-mono text-xs text-slate-400">#{todo.id}</span>
                          <span>{todo.title}</span>
                        </button>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                          <span>{todo.categoryName ?? 'Uncategorized'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-red-700">
                            Due {formatShortDate(todo.dueDate)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{todo.commentCount} comments</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleToggleStatus(todo)}
                          className="rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 whitespace-nowrap"
                        >
                          Mark Completed
                        </button>
                        <button
                          type="button"
                          onClick={() => setDetailTodoId(todo.id)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                        >
                          Inspect
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeView === 'categories' && (
            <CategoriesView
              categories={publicCategories}
              userRole={user.role}
              onRefresh={loadWorkspaceData}
              onFilterByCategory={(catId) => {
                setCategoryFilter(catId);
                setActiveView('tasks');
                setPage(1);
              }}
            />
          )}

          {activeView === 'stats' && (
            <StatsView onSelectTodo={(id) => setDetailTodoId(id)} />
          )}
        </main>
      </div>

      {/* Create / Edit Modal */}
      {modalState.open && (
        <TaskFormModal
          mode={modalState.mode}
          initialTodo={modalState.todo}
          categories={publicCategories}
          onClose={() => setModalState({ open: false, mode: 'create', todo: null })}
          onSaved={() => {
            setModalState({ open: false, mode: 'create', todo: null });
            void loadWorkspaceData();
          }}
        />
      )}

      {/* Task Detail & Comments Drawer */}
      {detailTodoId !== null && (
        <TaskDetailDrawer
          todoId={detailTodoId}
          userRole={user.role}
          categories={publicCategories}
          onClose={() => setDetailTodoId(null)}
          onEdit={(todo) => {
            setDetailTodoId(null);
            setModalState({ open: true, mode: 'edit', todo });
          }}
          onChanged={() => void loadWorkspaceData()}
        />
      )}
    </div>
  );
}
