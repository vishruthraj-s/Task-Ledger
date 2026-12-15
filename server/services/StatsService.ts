import type { DatabaseSync } from 'node:sqlite';
import type { ReviewStatsResponse } from '../../src/types/api.ts';

export class StatsService {
  constructor(private readonly db: DatabaseSync) {}

  getReviewStats(): ReviewStatsResponse {
    const perCategory = this.db
      .prepare(
        `SELECT
           c.Name AS name,
           SUM(CASE WHEN t.IsCompleted = 0 THEN 1 ELSE 0 END) AS open,
           SUM(CASE WHEN t.IsCompleted = 1 THEN 1 ELSE 0 END) AS done
         FROM Categories c
         LEFT JOIN TodoItems t ON t.CategoryId = c.Id
         GROUP BY c.Id, c.Name
         ORDER BY c.Name ASC`,
      )
      .all() as unknown as { name: string; open: number; done: number }[];

    const emptyCategoryRows = this.db
      .prepare(
        `SELECT c.Name AS name
         FROM Categories c
         LEFT JOIN TodoItems t ON t.CategoryId = c.Id
         WHERE t.Id IS NULL
         ORDER BY c.Name ASC`,
      )
      .all() as unknown as { name: string }[];

    const mostCommented = this.db
      .prepare(
        `SELECT
           t.Id AS id,
           t.Title AS title,
           COUNT(tc.Id) AS comments
         FROM TodoItems t
         INNER JOIN TodoComments tc ON tc.TodoItemId = t.Id
         GROUP BY t.Id, t.Title
         ORDER BY comments DESC, t.Id ASC
         LIMIT 3`,
      )
      .all() as unknown as { id: number; title: string; comments: number }[];

    return {
      perCategory: perCategory.map((r) => ({
        name: r.name,
        open: Number(r.open ?? 0),
        done: Number(r.done ?? 0),
      })),
      emptyCategories: emptyCategoryRows.map((r) => r.name),
      mostCommented: mostCommented.map((r) => ({
        id: Number(r.id),
        title: r.title,
        comments: Number(r.comments),
      })),
    };
  }
}
