import { SetMetadata } from '@nestjs/common';
import type { RoleCode } from '../generated/prisma/enums';
export const REQUIRED_ROLES = 'citisphere:required-roles';
export const Roles = (...roles: RoleCode[]) => SetMetadata(REQUIRED_ROLES, roles);

