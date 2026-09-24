import { Controller, Get, HttpCode, HttpStatus } from '@nestjs/common';

import { Public } from '../auth/decorators/public.decorator';
import { TaxonomyService, type CategoryListResponse } from './taxonomy.service';

/**
 * Public endpoint listing the curated event categories.
 *
 * @Public() because categories are static reference data with no
 * per-viewer content - the same six rows for every caller.
 */
@Controller('categories')
export class CategoriesController {
  constructor(private readonly taxonomy: TaxonomyService) {}

  // GET /categories
  //
  // The list the frontend uses to render filter chips and the
  // "choose a category" dropdown on the create-event form.
  @Public()
  @Get()
  @HttpCode(HttpStatus.OK)
  list(): Promise<CategoryListResponse> {
    return this.taxonomy.listCategories();
  }
}
