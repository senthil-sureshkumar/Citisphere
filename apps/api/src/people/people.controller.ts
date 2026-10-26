import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../common/roles.decorator';
import { RoleCode } from '../generated/prisma/enums';
import {
  CreateEmployeeDto,
  CreateInvitationDto,
  ImportInvitationsDto,
  UpdateEmployeeContactDto,
  UpdateEmployeeDto,
  UpdateEmployeeStatutoryDto,
  UpdateUserAccessDto,
} from './people.dto';
import { PeopleService } from './people.service';

@Controller('people')
export class PeopleController {
  constructor(private readonly people: PeopleService) {}
  @Get('departments') departments(@Req() request: Request) {
    return this.people.departments(request.auth!);
  }
  @Get() list(@Req() request: Request) {
    return this.people.list(request.auth!);
  }
  @Get(':id') detail(@Req() request: Request, @Param('id') id: string) {
    return this.people.detail(request.auth!, id);
  }
  @Roles(RoleCode.HR) @Post() create(@Req() request: Request, @Body() input: CreateEmployeeDto) {
    return this.people.create(request.auth!, input);
  }
  @Roles(RoleCode.HR) @Patch(':id') update(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: UpdateEmployeeDto,
  ) {
    return this.people.update(request.auth!, id, input);
  }
  @Put(':id/contact') updateContact(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: UpdateEmployeeContactDto,
  ) {
    return this.people.updateContact(request.auth!, id, input);
  }
  @Roles(RoleCode.HR) @Put(':id/statutory') updateStatutory(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: UpdateEmployeeStatutoryDto,
  ) {
    return this.people.updateStatutory(request.auth!, id, input);
  }
}

@Controller('invitations')
export class InvitationsController {
  constructor(private readonly people: PeopleService) {}
  @Roles(RoleCode.HR) @Get() list(@Req() request: Request) {
    return this.people.listInvitations(request.auth!);
  }
  @Roles(RoleCode.HR) @Post() create(@Req() request: Request, @Body() input: CreateInvitationDto) {
    return this.people.createInvitation(request.auth!, input);
  }
  @Roles(RoleCode.HR) @Post('import/preview') previewImport(
    @Req() request: Request,
    @Body() input: ImportInvitationsDto,
  ) {
    return this.people.previewInvitations(request.auth!, input.csv);
  }
  @Roles(RoleCode.HR) @Post('import') import(@Req() request: Request, @Body() input: ImportInvitationsDto) {
    return this.people.importInvitations(request.auth!, input.csv);
  }
  @Roles(RoleCode.HR) @Get('users/access') access(@Req() request: Request) {
    return this.people.listUserAccess(request.auth!);
  }
  @Roles(RoleCode.HR) @Put('users/:userId/access') updateAccess(
    @Req() request: Request,
    @Param('userId') userId: string,
    @Body() input: UpdateUserAccessDto,
  ) {
    return this.people.updateUserAccess(request.auth!, userId, input);
  }
  @Roles(RoleCode.HR) @Post(':id/resend') resend(@Req() request: Request, @Param('id') id: string) {
    return this.people.resendInvitation(request.auth!, id);
  }
  @Roles(RoleCode.HR) @Delete(':id') revoke(@Req() request: Request, @Param('id') id: string) {
    return this.people.revokeInvitation(request.auth!, id);
  }
}
