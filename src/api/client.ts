import type {
  AuthStatusResponse,
  CategoryDetailDto,
  CategoryDto,
  CommentDto,
  CreateCategoryRequest,
  CreateTodoRequest,
  DbCheckResponse,
  LoginRequest,
  LoginResponse,
  MeResponse,
  PatchTodoRequest,
  ProblemDetails,
  RegisterRequest,
  ReviewStatsResponse,
  TodoDetailDto,
  TodoDto,
  TodoQueryParams,
  UpdateTodoRequest,
  UserDto,
} from '../types/api';

export class ApiProblemError extends Error {
  public readonly problem: ProblemDetails;

  constructor(problem: ProblemDetails) {
    super(problem.detail || problem.title);
    this.name = 'ApiProblemError';
    this.problem = problem;
  }
}

type UnauthorizedHandler = () => void;

class ApiClient {
  private token: string | null = null;
  private onUnauthorized: UnauthorizedHandler | null = null;

  setToken(token: string | null): void {
    this.token = token;
  }

  getToken(): string | null {
    return this.token;
  }

  setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
    this.onUnauthorized = handler;
  }

  private async request<T>(
    url: string,
    options: RequestInit = {},
    skipUnauthorizedCallback = false,
  ): Promise<{ data: T; headers: Headers }> {
    const headers = new Headers(options.headers);
    if (options.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (this.token) {
      headers.set('Authorization', `Bearer ${this.token}`);
    }

    const res = await fetch(url, {
      ...options,
      headers,
    });

    if (res.status === 204) {
      return { data: undefined as T, headers: res.headers };
    }

    const contentType = res.headers.get('content-type') || '';
    const isJson =
      contentType.includes('application/json') ||
      contentType.includes('application/problem+json');

    const body = isJson ? await res.json() : await res.text();

    if (!res.ok) {
      if (res.status === 401 && !skipUnauthorizedCallback && this.onUnauthorized) {
        this.onUnauthorized();
      }
      if (body && typeof body === 'object' && 'status' in body && 'title' in body) {
        throw new ApiProblemError(body as ProblemDetails);
      }
      throw new ApiProblemError({
        title: res.statusText || 'Request Error',
        status: res.status,
        detail: typeof body === 'string' && body ? body : `HTTP ${res.status}`,
        instance: url,
        traceId: res.headers.get('X-Trace-Id') || 'client',
      });
    }

    return { data: body as T, headers: res.headers };
  }

  // Diagnostics & Stats
  async checkDb(): Promise<DbCheckResponse> {
    const { data } = await this.request<DbCheckResponse>('/db-check');
    return data;
  }

  async getReviewStats(): Promise<ReviewStatsResponse> {
    const { data } = await this.request<ReviewStatsResponse>('/review/stats');
    return data;
  }

  // Auth
  async getAuthStatus(): Promise<AuthStatusResponse> {
    const { data } = await this.request<AuthStatusResponse>('/api/auth/status');
    return data;
  }

  async register(payload: RegisterRequest): Promise<UserDto> {
    const { data } = await this.request<UserDto>(
      '/api/auth/register',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      true,
    );
    return data;
  }

  async bootstrapAdmin(payload: RegisterRequest): Promise<LoginResponse> {
    const { data } = await this.request<LoginResponse>(
      '/api/auth/bootstrap-admin',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      true,
    );
    return data;
  }

  async login(payload: LoginRequest): Promise<LoginResponse> {
    const { data } = await this.request<LoginResponse>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      true,
    );
    return data;
  }

  async getMe(): Promise<MeResponse> {
    const { data } = await this.request<MeResponse>('/api/auth/me');
    return data;
  }

  // Categories
  async getCategories(): Promise<CategoryDto[]> {
    const { data } = await this.request<CategoryDto[]>('/api/categories');
    return data;
  }

  async getCategoryById(id: number): Promise<CategoryDetailDto> {
    const { data } = await this.request<CategoryDetailDto>(`/api/categories/${id}`);
    return data;
  }

  async createCategory(payload: CreateCategoryRequest): Promise<CategoryDto> {
    const { data } = await this.request<CategoryDto>('/api/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return data;
  }

  // Todos
  async getTodos(query: TodoQueryParams = {}): Promise<{ items: TodoDto[]; totalCount: number }> {
    const params = new URLSearchParams();
    if (query.isCompleted !== undefined) params.set('isCompleted', String(query.isCompleted));
    if (query.categoryId !== undefined) params.set('categoryId', String(query.categoryId));
    if (query.search) params.set('search', query.search);
    if (query.sortBy) params.set('sortBy', query.sortBy);
    if (query.descending !== undefined) params.set('descending', String(query.descending));
    if (query.page !== undefined) params.set('page', String(query.page));
    if (query.pageSize !== undefined) params.set('pageSize', String(query.pageSize));

    const qs = params.toString();
    const { data, headers } = await this.request<TodoDto[]>(
      `/api/todos${qs ? `?${qs}` : ''}`,
    );
    const totalCountHeader = headers.get('X-Total-Count');
    const totalCount = totalCountHeader ? Number(totalCountHeader) : data.length;
    return { items: data, totalCount };
  }

  async getTodoById(id: number): Promise<TodoDetailDto> {
    const { data } = await this.request<TodoDetailDto>(`/api/todos/${id}`);
    return data;
  }

  async getOverdueTodos(): Promise<TodoDto[]> {
    const { data } = await this.request<TodoDto[]>('/api/todos/overdue');
    return data;
  }

  async createTodo(payload: CreateTodoRequest): Promise<TodoDto> {
    const { data } = await this.request<TodoDto>('/api/todos', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return data;
  }

  async updateTodo(id: number, payload: UpdateTodoRequest): Promise<TodoDto> {
    const { data } = await this.request<TodoDto>(`/api/todos/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return data;
  }

  async patchTodo(id: number, payload: PatchTodoRequest): Promise<TodoDto> {
    const { data } = await this.request<TodoDto>(`/api/todos/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return data;
  }

  async setTodoStatus(id: number, isCompleted: boolean): Promise<TodoDto> {
    const { data } = await this.request<TodoDto>(`/api/todos/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isCompleted }),
    });
    return data;
  }

  async deleteTodo(id: number): Promise<void> {
    await this.request<void>(`/api/todos/${id}`, {
      method: 'DELETE',
    });
  }

  async deleteCompletedTodos(): Promise<{ deletedCount: number }> {
    const { data } = await this.request<{ deletedCount: number }>('/api/todos/completed', {
      method: 'DELETE',
    });
    return data;
  }

  async completeAllInCategory(
    categoryId: number,
  ): Promise<{ categoryId: number; completedCount: number }> {
    const { data } = await this.request<{ categoryId: number; completedCount: number }>(
      `/api/todos/complete-all?categoryId=${encodeURIComponent(String(categoryId))}`,
      { method: 'POST' },
    );
    return data;
  }

  async addComment(todoId: number, text: string): Promise<CommentDto> {
    const { data } = await this.request<CommentDto>(`/api/todos/${todoId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    });
    return data;
  }
}

export const apiClient = new ApiClient();
