export type UserRole = 'User' | 'Admin';

export interface TodoDto {
  id: number;
  title: string;
  description: string | null;
  isCompleted: boolean;
  createdAt: string;
  dueDate: string | null;
  categoryId: number | null;
  categoryName: string | null;
  categoryColor: string | null;
  commentCount: number;
  isOverdue: boolean;
}

export interface CommentDto {
  id: number;
  author: string;
  text: string;
  createdAt: string;
}

export interface TodoDetailDto extends Omit<TodoDto, 'description'> {
  description: string;
  dueLabel: string;
  comments: CommentDto[];
  authorCount: number;
}

export interface TodoSummaryDto {
  id: number;
  title: string;
  isCompleted: boolean;
}

export interface CategoryDto {
  id: number;
  name: string;
  color: string;
  todoItemsCount: number;
  openCount: number;
}

export interface CategoryDetailDto extends CategoryDto {
  todoItems: TodoSummaryDto[];
}

export interface CreateTodoRequest {
  title: string;
  description?: string | null;
  dueDate?: string | null;
  categoryId?: number | null;
}

export interface UpdateTodoRequest {
  title: string;
  description?: string | null;
  isCompleted: boolean;
  dueDate?: string | null;
  categoryId?: number | null;
}

export interface PatchTodoRequest {
  title?: string;
  description?: string | null;
  isCompleted?: boolean;
  dueDate?: string | null;
  categoryId?: number | null;
}

export interface SetStatusRequest {
  isCompleted: boolean;
}

export interface CreateCategoryRequest {
  name: string;
  color: string;
}

export interface CreateCommentRequest {
  text: string;
}

export interface RegisterRequest {
  fullName: string;
  email: string;
  password: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface UserDto {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface LoginResponse {
  token: string;
  expiresAt: string;
  user: UserDto;
}

export interface MeResponse {
  id: number;
  email: string;
  name: string;
  role: UserRole;
}

export interface AuthStatusResponse {
  hasAdmin: boolean;
  userCount: number;
}

export interface ProblemDetails {
  type?: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  traceId: string;
  errors?: Record<string, string[]>;
}

export interface CategoryStatsItem {
  name: string;
  open: number;
  done: number;
}

export interface MostCommentedItem {
  id: number;
  title: string;
  comments: number;
}

export interface ReviewStatsResponse {
  perCategory: CategoryStatsItem[];
  emptyCategories: string[];
  mostCommented: MostCommentedItem[];
}

export interface DbCheckResponse {
  canConnect: boolean;
  database: string;
  migrationsApplied: string[];
}

export interface TodoQueryParams {
  isCompleted?: boolean;
  categoryId?: number;
  search?: string;
  sortBy?: 'id' | 'title' | 'created';
  descending?: boolean;
  page?: number;
  pageSize?: number;
}
