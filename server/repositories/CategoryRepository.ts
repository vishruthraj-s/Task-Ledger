import type { DatabaseSync } from 'node:sqlite';
import type { CategoryRow, TodoSummaryRow } from '../mappings/todoMappings.ts';

const BASE_CATEGORY_SELECT = `
  SELECT
    c.Id,
    c.Name,
    c.Color,
    (SELECT COUNT(*) FROM TodoItems t WHERE t.CategoryId = c.Id) AS TodoItemsCount,
    (SELECT COUNT(*) FROM TodoItems t WHERE t.CategoryId = c.Id AND t.IsCompleted = 0) AS OpenCount
  FROM Categories c
`;

export class CategoryRepository {
  constructor(private readonly db: DatabaseSync) {}

  findAll(): CategoryRow[] {
    return this.db
      .prepare(`${BASE_CATEGORY_SELECT} ORDER BY c.Name ASC`)
      .all() as unknown as CategoryRow[];
  }

  findById(id: number): CategoryRow | null {
    const row = this.db
      .prepare(`${BASE_CATEGORY_SELECT} WHERE c.Id = ?`)
      .get(id) as unknown as CategoryRow | undefined;
    return row ?? null;
  }

  findByNameCaseInsensitive(name: string): { Id: number; Name: string } | null {
    const row = this.db
      .prepare('SELECT Id, Name FROM Categories WHERE LOWER(Name) = LOWER(?)')
      .get(name) as unknown as { Id: number; Name: string } | undefined;
    return row ?? null;
  }

  existsById(id: number): boolean {
    const row = this.db
      .prepare('SELECT 1 AS ok FROM Categories WHERE Id = ?')
      .get(id) as { ok: number } | undefined;
    return row?.ok === 1;
  }

  findTodoSummariesByCategoryId(categoryId: number): TodoSummaryRow[] {
    return this.db
      .prepare(
        `SELECT Id, Title, IsCompleted
         FROM TodoItems
         WHERE CategoryId = ?
         ORDER BY Id ASC`,
      )
      .all(categoryId) as unknown as TodoSummaryRow[];
  }

  insert(name: string, color: string): number {
    const res = this.db
      .prepare('INSERT INTO Categories (Name, Color) VALUES (?, ?)')
      .run(name, color);
    return Number(res.lastInsertRowid);
  }
}
