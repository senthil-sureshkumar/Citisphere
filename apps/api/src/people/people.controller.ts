import { Body, Controller, Get, Param, Patch, Post, Put, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../common/roles.decorator';
import { RoleCode } from '../generated/prisma/enums';
import { CreateEmployeeDto, UpdateEmployeeContactDto, UpdateEmployeeDto } from './people.dto';
import { PeopleService } from './people.service';

@Controller('people')
export class PeopleController {
  constructor(private readonly people: PeopleService) {}
  @Get('departments') departments(@Req() request: Request) { return this.people.departments(request.auth!); }
  @Get() list(@Req() request: Request) { return this.people.list(request.auth!); }
  @Get(':id') detail(@Req() request: Request, @Param('id') id: string) { return this.people.detail(request.auth!, id); }
  @Roles(RoleCode.HR) @Post() create(@Req() request: Request, @Body() input: CreateEmployeeDto) { return this.people.create(request.auth!, input); }
  @Roles(RoleCode.HR) @Patch(':id') update(@Req() request: Request, @Param('id') id: string, @Body() input: UpdateEmployeeDto) { return this.people.update(request.auth!, id, input); }
  @Put(':id/contact') updateContact(@Req() request: Request, @Param('id') id: string, @Body() input: UpdateEmployeeContactDto) { return this.people.updateContact(request.auth!, id, input); }
}
