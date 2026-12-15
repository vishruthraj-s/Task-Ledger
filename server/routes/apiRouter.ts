import { Router } from 'express';
import type { DbContext } from '../db/database.ts';
import { BadRequestException, NotFoundException } from '../exceptions/AppExceptions.ts';
import { createAuthenticateMiddleware, requireRole } from '../middleware/auth.ts';
import { UnitOfWork } from '../repositories/UnitOfWork.ts';
import { AuthService } from '../services/AuthService.ts';
import { CategoryService } from '../services/CategoryService.ts';
import { JwtTokenService } from '../services/JwtTokenService.ts';
import { StatsService } from '../services/StatsService.ts';
import { TodoService } from '../services/TodoService.ts';

function parsePositiveId(raw: string, label: string): number {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) {
    throw new BadRequestException(`Invalid ${label} id '${raw}'. Must be a positive integer.`);
  }
  return num;
}

function parseOptionalBool(raw: unknown): boolean | undefined {
  if (raw === undefined || raw === '') return undefined;
  if (raw === 'true' || raw === true) return true;
  if (raw === 'false' || raw === false) return false;
  throw new BadRequestException(`Invalid boolean query parameter value '${String(raw)}'.`);
}

function parseOptionalInt(raw: unknown, fieldName: string): number | undefined {
  if (raw === undefined || raw === '') return undefined;
  const num = Number(raw);
  if (!Number.isInteger(num)) {
    throw new BadRequestException(`Query parameter '${fieldName}' must be an integer.`);
  }
  return num;
}

export function createApiRouter(dbContext: DbContext): Router {
  const router = Router();

  const uow = new UnitOfWork(dbContext.db);
  const jwtService = new JwtTokenService();
  const authService = new AuthService(uow, jwtService);
  const todoService = new TodoService(uow);
  const categoryService = new CategoryService(uow);
  const statsService = new StatsService(dbContext.db);

  const authenticate = createAuthenticateMiddleware(jwtService);
  const adminOnly = requireRole('Admin');

  // Health & Database connectivity check (Day 6 Task 6)
  router.get('/db-check', (_req, res) => {
    const canConnect = dbContext.canConnect();
    res.json({
      canConnect,
      database: 'SQLite (TodoDb)',
      migrationsApplied: dbContext.getAppliedMigrations(),
    });
  });

  // Review Stats endpoint (Day 8 Task 6)
  router.get('/review/stats', (_req, res) => {
    res.json(statsService.getReviewStats());
  });
  router.get('/api/stats', (_req, res) => {
    res.json(statsService.getReviewStats());
  });

  // Auth routes (Day 8 Tasks 3–5)
  router.get('/api/auth/status', (_req, res) => {
    res.json(authService.getStatus());
  });

  router.post('/api/auth/register', (req, res) => {
    const user = authService.register(req.body ?? {});
    res.status(201).json(user);
  });

  router.post('/api/auth/bootstrap-admin', (req, res) => {
    const loginResp = authService.bootstrapAdmin(req.body ?? {});
    res.status(201).json(loginResp);
  });

  router.post('/api/auth/login', (req, res) => {
    const loginResp = authService.login(req.body ?? {});
    res.json(loginResp);
  });

  router.get('/api/auth/me', authenticate, (req, res) => {
    res.json(req.user);
  });

  // Category routes (Day 7 Task 4 + Day 8 Task 5)
  router.get('/api/categories', (_req, res) => {
    res.json(categoryService.getAll());
  });

  router.get('/api/categories/:id', authenticate, (req, res) => {
    const id = parsePositiveId(req.params.id, 'category');
    res.json(categoryService.getById(id));
  });

  router.post('/api/categories', authenticate, adminOnly, (req, res) => {
    const created = categoryService.create(req.body ?? {});
    res.status(201).location(`/api/categories/${created.id}`).json(created);
  });

  // Todo routes (Day 6 Tasks 4–9, Day 7 Tasks 1–8, Day 8 Tasks 1–5)
  // Static paths before :id param routes
  router.get('/api/todos/count', authenticate, (_req, res) => {
    res.json(todoService.getCount());
  });

  router.get('/api/todos/overdue', authenticate, (_req, res) => {
    res.json(todoService.getOverdue());
  });

  router.post('/api/todos/complete-all', authenticate, adminOnly, (req, res) => {
    const categoryIdRaw = req.query.categoryId;
    const categoryId = parseOptionalInt(categoryIdRaw, 'categoryId');
    if (categoryId === undefined) {
      throw new BadRequestException('categoryId query parameter is required.');
    }
    res.json(todoService.completeAllInCategory(categoryId));
  });

  router.delete('/api/todos/completed', authenticate, adminOnly, (_req, res) => {
    res.json(todoService.deleteCompleted());
  });

  router.get('/api/todos', authenticate, (req, res) => {
    const isCompleted = parseOptionalBool(req.query.isCompleted);
    const categoryId = parseOptionalInt(req.query.categoryId, 'categoryId');
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const sortByRaw = typeof req.query.sortBy === 'string' ? req.query.sortBy.toLowerCase() : 'id';
    const sortBy: 'id' | 'title' | 'created' =
      sortByRaw === 'title' || sortByRaw === 'created' ? sortByRaw : 'id';
    const descending = parseOptionalBool(req.query.descending) ?? false;
    const page = parseOptionalInt(req.query.page, 'page') ?? 1;
    const pageSize = parseOptionalInt(req.query.pageSize, 'pageSize') ?? 10;

    const { items, totalCount } = todoService.getAll({
      isCompleted,
      categoryId,
      search,
      sortBy,
      descending,
      page,
      pageSize,
    });

    res.setHeader('X-Total-Count', String(totalCount));
    res.json(items);
  });

  router.get('/api/todos/:id', authenticate, (req, res) => {
    const id = parsePositiveId(req.params.id, 'todo');
    res.json(todoService.getById(id));
  });

  router.post('/api/todos', authenticate, (req, res) => {
    const created = todoService.create(req.body ?? {});
    res.status(201).location(`/api/todos/${created.id}`).json(created);
  });

  router.put('/api/todos/:id', authenticate, (req, res) => {
    const id = parsePositiveId(req.params.id, 'todo');
    res.json(todoService.update(id, req.body ?? {}));
  });

  router.patch('/api/todos/:id/status', authenticate, (req, res) => {
    const id = parsePositiveId(req.params.id, 'todo');
    res.json(todoService.setStatus(id, req.body ?? {}));
  });

  router.patch('/api/todos/:id', authenticate, (req, res) => {
    const id = parsePositiveId(req.params.id, 'todo');
    res.json(todoService.patch(id, req.body ?? {}));
  });

  router.post('/api/todos/:id/comments', authenticate, (req, res) => {
    const id = parsePositiveId(req.params.id, 'todo');
    const author = req.user?.name || 'Member';
    const created = todoService.addComment(id, author, req.body?.text);
    res.status(201).json(created);
  });

  router.delete('/api/todos/:id', authenticate, adminOnly, (req, res) => {
    const id = parsePositiveId(req.params.id, 'todo');
    todoService.delete(id);
    res.status(204).send();
  });

  // Fallback 404 ProblemDetails for unmatched API routes
  router.all('/api/*', (req, _res, next) => {
    next(new NotFoundException(`Endpoint '${req.method} ${req.originalUrl}' was not found.`));
  });

  return router;
}
