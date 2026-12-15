import type {
  CommentDto,
  CreateTodoRequest,
  PatchTodoRequest,
  SetStatusRequest,
  TodoDetailDto,
  TodoDto,
  TodoQueryParams,
  UpdateTodoRequest,
} from '../../src/types/api.ts';
import {
  BadRequestException,
  NotFoundException,
  ValidationException,
} from '../exceptions/AppExceptions.ts';
import { toCommentDto, toTodoDetailDto, toTodoDto } from '../mappings/todoMappings.ts';
import type { UnitOfWork } from '../repositories/UnitOfWork.ts';

const MIN_DUE_DATE_MS = Date.parse('2020-01-01T00:00:00.000Z');

export class TodoService {
  constructor(private readonly uow: UnitOfWork) {}

  getAll(query: TodoQueryParams): { items: TodoDto[]; totalCount: number } {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;

    if (!Number.isInteger(page) || page < 1) {
      throw new ValidationException({ page: ['Page must be an integer >= 1.'] });
    }
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
      throw new ValidationException({ pageSize: ['PageSize must be between 1 and 100.'] });
    }

    const { items, totalCount } = this.uow.todos.findAll({
      ...query,
      page,
      pageSize,
    });

    return {
      items: items.map(toTodoDto),
      totalCount,
    };
  }

  getById(id: number): TodoDetailDto {
    const todo = this.uow.todos.findById(id);
    if (!todo) {
      throw new NotFoundException(`Todo item with id ${id} was not found.`);
    }
    const comments = this.uow.todos.findCommentsByTodoId(id);
    return toTodoDetailDto(todo, comments);
  }

  getCount(): { count: number } {
    return { count: this.uow.todos.countAll() };
  }

  getOverdue(): TodoDto[] {
    const rows = this.uow.todos.findOverdue(new Date().toISOString());
    return rows.map(toTodoDto);
  }

  create(req: Partial<CreateTodoRequest>): TodoDto {
    const errors: Record<string, string[]> = {};

    const title = typeof req.title === 'string' ? req.title.trim() : '';
    if (title.length < 1 || title.length > 100) {
      errors.title = ['Title is required and must be between 1 and 100 characters.'];
    }

    const description = this.validateDescription(req.description, errors);
    const dueDate = this.validateDueDate(req.dueDate, errors);
    const categoryId = this.validateCategoryId(req.categoryId, errors);

    if (Object.keys(errors).length > 0) {
      throw new ValidationException(errors);
    }

    this.ensureCategoryExists(categoryId);

    const createdAt = new Date().toISOString();
    const newId = this.uow.todos.insert({
      title,
      description,
      isCompleted: false,
      createdAt,
      dueDate,
      categoryId,
    });

    const created = this.uow.todos.findById(newId);
    if (!created) {
      throw new Error('Failed to load created todo item.');
    }

    console.info('[TodoService] Created todo', { TodoId: newId, CategoryId: categoryId });
    return toTodoDto(created);
  }

  update(id: number, req: Partial<UpdateTodoRequest>): TodoDto {
    const existing = this.uow.todos.findById(id);
    if (!existing) {
      throw new NotFoundException(`Todo item with id ${id} was not found.`);
    }

    const errors: Record<string, string[]> = {};
    const title = typeof req.title === 'string' ? req.title.trim() : '';
    if (title.length < 1 || title.length > 100) {
      errors.title = ['Title is required and must be between 1 and 100 characters.'];
    }

    if (typeof req.isCompleted !== 'boolean') {
      errors.isCompleted = ['isCompleted must be a boolean value.'];
    }

    const description = this.validateDescription(req.description, errors);
    const dueDate = this.validateDueDate(req.dueDate, errors);
    const categoryId = this.validateCategoryId(req.categoryId, errors);

    if (Object.keys(errors).length > 0) {
      throw new ValidationException(errors);
    }

    this.ensureCategoryExists(categoryId);

    this.uow.todos.update(id, {
      title,
      description,
      isCompleted: Boolean(req.isCompleted),
      dueDate,
      categoryId,
    });

    const updated = this.uow.todos.findById(id)!;
    console.info('[TodoService] Replaced todo (PUT)', {
      TodoId: id,
      IsCompleted: updated.IsCompleted === 1,
      CategoryId: updated.CategoryId,
    });
    return toTodoDto(updated);
  }

  patch(id: number, req: PatchTodoRequest): TodoDto {
    const existing = this.uow.todos.findById(id);
    if (!existing) {
      throw new NotFoundException(`Todo item with id ${id} was not found.`);
    }

    const errors: Record<string, string[]> = {};

    let title = existing.Title;
    if (req.title !== undefined) {
      const trimmed = typeof req.title === 'string' ? req.title.trim() : '';
      if (trimmed.length < 1 || trimmed.length > 100) {
        errors.title = ['Title must be between 1 and 100 characters.'];
      } else {
        title = trimmed;
      }
    }

    let description = existing.Description;
    if (req.description !== undefined) {
      description = this.validateDescription(req.description, errors);
    }

    let isCompleted = existing.IsCompleted === 1;
    if (req.isCompleted !== undefined) {
      if (typeof req.isCompleted !== 'boolean') {
        errors.isCompleted = ['isCompleted must be a boolean value.'];
      } else {
        isCompleted = req.isCompleted;
      }
    }

    let dueDate = existing.DueDate;
    if (req.dueDate !== undefined) {
      dueDate = this.validateDueDate(req.dueDate, errors);
    }

    let categoryId = existing.CategoryId;
    if (req.categoryId !== undefined) {
      categoryId = this.validateCategoryId(req.categoryId, errors);
    }

    if (Object.keys(errors).length > 0) {
      throw new ValidationException(errors);
    }

    if (req.categoryId !== undefined) {
      this.ensureCategoryExists(categoryId);
    }

    this.uow.todos.update(id, {
      title,
      description,
      isCompleted,
      dueDate,
      categoryId,
    });

    const updated = this.uow.todos.findById(id)!;
    console.info('[TodoService] Patched todo', {
      TodoId: id,
      IsCompleted: updated.IsCompleted === 1,
      CategoryId: updated.CategoryId,
    });
    return toTodoDto(updated);
  }

  setStatus(id: number, req: Partial<SetStatusRequest>): TodoDto {
    if (typeof req.isCompleted !== 'boolean') {
      throw new ValidationException({ isCompleted: ['isCompleted boolean field is required.'] });
    }

    const changes = this.uow.todos.updateStatus(id, req.isCompleted);
    if (changes === 0) {
      throw new NotFoundException(`Todo item with id ${id} was not found.`);
    }

    const updated = this.uow.todos.findById(id)!;
    console.info('[TodoService] Updated todo status', {
      TodoId: id,
      IsCompleted: req.isCompleted,
    });
    return toTodoDto(updated);
  }

  delete(id: number): void {
    const changes = this.uow.todos.deleteById(id);
    if (changes === 0) {
      throw new NotFoundException(`Todo item with id ${id} was not found.`);
    }
    console.info('[TodoService] Deleted todo', { TodoId: id });
  }

  deleteCompleted(): { deletedCount: number } {
    const deletedCount = this.uow.todos.deleteCompleted();
    console.info('[TodoService] Cleared completed todos', { DeletedCount: deletedCount });
    return { deletedCount };
  }

  completeAllInCategory(categoryId: number): {
    categoryId: number;
    completedCount: number;
  } {
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      throw new BadRequestException('A valid positive categoryId query parameter is required.');
    }

    return this.uow.runInTransaction(() => {
      if (!this.uow.categories.existsById(categoryId)) {
        throw new NotFoundException(`Category with id ${categoryId} was not found.`);
      }

      const openTodos = this.uow.todos.findOpenByCategory(categoryId);
      const now = new Date().toISOString();

      for (const item of openTodos) {
        this.uow.todos.updateStatus(item.Id, true);
        this.uow.todos.addComment(item.Id, 'System', 'Completed by bulk action', now);
      }

      console.info('[TodoService] Completed all open todos in category', {
        CategoryId: categoryId,
        CompletedCount: openTodos.length,
      });

      return {
        categoryId,
        completedCount: openTodos.length,
      };
    });
  }

  addComment(todoId: number, author: string, textInput: unknown): CommentDto {
    const existing = this.uow.todos.findById(todoId);
    if (!existing) {
      throw new NotFoundException(`Todo item with id ${todoId} was not found.`);
    }

    const text = typeof textInput === 'string' ? textInput.trim() : '';
    if (text.length < 1 || text.length > 300) {
      throw new ValidationException({
        text: ['Comment text is required and must be between 1 and 300 characters.'],
      });
    }

    const safeAuthor = author.trim().slice(0, 50) || 'Member';
    const created = this.uow.todos.addComment(todoId, safeAuthor, text, new Date().toISOString());
    console.info('[TodoService] Added comment', { TodoId: todoId });
    return toCommentDto(created);
  }

  private validateDescription(
    value: unknown,
    errors: Record<string, string[]>,
  ): string | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'string') {
      errors.description = ['Description must be a string or null.'];
      return null;
    }
    const trimmed = value.trim();
    if (trimmed.length === 0) return null;
    if (trimmed.length > 500) {
      errors.description = ['Description cannot exceed 500 characters.'];
      return null;
    }
    return trimmed;
  }

  private validateDueDate(
    value: unknown,
    errors: Record<string, string[]>,
  ): string | null {
    if (value === undefined || value === null || value === '') return null;
    if (typeof value !== 'string') {
      errors.dueDate = ['Due date must be a valid ISO-8601 date string.'];
      return null;
    }
    const ms = Date.parse(value);
    if (Number.isNaN(ms)) {
      errors.dueDate = ['Due date is not a valid date.'];
      return null;
    }
    if (ms < MIN_DUE_DATE_MS) {
      errors.dueDate = ['Due date cannot be earlier than 2020-01-01.'];
      return null;
    }
    return new Date(ms).toISOString();
  }

  private validateCategoryId(
    value: unknown,
    errors: Record<string, string[]>,
  ): number | null {
    if (value === undefined || value === null || value === '') return null;
    const parsed = typeof value === 'number' ? value : Number(value);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      errors.categoryId = ['CategoryId must be a positive integer or null.'];
      return null;
    }
    return parsed;
  }

  private ensureCategoryExists(categoryId: number | null): void {
    if (categoryId !== null && !this.uow.categories.existsById(categoryId)) {
      throw new BadRequestException(`Category with id ${categoryId} does not exist.`, {
        categoryId: [`Category ${categoryId} does not exist.`],
      });
    }
  }
}
