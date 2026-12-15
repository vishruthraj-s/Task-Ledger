import type { DatabaseSync } from 'node:sqlite';
import type { UserRole } from '../../src/types/api.ts';
import type { UserRow } from '../mappings/todoMappings.ts';

export class UserRepository {
  constructor(private readonly db: DatabaseSync) {}

  findByEmail(email: string): UserRow | null {
    const row = this.db
      .prepare('SELECT Id, FullName, Email, PasswordHash, Role, CreatedAt FROM Users WHERE Email = ?')
      .get(email.trim().toLowerCase()) as unknown as UserRow | undefined;
    return row ?? null;
  }

  findById(id: number): UserRow | null {
    const row = this.db
      .prepare('SELECT Id, FullName, Email, PasswordHash, Role, CreatedAt FROM Users WHERE Id = ?')
      .get(id) as unknown as UserRow | undefined;
    return row ?? null;
  }

  existsByEmail(email: string): boolean {
    const row = this.db
      .prepare('SELECT 1 AS ok FROM Users WHERE Email = ?')
      .get(email.trim().toLowerCase()) as { ok: number } | undefined;
    return row?.ok === 1;
  }

  countAdmins(): number {
    const row = this.db
      .prepare("SELECT COUNT(*) AS cnt FROM Users WHERE Role = 'Admin'")
      .get() as { cnt: number };
    return Number(row.cnt ?? 0);
  }

  countAll(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS cnt FROM Users').get() as { cnt: number };
    return Number(row.cnt ?? 0);
  }

  insert(data: {
    fullName: string;
    email: string;
    passwordHash: string;
    role: UserRole;
    createdAt: string;
  }): number {
    const res = this.db
      .prepare(
        `INSERT INTO Users (FullName, Email, PasswordHash, Role, CreatedAt)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(
        data.fullName,
        data.email.trim().toLowerCase(),
        data.passwordHash,
        data.role,
        data.createdAt,
      );
    return Number(res.lastInsertRowid);
  }
}
