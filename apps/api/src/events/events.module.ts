import { Module } from '@nestjs/common';

import { CategoriesController } from './categories.controller';
import { EventsController } from './events.controller';
import { EventsService } from './events.service';
import { TagsController } from './tags.controller';
import { TaxonomyService } from './taxonomy.service';

/**
 * Events feature module.
 *
 * Contains three controllers:
 *   - EventsController       /events/*    (create, read, update, delete)
 *   - CategoriesController   /categories  (list)
 *   - TagsController         /tags        (list)
 *
 * Categories and tags live here rather than in a separate module
 * because both are derived from event data and share PrismaService.
 * If either grows its own write endpoints (admin CRUD for
 * categories, tag renaming), it earns a dedicated module at that
 * point.
 */
@Module({
  controllers: [EventsController, CategoriesController, TagsController],
  providers: [EventsService, TaxonomyService],
  exports: [EventsService, TaxonomyService],
})
export class EventsModule {}
