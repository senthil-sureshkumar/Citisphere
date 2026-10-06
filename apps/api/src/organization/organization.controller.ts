import { Body, Controller, Delete, Get, Param, Patch, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import {
  CreateDepartmentDto,
  CreateLocationDto,
  CreateTeamDto,
  UpdateCompanySettingsDto,
  UpdateDepartmentDto,
  UpdateLocationDto,
  UpdateTeamDto,
} from './organization.dto';
import { OrganizationService } from './organization.service';
@Controller('organization')
export class OrganizationController {
  constructor(private readonly organization: OrganizationService) {}
  @Get('settings') settings(@Req() request: Request) {
    return this.organization.settings(request.auth!);
  }
  @Get('branding') branding(@Req() request: Request) {
    return this.organization.branding(request.auth!);
  }
  @Patch('settings') updateSettings(@Req() request: Request, @Body() input: UpdateCompanySettingsDto) {
    return this.organization.updateSettings(request.auth!, input);
  }
  @Get('departments') departments(@Req() request: Request) {
    return this.organization.departments(request.auth!);
  }
  @Post('departments') createDepartment(@Req() request: Request, @Body() input: CreateDepartmentDto) {
    return this.organization.createDepartment(request.auth!, input);
  }
  @Patch('departments/:id') updateDepartment(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: UpdateDepartmentDto,
  ) {
    return this.organization.updateDepartment(request.auth!, id, input);
  }
  @Delete('departments/:id') deleteDepartment(@Req() request: Request, @Param('id') id: string) {
    return this.organization.deleteDepartment(request.auth!, id);
  }
  @Get('locations') locations(@Req() request: Request) {
    return this.organization.locations(request.auth!);
  }
  @Post('locations') createLocation(@Req() request: Request, @Body() input: CreateLocationDto) {
    return this.organization.createLocation(request.auth!, input);
  }
  @Patch('locations/:id') updateLocation(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: UpdateLocationDto,
  ) {
    return this.organization.updateLocation(request.auth!, id, input);
  }
  @Delete('locations/:id') deleteLocation(@Req() request: Request, @Param('id') id: string) {
    return this.organization.deleteLocation(request.auth!, id);
  }
  @Get('teams') teams(@Req() request: Request) {
    return this.organization.teams(request.auth!);
  }
  @Post('teams') createTeam(@Req() request: Request, @Body() input: CreateTeamDto) {
    return this.organization.createTeam(request.auth!, input);
  }
  @Patch('teams/:id') updateTeam(@Req() request: Request, @Param('id') id: string, @Body() input: UpdateTeamDto) {
    return this.organization.updateTeam(request.auth!, id, input);
  }
  @Delete('teams/:id') deleteTeam(@Req() request: Request, @Param('id') id: string) {
    return this.organization.deleteTeam(request.auth!, id);
  }
}
