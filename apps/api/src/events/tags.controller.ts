import { Controller, Get, HttpCode, HttpStatus } from '@nestjs/common';

import { Public } from '../auth/decorators/public.decorator';
import { TaxonomyService, type TagListResponse } from './taxonomy.service';

/**
 * Public endpoint listing the tags currently in use.
 *
 * @Public(): the tag vocabulary is public information - it is derived
 * from the titles and descriptions of public events that anyone can
 * already browse.
 */
@Controller('tags')
export class TagsController {
  constructor(private readonly taxonomy: TaxonomyService) {}

  // GET /tags
  //
  // Returns the top 100 tags used by live public events, most-used
  // first, each with a count. The frontend uses this to render
  // "popular tags" chips on the discovery page.
  @Public()
  @Get()
  @HttpCode(HttpStatus.OK)
  list(): Promise<TagListResponse> {
    return this.taxonomy.listTags();
  }
}
