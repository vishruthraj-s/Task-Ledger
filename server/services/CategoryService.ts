import type {
  CategoryDetailDto,
  CategoryDto,
  CreateCategoryRequest,
} from '../../src/types/api.ts';
import {
  ConflictException,
  NotFoundException,
  ValidationException,
} from '../exceptions/AppExceptions.ts';
import { toCategoryDetailDto, toCategoryDto } from '../mappings/todoMappings.ts';
import type { UnitOfWork } from '../repositories/UnitOfWork.ts';

const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

export class CategoryService {
  constructor(private readonly uow: UnitOfWork) {}

  getAll(): CategoryDto[] {
    return this.uow.categories.findAll().map(toCategoryDto);
  }

  getById(id: number): CategoryDetailDto {
    const row = this.uow.categories.findById(id);
    if (!row) {
      throw new NotFoundException(`Category with id ${id} was not found.`);
    }
    const items = this.uow.categories.findTodoSummariesByCategoryId(id);
    return toCategoryDetailDto(row, items);
  }

  create(req: Partial<CreateCategoryRequest>): CategoryDto {
    const errors: Record<string, string[]> = {};
    const name = typeof req.name === 'string' ? req.name.trim() : '';
    const color = typeof req.color === 'string' ? req.color.trim() : '';

    if (name.length < 2 || name.length > 50) {
      errors.name = ['Category name must be between 2 and 50 characters.'];
    }

    if (!HEX_COLOR_REGEX.test(color)) {
      errors.color = ['Color must be a 6-digit hex code such as #2563eb.'];
    }

    if (Object.keys(errors).length > 0) {
      throw new ValidationException(errors);
    }

    const existing = this.uow.categories.findByNameCaseInsensitive(name);
    if (existing) {
      throw new ConflictException(`Category '${existing.Name}' already exists.`);
    }

    const newId = this.uow.categories.insert(name, color);
    const created = this.uow.categories.findById(newId);
    if (!created) {
      throw new Error('Failed to retrieve newly created category.');
    }

    console.info('[CategoryService] Created category', { CategoryId: newId, Name: name });
    return toCategoryDto(created);
  }
}
