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
    const tenantId = requireTenant(req);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.auditLog.findMany({
        where: { tenantId }, orderBy: { createdAt: 'desc' }, take: 100,
      }),
    );
  }
}
