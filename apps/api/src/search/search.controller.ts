import { Controller, Get, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { SearchService } from './search.service';
@Controller('search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}
  @Get() search(@Req() request: Request, @Query('q') query = '') {
    return this.searchService.search(request.auth!, query);
  }
}
