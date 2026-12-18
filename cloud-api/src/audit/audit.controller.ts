import { Controller, Get, Req, UseGuards, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthenticatedRequest, requireTenant } from '../tenants/tenant-context';
@Controller('audit-logs')
@UseGuards(JwtAuthGuard)
export class AuditController {
  constructor(private readonly prisma: PrismaService) {}
  @Get()
  list(@Req() req: AuthenticatedRequest) {
    if (!req.user?.permissions.includes('audit:read')) throw new ForbiddenException();
    return this.prisma.auditLog.findMany({ where: { tenantId: requireTenant(req) }, orderBy: { createdAt: 'desc' }, take: 100 });
  }
}