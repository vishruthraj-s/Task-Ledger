import { useEffect, useState, type FormEvent } from 'react';
import { Calendar, CheckCircle2, Circle, MessageSquare, Pencil, Send, Trash2, X } from 'lucide-react';
import { apiClient, ApiProblemError } from '../api/client';
import type { CategoryDto, ProblemDetails, TodoDetailDto, TodoDto, UserRole } from '../types/api';
import { ProblemAlert } from './ProblemAlert';

interface TaskDetailDrawerProps {
  todoId: number;
  userRole: UserRole;
  categories: CategoryDto[];
  onClose: () => void;
  onEdit: (todo: TodoDto) => void;
  onChanged: () => void;
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function TaskDetailDrawer({
  todoId,
  userRole,
  categories,
  onClose,
  onEdit,
  onChanged,
}: TaskDetailDrawerProps) {
  const [detail, setDetail] = useState<TodoDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);

  async function loadDetail() {
    setLoading(true);
    setProblem(null);
    try {
      const data = await apiClient.getTodoById(todoId);
      setDetail(data);
    } catch (err) {
      if (err instanceof ApiProblemError) {
        setProblem(err.problem);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDetail();
  }, [todoId]);

  async function handleToggleStatus() {
    if (!detail) return;
    setProblem(null);
    try {
      await apiClient.patchTodo(detail.id, { isCompleted: !detail.isCompleted });
      await loadDetail();
      onChanged();
    } catch (err) {
      if (err instanceof ApiProblemError) setProblem(err.problem);
    }
  }

  async function handleCategoryQuickPatch(newCategoryId: string) {
    if (!detail) return;
    setProblem(null);
    try {
      await apiClient.patchTodo(detail.id, {
        categoryId: newCategoryId ? Number(newCategoryId) : null,
      });
      await loadDetail();
      onChanged();
    } catch (err) {
      if (err instanceof ApiProblemError) setProblem(err.problem);
    }
  }

  async function handleAddComment(e: FormEvent) {
    e.preventDefault();
    if (!detail || !commentText.trim()) return;
    setPostingComment(true);
    setProblem(null);
    try {
      await apiClient.addComment(detail.id, commentText.trim());
      setCommentText('');
      await loadDetail();
      onChanged();
    } catch (err) {
      if (err instanceof ApiProblemError) setProblem(err.problem);
    } finally {
      setPostingComment(false);
    }
  }

  async function handleDelete() {
    if (!detail) return;
    setProblem(null);
    try {
      await apiClient.deleteTodo(detail.id);
      onChanged();
      onClose();
    } catch (err) {
      if (err instanceof ApiProblemError) setProblem(err.problem);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35"
      role="dialog"
      aria-modal="true"
      aria-label="Task Details"
    >
      <div className="flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
            <span>Task #{todoId}</span>
            {detail && (
              <>
                <span aria-hidden="true">·</span>
                <span className={detail.isCompleted ? 'text-emerald-700 font-medium' : 'text-slate-700 font-medium'}>
                  {detail.isCompleted ? 'Completed' : 'Open'}
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            {detail && (
              <button
                type="button"
                onClick={() =>
                  onEdit({
                    ...detail,
                    description: detail.description === 'No description' ? null : detail.description,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Edit</span>
              </button>
            )}
            {detail && userRole === 'Admin' && (
              <button
                type="button"
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Delete</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              aria-label="Close detail drawer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
          {problem && <ProblemAlert problem={problem} onDismiss={() => setProblem(null)} />}

          {loading ? (
            <div className="space-y-4">
              <div className="h-6 w-2/3 animate-pulse rounded bg-slate-200" />
              <div className="h-16 w-full animate-pulse rounded bg-slate-100" />
              <div className="h-32 w-full animate-pulse rounded bg-slate-100" />
            </div>
          ) : detail ? (
            <>
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={handleToggleStatus}
                    className="mt-1 shrink-0 text-slate-500 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                    aria-label={detail.isCompleted ? 'Mark open' : 'Mark completed'}
                  >
                    {detail.isCompleted ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    ) : (
                      <Circle className="h-5 w-5" />
                    )}
                  </button>
                  <div className="min-w-0 space-y-1.5">
                    <h3
                      className={`font-display text-xl font-semibold ${
                        detail.isCompleted ? 'line-through text-slate-400' : 'text-slate-900'
                      }`}
                    >
                      {detail.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        <span
                          className={
                            detail.isOverdue
                              ? 'font-medium text-red-700'
                              : detail.dueLabel === 'Due today'
                                ? 'font-medium text-amber-700'
                                : ''
                          }
                        >
                          {detail.dueLabel}
                        </span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Created {formatDateTime(detail.createdAt)}</span>
                    </div>
                  </div>
                </div>

                <p className="rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm leading-relaxed text-slate-700">
                  {detail.description}
                </p>
              </div>

              {/* Quick Partial Update Controls */}
              <div className="grid grid-cols-1 gap-4 border-y border-slate-200 py-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="drawer-category"
                    className="block text-xs font-medium text-slate-500"
                  >
                    Category (Partial PATCH)
                  </label>
                  <select
                    id="drawer-category"
                    value={detail.categoryId != null ? String(detail.categoryId) : ''}
                    onChange={(e) => void handleCategoryQuickPatch(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">Uncategorized</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={String(cat.id)}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <p className="text-xs font-medium text-slate-500">Thread Participation</p>
                  <p className="mt-2 font-mono text-sm tabular-nums text-slate-900">
                    {detail.commentCount} comments · {detail.authorCount} distinct authors
                  </p>
                </div>
              </div>

              {/* Comment Thread */}
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900">
                    <MessageSquare className="h-4 w-4 text-slate-500" aria-hidden="true" />
                    <span>Comments ({detail.comments.length})</span>
                  </h4>
                </div>

                {detail.comments.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    No comments yet. Add a note below to start the thread.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {detail.comments.map((c) => (
                      <div key={c.id} className="px-4 py-3 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-900">{c.author}</span>
                          <span className="font-mono text-[11px] tabular-nums text-slate-400">
                            {formatDateTime(c.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-700 leading-relaxed">{c.text}</p>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleAddComment} className="flex gap-2">
                  <input
                    type="text"
                    required
                    maxLength={300}
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Write a comment (max 300 characters)..."
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  <button
                    type="submit"
                    disabled={postingComment || !commentText.trim()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Post</span>
                  </button>
                </form>
              </section>
            </>
          ) : (
            <p className="text-sm text-slate-500">Task details could not be loaded.</p>
          )}
        </div>
      </div>
    </div>
  );
}
