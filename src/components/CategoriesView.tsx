import { useState, type FormEvent } from 'react';
import { CheckCheck, FolderPlus, ShieldAlert } from 'lucide-react';
import { apiClient, ApiProblemError } from '../api/client';
import type { CategoryDetailDto, CategoryDto, ProblemDetails, UserRole } from '../types/api';
import { ProblemAlert } from './ProblemAlert';

interface CategoriesViewProps {
  categories: CategoryDto[];
  userRole: UserRole;
  onRefresh: () => Promise<void>;
  onFilterByCategory: (categoryId: number) => void;
}

const PRESET_COLORS = ['#2563eb', '#16a34a', '#f59e0b', '#dc2626', '#7c3aed', '#0f766e'];

export function CategoriesView({
  categories,
  userRole,
  onRefresh,
  onFilterByCategory,
}: CategoriesViewProps) {
  const [selectedDetail, setSelectedDetail] = useState<CategoryDetailDto | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [name, setName] = useState('');
  const [color, setColor] = useState('#2563eb');
  const [creating, setCreating] = useState(false);
  const [bulkBusyId, setBulkBusyId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);

  async function loadCategoryDetail(id: number) {
    setDetailLoading(true);
    setProblem(null);
    try {
      const detail = await apiClient.getCategoryById(id);
      setSelectedDetail(detail);
    } catch (err) {
      if (err instanceof ApiProblemError) setProblem(err.problem);
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleCreateCategory(e: FormEvent) {
    e.preventDefault();
    setProblem(null);
    setFeedback(null);
    setCreating(true);
    try {
      const created = await apiClient.createCategory({ name: name.trim(), color });
      setName('');
      await onRefresh();
      setFeedback(`Category "${created.name}" created.`);
    } catch (err) {
      if (err instanceof ApiProblemError) setProblem(err.problem);
    } finally {
      setCreating(false);
    }
  }

  async function handleCompleteAll(categoryId: number) {
    setProblem(null);
    setFeedback(null);
    setBulkBusyId(categoryId);
    try {
      const res = await apiClient.completeAllInCategory(categoryId);
      await onRefresh();
      if (selectedDetail?.id === categoryId) {
        await loadCategoryDetail(categoryId);
      }
      setFeedback(
        `Completed ${res.completedCount} open task${res.completedCount === 1 ? '' : 's'} with system audit comments.`,
      );
    } catch (err) {
      if (err instanceof ApiProblemError) setProblem(err.problem);
    } finally {
      setBulkBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {problem && <ProblemAlert problem={problem} onDismiss={() => setProblem(null)} />}

      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {feedback}
        </div>
      )}

      {userRole !== 'Admin' && (
        <div className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          <p>
            You are signed in with the <span className="font-medium text-slate-900">User</span> role.
            Viewing categories and inspecting tasks is permitted; creating categories and running
            bulk Complete All actions require the <span className="font-medium text-slate-900">Admin</span> role.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Category Directory Table */}
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-7 overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Categories ({categories.length})
            </h2>
            <span className="text-xs text-slate-500">Click any row to inspect linked tasks</span>
          </div>

          <div className="divide-y divide-slate-100">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className={`flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 transition-colors ${
                  selectedDetail?.id === cat.id ? 'bg-blue-50/50' : 'hover:bg-slate-50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => void loadCategoryDetail(cat.id)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none"
                >
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-[3px]"
                    style={{ backgroundColor: cat.color }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 truncate">{cat.name}</p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {cat.openCount} open · {cat.todoItemsCount} total · {cat.color}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onFilterByCategory(cat.id)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    Filter Tasks
                  </button>
                  {userRole === 'Admin' && cat.openCount > 0 && (
                    <button
                      type="button"
                      disabled={bulkBusyId === cat.id}
                      onClick={() => void handleCompleteAll(cat.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
                    >
                      <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{bulkBusyId === cat.id ? 'Running...' : 'Complete All'}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Selected Category Detail + Admin Create Category Form */}
        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              {selectedDetail ? `${selectedDetail.name} — Task Breakdown` : 'Category Inspector'}
            </h3>
            {detailLoading ? (
              <div className="mt-4 space-y-2">
                <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200" />
                <div className="h-4 w-1/2 animate-pulse rounded bg-slate-100" />
              </div>
            ) : selectedDetail ? (
              <div className="mt-4 space-y-3">
                <p className="text-xs text-slate-500 tabular-nums">
                  {selectedDetail.openCount} open out of {selectedDetail.todoItemsCount} assigned tasks
                </p>
                {selectedDetail.todoItems.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    No tasks are currently assigned to this category.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {selectedDetail.todoItems.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
                      >
                        <span
                          className={
                            item.isCompleted ? 'line-through text-slate-400' : 'text-slate-800'
                          }
                        >
                          {item.title}
                        </span>
                        <span
                          className={`text-xs font-medium whitespace-nowrap ${
                            item.isCompleted ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {item.isCompleted ? 'Done' : 'Open'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <p className="mt-2 text-sm text-slate-500">
                Select a category from the list to inspect its task breakdown.
              </p>
            )}
          </section>

          {userRole === 'Admin' && (
            <section className="rounded-lg border border-slate-200 bg-white p-5">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Create Category (Admin)
              </h3>
              <form onSubmit={handleCreateCategory} className="mt-4 space-y-4">
                <div>
                  <label htmlFor="cat-name" className="block text-xs font-medium text-slate-700">
                    Category Name
                  </label>
                  <input
                    id="cat-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={50}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Architecture"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div>
                  <label htmlFor="cat-color" className="block text-xs font-medium text-slate-700">
                    Hex Color
                  </label>
                  <div className="mt-1.5 flex items-center gap-3">
                    <input
                      id="cat-color"
                      type="text"
                      required
                      pattern="^#[0-9A-Fa-f]{6}$"
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      className="w-28 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                    <div className="flex items-center gap-1.5">
                      {PRESET_COLORS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setColor(preset)}
                          className={`h-6 w-6 rounded border transition-transform ${
                            color.toLowerCase() === preset
                              ? 'scale-110 border-slate-900 ring-2 ring-slate-900/20'
                              : 'border-slate-200'
                          }`}
                          style={{ backgroundColor: preset }}
                          aria-label={`Select color ${preset}`}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
                >
                  <FolderPlus className="h-4 w-4" aria-hidden="true" />
                  <span>{creating ? 'Creating...' : 'Add Category'}</span>
                </button>
              </form>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
