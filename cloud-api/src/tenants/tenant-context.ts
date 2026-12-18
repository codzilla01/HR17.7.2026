import { ForbiddenException } from '@nestjs/common';
import type { Request } from 'express';

export interface AuthenticatedRequest extends Request {
  user?: { id: string; tenantId: string; roles: string[]; permissions: string[] };
}
export function requireTenant(request: AuthenticatedRequest): string {
  const tenantId = request.user?.tenantId;
  if (!tenantId) throw new ForbiddenException('Tenant context is required');
  return tenantId;
}