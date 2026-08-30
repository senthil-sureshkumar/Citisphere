import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../common/roles.decorator';
import { RoleCode } from '../generated/prisma/enums';
import { CreateEmployeeDto } from './people.dto';
import { PeopleService } from './people.service';

@Controller('people')
export class PeopleController {
  constructor(private readonly people: PeopleService) {}
  @Get('departments') departments(@Req() request: Request) { return this.people.departments(request.auth!); }
  @Get() list(@Req() request: Request) { return this.people.list(request.auth!); }
  @Roles(RoleCode.HR) @Post() create(@Req() request: Request, @Body() input: CreateEmployeeDto) { return this.people.create(request.auth!, input); }
}
