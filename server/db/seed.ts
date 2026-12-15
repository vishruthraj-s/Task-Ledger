import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;

  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function addDaysUtc(days: number, endOfDay = false): string {
  const now = new Date();
  const utc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days));
  if (endOfDay) {
    utc.setUTCHours(23, 59, 59, 0);
  } else {
    utc.setUTCHours(12, 0, 0, 0);
  }
  return utc.toISOString();
}

export function seedDatabase(db: DatabaseSync): void {
  const categoryCount = (db.prepare('SELECT COUNT(*) AS cnt FROM Categories').get() as { cnt: number }).cnt;
  const todoCount = (db.prepare('SELECT COUNT(*) AS cnt FROM TodoItems').get() as { cnt: number }).cnt;

  if (categoryCount === 0 && todoCount === 0) {
    db.exec('BEGIN');
    try {
      const insertCategory = db.prepare('INSERT INTO Categories (Id, Name, Color) VALUES (?, ?, ?)');
      insertCategory.run(1, 'Study', '#2563eb');
      insertCategory.run(2, 'Work', '#16a34a');
      insertCategory.run(3, 'Personal', '#f59e0b');

      const insertTodo = db.prepare(`
        INSERT INTO TodoItems (Title, Description, IsCompleted, CreatedAt, DueDate, CategoryId)
        VALUES (?, ?, ?, ?, ?, ?)
      `);

      const seedTodos: Array<{
        title: string;
        description: string | null;
        isCompleted: number;
        createdAt: string;
        dueDate: string | null;
        categoryId: number | null;
      }> = [
        {
          title: 'Learn dependency injection',
          description: null,
          isCompleted: 1,
          createdAt: '2026-12-01T09:00:00.000Z',
          dueDate: null,
          categoryId: 1,
        },
        {
          title: 'Build a REST API',
          description: 'Todo API mini-project',
          isCompleted: 0,
          createdAt: '2026-12-02T09:00:00.000Z',
          dueDate: addDaysUtc(5, true),
          categoryId: 1,
        },
        {
          title: 'Learn Entity Framework Core',
          description: null,
          isCompleted: 0,
          createdAt: '2026-12-03T09:00:00.000Z',
          dueDate: addDaysUtc(2, true),
          categoryId: 1,
        },
        {
          title: 'Revise SQL joins',
          description: 'Practice INNER, LEFT, and GROUP BY queries',
          isCompleted: 0,
          createdAt: '2026-12-04T10:00:00.000Z',
          dueDate: addDaysUtc(-2, false),
          categoryId: 1,
        },
        {
          title: 'Prepare internship report',
          description: 'Summarize layered architecture, DTOs, and test cases',
          isCompleted: 0,
          createdAt: '2026-12-05T11:30:00.000Z',
          dueDate: addDaysUtc(0, true),
          categoryId: 1,
        },
        {
          title: 'Team stand-up notes',
          description: 'Document sprint progress and blockers',
          isCompleted: 1,
          createdAt: '2026-12-06T08:45:00.000Z',
          dueDate: addDaysUtc(-1, false),
          categoryId: 2,
        },
        {
          title: 'Fix login bug',
          description: 'Verify 401 ProblemDetails and lowercase email normalization',
          isCompleted: 0,
          createdAt: '2026-12-07T14:15:00.000Z',
          dueDate: addDaysUtc(-3, false),
          categoryId: 2,
        },
        {
          title: 'Buy groceries',
          description: null,
          isCompleted: 0,
          createdAt: '2026-12-08T17:00:00.000Z',
          dueDate: addDaysUtc(1, true),
          categoryId: 3,
        },
        {
          title: 'Call the bank',
          description: 'Confirm international card activation',
          isCompleted: 1,
          createdAt: '2026-12-09T12:00:00.000Z',
          dueDate: null,
          categoryId: 3,
        },
        {
          title: 'Practice LINQ',
          description: 'Projection, filtering, and aggregation exercises',
          isCompleted: 0,
          createdAt: '2026-12-10T16:20:00.000Z',
          dueDate: addDaysUtc(4, true),
          categoryId: 1,
        },
        {
          title: 'Read about REST',
          description: 'Review RFC 7807 ProblemDetails and status codes',
          isCompleted: 0,
          createdAt: '2026-12-11T09:30:00.000Z',
          dueDate: null,
          categoryId: null,
        },
      ];

      const insertedIds: number[] = [];
      for (const todo of seedTodos) {
        const res = insertTodo.run(
          todo.title,
          todo.description,
          todo.isCompleted,
          todo.createdAt,
          todo.dueDate,
          todo.categoryId,
        );
        insertedIds.push(Number(res.lastInsertRowid));
      }

      const insertComment = db.prepare(`
        INSERT INTO TodoComments (TodoItemId, Author, Text, CreatedAt)
        VALUES (?, ?, ?, ?)
      `);

      insertedIds.forEach((todoId, idx) => {
        insertComment.run(
          todoId,
          'Arun',
          `Initial progress check logged for task #${todoId}.`,
          '2026-12-12T08:00:00.000Z',
        );
        if (idx < 3) {
          insertComment.run(
            todoId,
            'Priya',
            'Confirmed acceptance criteria and test scenarios.',
            '2026-12-12T10:30:00.000Z',
          );
        }
        if (idx === 1) {
          insertComment.run(
            todoId,
            'Arun',
            'Verified X-Total-Count pagination header and ProblemDetails responses.',
            '2026-12-12T14:15:00.000Z',
          );
        }
      });

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  // Optional environment-configured Admin account (never hardcoded in source)
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD?.trim();
  if (adminEmail && adminPassword && adminPassword.length >= 8) {
    const existing = db
      .prepare('SELECT Id FROM Users WHERE Email = ?')
      .get(adminEmail) as { Id: number } | undefined;
    if (!existing) {
      db.prepare(`
        INSERT INTO Users (FullName, Email, PasswordHash, Role, CreatedAt)
        VALUES (?, ?, ?, 'Admin', ?)
      `).run('Workspace Admin', adminEmail, hashPassword(adminPassword), new Date().toISOString());
    }
  }
}
