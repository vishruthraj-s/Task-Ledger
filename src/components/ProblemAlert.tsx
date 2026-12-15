import { AlertCircle, X } from 'lucide-react';
import type { ProblemDetails } from '../types/api';

interface ProblemAlertProps {
  problem: ProblemDetails | null;
  onDismiss?: () => void;
}

export function ProblemAlert({ problem, onDismiss }: ProblemAlertProps) {
  if (!problem) return null;

  const fieldEntries = problem.errors ? Object.entries(problem.errors) : [];

  return (
    <div
      role="alert"
      className="rounded-lg border border-red-200 bg-red-50/90 px-4 py-3 text-sm text-red-900"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 font-medium">
              <span>{problem.title}</span>
              <span aria-hidden="true" className="text-red-400">·</span>
              <span className="font-mono text-xs tabular-nums text-red-700">
                HTTP {problem.status}
              </span>
            </div>
            {problem.detail && <p className="text-red-800">{problem.detail}</p>}
            {fieldEntries.length > 0 && (
              <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs text-red-800">
                {fieldEntries.map(([field, messages]) => (
                  <li key={field}>
                    <span className="font-mono font-medium">{field}</span>:{' '}
                    {messages.join(' ')}
                  </li>
                ))}
              </ul>
            )}
            <p className="pt-0.5 font-mono text-[11px] text-red-600">
              Trace ID: {problem.traceId}
            </p>
          </div>
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-md p-1 text-red-600 hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
            aria-label="Dismiss error"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
