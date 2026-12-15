import type { DatabaseSync } from 'node:sqlite';
import { CategoryRepository } from './CategoryRepository.ts';
import { TodoRepository } from './TodoRepository.ts';
import { UserRepository } from './UserRepository.ts';

export class UnitOfWork {
  public readonly todos: TodoRepository;
  public readonly categories: CategoryRepository;
  public readonly users: UserRepository;

  constructor(private readonly db: DatabaseSync) {
    this.todos = new TodoRepository(db);
    this.categories = new CategoryRepository(db);
    this.users = new UserRepository(db);
  }

  runInTransaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }
}
