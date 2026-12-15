import type {
  CategoryDetailDto,
  CategoryDto,
  CommentDto,
  TodoDetailDto,
  TodoDto,
  TodoSummaryDto,
  UserDto,
  UserRole,
} from '../../src/types/api.ts';

export interface TodoRow {
  Id: number;
  Title: string;
  Description: string | null;
  IsCompleted: number;
  CreatedAt: string;
  DueDate: string | null;
  CategoryId: number | null;
  CategoryName: string | null;
  CategoryColor: string | null;
  CommentCount: number;
}

export interface CommentRow {
  Id: number;
  TodoItemId: number;
  Author: string;
  Text: string;
  CreatedAt: string;
}

export interface CategoryRow {
  Id: number;
  Name: string;
  Color: string;
  TodoItemsCount: number;
  OpenCount: number;
}

export interface TodoSummaryRow {
  Id: number;
  Title: string;
  IsCompleted: number;
}

export interface UserRow {
  Id: number;
  FullName: string;
  Email: string;
  PasswordHash: string;
  Role: UserRole;
  CreatedAt: string;
}

export function computeIsOverdue(dueDate: string | null, isCompleted: boolean): boolean {
  if (!dueDate || isCompleted) return false;
  const dueMs = Date.parse(dueDate);
  if (Number.isNaN(dueMs)) return false;
  return dueMs < Date.now();
}

export function resolveDueLabel(dueDate: string | null): string {
  if (!dueDate) return 'No due date';
  const parsed = new Date(dueDate);
  if (Number.isNaN(parsed.getTime())) return 'No due date';

  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const dueUtc = Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate());
  const diffDays = Math.round((dueUtc - todayUtc) / 86_400_000);

  if (diffDays < 0) {
    const abs = Math.abs(diffDays);
    return `Overdue by ${abs} day${abs === 1 ? '' : 's'}`;
  }
  if (diffDays === 0) {
    return 'Due today';
  }
  return `Due in ${diffDays} day${diffDays === 1 ? '' : 's'}`;
}

export function toTodoDto(row: TodoRow): TodoDto {
  const isCompleted = row.IsCompleted === 1;
  return {
    id: row.Id,
    title: row.Title,
    description: row.Description ?? null,
    isCompleted,
    createdAt: row.CreatedAt,
    dueDate: row.DueDate ?? null,
    categoryId: row.CategoryId ?? null,
    categoryName: row.CategoryName ?? null,
    categoryColor: row.CategoryColor ?? null,
    commentCount: Number(row.CommentCount ?? 0),
    isOverdue: computeIsOverdue(row.DueDate, isCompleted),
  };
}

export function toCommentDto(row: CommentRow): CommentDto {
  return {
    id: row.Id,
    author: row.Author,
    text: row.Text,
    createdAt: row.CreatedAt,
  };
}

export function toTodoDetailDto(row: TodoRow, comments: CommentRow[]): TodoDetailDto {
  const base = toTodoDto(row);
  const mappedComments = comments.map(toCommentDto);
  const distinctAuthors = new Set(mappedComments.map((c) => c.author.trim().toLowerCase()));

  return {
    ...base,
    description: row.Description ?? 'No description',
    dueLabel: resolveDueLabel(row.DueDate),
    comments: mappedComments,
    authorCount: distinctAuthors.size,
  };
}

export function toCategoryDto(row: CategoryRow): CategoryDto {
  return {
    id: row.Id,
    name: row.Name,
    color: row.Color,
    todoItemsCount: Number(row.TodoItemsCount ?? 0),
    openCount: Number(row.OpenCount ?? 0),
  };
}

export function toCategoryDetailDto(row: CategoryRow, items: TodoSummaryRow[]): CategoryDetailDto {
  const summaryItems: TodoSummaryDto[] = items.map((t) => ({
    id: t.Id,
    title: t.Title,
    isCompleted: t.IsCompleted === 1,
  }));
  return {
    ...toCategoryDto(row),
    todoItems: summaryItems,
  };
}

export function toUserDto(row: UserRow): UserDto {
  return {
    id: row.Id,
    fullName: row.FullName,
    email: row.Email,
    role: row.Role,
    createdAt: row.CreatedAt,
  };
}
