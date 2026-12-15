import type { NextFunction, Request, Response } from 'express';
import type { ProblemDetails } from '../../src/types/api.ts';
import { AppException } from '../exceptions/AppExceptions.ts';

function statusTypeUri(status: number): string {
  return `https://httpstatuses.com/${status}`;
}

export function sendProblemDetails(
  req: Request,
  res: Response,
  problem: Omit<ProblemDetails, 'instance' | 'traceId'>,
): void {
  const payload: ProblemDetails = {
    type: problem.type ?? statusTypeUri(problem.status),
    title: problem.title,
    status: problem.status,
    detail: problem.detail,
    instance: req.originalUrl,
    traceId: req.traceId ?? 'unknown',
    ...(problem.errors ? { errors: problem.errors } : {}),
  };

  res.status(problem.status).type('application/problem+json').json(payload);
}

export function exceptionHandlingMiddleware(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (res.headersSent) {
    return;
  }

  if (err instanceof AppException) {
    sendProblemDetails(req, res, {
      title: err.title,
      status: err.statusCode,
      detail: err.message,
      errors: err.errors,
    });
    return;
  }

  if (err instanceof SyntaxError && 'body' in err) {
    sendProblemDetails(req, res, {
      title: 'Malformed JSON',
      status: 400,
      detail: 'The request body could not be parsed as valid JSON.',
    });
    return;
  }

  console.error('[UnhandledException]', {
    traceId: req.traceId,
    path: req.originalUrl,
    message: err instanceof Error ? err.message : 'Unknown error',
  });

  sendProblemDetails(req, res, {
    title: 'Internal Server Error',
    status: 500,
    detail: 'An unexpected error occurred while processing your request.',
  });
}
