import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { apiClient, ApiProblemError } from '../api/client';
import type { CategoryDto, ProblemDetails, TodoDto } from '../types/api';
import { ProblemAlert } from './ProblemAlert';

interface TaskFormModalProps {
  mode: 'create' | 'edit';
  initialTodo?: TodoDto | null;
  categories: CategoryDto[];
  onClose: () => void;
  onSaved: (todo: TodoDto) => void;
}

function toDateInputValue(isoString: string | null): string {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

export function TaskFormModal({
  mode,
  initialTodo,
  categories,
  onClose,
  onSaved,
}: TaskFormModalProps) {
  const [title, setTitle] = useState(initialTodo?.title ?? '');
  const [description, setDescription] = useState(initialTodo?.description ?? '');
  const [dueDate, setDueDate] = useState(toDateInputValue(initialTodo?.dueDate ?? null));
  const [categoryId, setCategoryId] = useState<string>(
    initialTodo?.categoryId != null ? String(initialTodo.categoryId) : '',
  );
  const [isCompleted, setIsCompleted] = useState(initialTodo?.isCompleted ?? false);
  const [updateMethod, setUpdateMethod] = useState<'PUT' | 'PATCH'>('PATCH');
  const [submitting, setSubmitting] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setProblem(null);
    setSubmitting(true);

    const parsedDueDate = dueDate ? `${dueDate}T23:59:59.000Z` : null;
    const parsedCategoryId = categoryId ? Number(categoryId) : null;
    const cleanDescription = description.trim() ? description.trim() : null;

    try {
      let saved: TodoDto;
      if (mode === 'create') {
        saved = await apiClient.createTodo({
          title: title.trim(),
          description: cleanDescription,
          dueDate: parsedDueDate,
          categoryId: parsedCategoryId,
        });
      } else if (initialTodo) {
        if (updateMethod === 'PUT') {
          saved = await apiClient.updateTodo(initialTodo.id, {
            title: title.trim(),
            description: cleanDescription,
            isCompleted,
            dueDate: parsedDueDate,
            categoryId: parsedCategoryId,
          });
        } else {
          const patchPayload: Record<string, unknown> = {};
          if (title.trim() !== initialTodo.title) patchPayload.title = title.trim();
          if (cleanDescription !== initialTodo.description) {
            patchPayload.description = cleanDescription;
          }
          if (isCompleted !== initialTodo.isCompleted) {
            patchPayload.isCompleted = isCompleted;
          }
          if (toDateInputValue(initialTodo.dueDate) !== dueDate) {
            patchPayload.dueDate = parsedDueDate;
          }
          const initialCat = initialTodo.categoryId ?? null;
          if (parsedCategoryId !== initialCat) {
            patchPayload.categoryId = parsedCategoryId;
          }
          saved = await apiClient.patchTodo(initialTodo.id, patchPayload);
        }
      } else {
        throw new Error('Missing task to edit.');
      }

      onSaved(saved);
    } catch (err) {
      if (err instanceof ApiProblemError) {
        setProblem(err.problem);
      } else {
        setProblem({
          title: 'Save Failed',
          status: 500,
          detail: 'Unable to save task changes.',
          instance: '/api/todos',
          traceId: 'client',
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
    >
      <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="task-modal-title" className="font-display text-lg font-semibold text-slate-900">
            {mode === 'create' ? 'Create New Task' : `Edit Task #${initialTodo?.id}`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          {problem && <ProblemAlert problem={problem} onDismiss={() => setProblem(null)} />}

          <div>
            <label htmlFor="todo-title" className="block text-xs font-medium text-slate-700">
              Title
            </label>
            <input
              id="todo-title"
              type="text"
              required
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Implement global exception middleware"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label htmlFor="todo-description" className="block text-xs font-medium text-slate-700">
              Description (optional)
            </label>
            <textarea
              id="todo-description"
              rows={3}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add acceptance notes or details (max 500 characters)"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="todo-category" className="block text-xs font-medium text-slate-700">
                Category
              </label>
              <select
                id="todo-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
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
              <label htmlFor="todo-due" className="block text-xs font-medium text-slate-700">
                Due Date
              </label>
              <input
                id="todo-due"
                type="date"
                min="2020-01-01"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          {mode === 'edit' && (
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-3">
              <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isCompleted}
                  onChange={(e) => setIsCompleted(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                <span>Mark as completed</span>
              </label>

              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setUpdateMethod('PATCH')}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                    updateMethod === 'PATCH'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Partial PATCH
                </button>
                <button
                  type="button"
                  onClick={() => setUpdateMethod('PUT')}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                    updateMethod === 'PUT'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Full PUT
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              {submitting ? 'Saving...' : mode === 'create' ? 'Create Task' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
