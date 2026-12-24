import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthenticatedRequest, requireTenant } from './tenant-context';

@Controller('tenants')
@UseGuards(JwtAuthGuard)
export class TenantsController {
  constructor(private readonly prisma: PrismaService) {}
  @Get('me')
  me(@Req() req: AuthenticatedRequest) {
    const tenantId = requireTenant(req);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.tenant.findUnique({
        where: { id: tenantId },
        select: { id: true, name: true, slug: true, status: true, createdAt: true },
      }),
    );
  }
}
