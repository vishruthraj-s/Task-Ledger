import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import type { TodoQueryParams } from '../../src/types/api.ts';
import type { CommentRow, TodoRow } from '../mappings/todoMappings.ts';

const BASE_TODO_SELECT = `
  SELECT
    t.Id,
    t.Title,
    t.Description,
    t.IsCompleted,
    t.CreatedAt,
    t.DueDate,
    t.CategoryId,
    c.Name AS CategoryName,
    c.Color AS CategoryColor,
    (SELECT COUNT(*) FROM TodoComments tc WHERE tc.TodoItemId = t.Id) AS CommentCount
  FROM TodoItems t
  LEFT JOIN Categories c ON c.Id = t.CategoryId
`;

export class TodoRepository {
  constructor(private readonly db: DatabaseSync) {}

  findAll(query: TodoQueryParams): { items: TodoRow[]; totalCount: number } {
    const conditions: string[] = [];
    const params: SQLInputValue[] = [];

    if (typeof query.isCompleted === 'boolean') {
      conditions.push('t.IsCompleted = ?');
      params.push(query.isCompleted ? 1 : 0);
    }

    if (typeof query.categoryId === 'number') {
      conditions.push('t.CategoryId = ?');
      params.push(query.categoryId);
    }

    if (query.search && query.search.trim().length > 0) {
      const pattern = `%${query.search.trim().toLowerCase()}%`;
      conditions.push("(LOWER(t.Title) LIKE ? OR LOWER(COALESCE(t.Description, '')) LIKE ?)");
      params.push(pattern, pattern);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countRow = this.db
      .prepare(`SELECT COUNT(*) AS total FROM TodoItems t ${whereClause}`)
      .get(...params) as { total: number };
    const totalCount = Number(countRow.total ?? 0);

    const sortBy = query.sortBy ?? 'id';
    const dir = query.descending ? 'DESC' : 'ASC';
    const orderColumn =
      sortBy === 'title' ? 'LOWER(t.Title)' : sortBy === 'created' ? 't.CreatedAt' : 't.Id';
    const tieBreaker = orderColumn === 't.Id' ? '' : `, t.Id ${dir}`;

    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 10));
    const offset = (page - 1) * pageSize;

    const items = this.db
      .prepare(
        `${BASE_TODO_SELECT} ${whereClause} ORDER BY ${orderColumn} ${dir}${tieBreaker} LIMIT ? OFFSET ?`,
      )
      .all(...params, pageSize, offset) as unknown as TodoRow[];

    return { items, totalCount };
  }

  findById(id: number): TodoRow | null {
    const row = this.db
      .prepare(`${BASE_TODO_SELECT} WHERE t.Id = ?`)
      .get(id) as unknown as TodoRow | undefined;
    return row ?? null;
  }

  findCommentsByTodoId(todoId: number): CommentRow[] {
    return this.db
      .prepare(
        `SELECT Id, TodoItemId, Author, Text, CreatedAt
         FROM TodoComments
         WHERE TodoItemId = ?
         ORDER BY CreatedAt ASC, Id ASC`,
      )
      .all(todoId) as unknown as CommentRow[];
  }

  countAll(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS cnt FROM TodoItems').get() as { cnt: number };
    return Number(row.cnt ?? 0);
  }

  findOverdue(nowIso: string): TodoRow[] {
    return this.db
      .prepare(
        `${BASE_TODO_SELECT}
         WHERE t.IsCompleted = 0 AND t.DueDate IS NOT NULL AND t.DueDate < ?
         ORDER BY t.DueDate ASC, t.Id ASC`,
      )
      .all(nowIso) as unknown as TodoRow[];
  }

  insert(data: {
    title: string;
    description: string | null;
    isCompleted: boolean;
    createdAt: string;
    dueDate: string | null;
    categoryId: number | null;
  }): number {
    const result = this.db
      .prepare(
        `INSERT INTO TodoItems (Title, Description, IsCompleted, CreatedAt, DueDate, CategoryId)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        data.title,
        data.description,
        data.isCompleted ? 1 : 0,
        data.createdAt,
        data.dueDate,
        data.categoryId,
      );
    return Number(result.lastInsertRowid);
  }

  update(
    id: number,
    data: {
      title: string;
      description: string | null;
      isCompleted: boolean;
      dueDate: string | null;
      categoryId: number | null;
    },
  ): number {
    const result = this.db
      .prepare(
        `UPDATE TodoItems
         SET Title = ?, Description = ?, IsCompleted = ?, DueDate = ?, CategoryId = ?
         WHERE Id = ?`,
      )
      .run(
        data.title,
        data.description,
        data.isCompleted ? 1 : 0,
        data.dueDate,
        data.categoryId,
        id,
      );
    return Number(result.changes);
  }

  updateStatus(id: number, isCompleted: boolean): number {
    const result = this.db
      .prepare('UPDATE TodoItems SET IsCompleted = ? WHERE Id = ?')
      .run(isCompleted ? 1 : 0, id);
    return Number(result.changes);
  }

  deleteById(id: number): number {
    const result = this.db.prepare('DELETE FROM TodoItems WHERE Id = ?').run(id);
    return Number(result.changes);
  }

  deleteCompleted(): number {
    const result = this.db.prepare('DELETE FROM TodoItems WHERE IsCompleted = 1').run();
    return Number(result.changes);
  }

  findOpenByCategory(categoryId: number): { Id: number }[] {
    return this.db
      .prepare('SELECT Id FROM TodoItems WHERE CategoryId = ? AND IsCompleted = 0')
      .all(categoryId) as unknown as { Id: number }[];
  }

  addComment(todoId: number, author: string, text: string, createdAt: string): CommentRow {
    const res = this.db
      .prepare(
        'INSERT INTO TodoComments (TodoItemId, Author, Text, CreatedAt) VALUES (?, ?, ?, ?)',
      )
      .run(todoId, author, text, createdAt);
    return {
      Id: Number(res.lastInsertRowid),
      TodoItemId: todoId,
      Author: author,
      Text: text,
      CreatedAt: createdAt,
    };
  }
}
