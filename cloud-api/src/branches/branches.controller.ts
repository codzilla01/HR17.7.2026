import { Body, Controller, Get, Post, Req, UseGuards, ForbiddenException } from '@nestjs/common';
import { IsString, MinLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.module';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthenticatedRequest, requireTenant } from '../tenants/tenant-context';

class CreateBranchDto {
  @IsString() @MinLength(2) name!: string;
  @IsString() @MinLength(2) code!: string;
}
@Controller('branches')
@UseGuards(JwtAuthGuard)
export class BranchesController {
  constructor(private readonly prisma: PrismaService) {}
  @Get()
  list(@Req() req: AuthenticatedRequest) {
    return this.prisma.branch.findMany({ where: { tenantId: requireTenant(req) }, orderBy: { name: 'asc' } });
  }
  @Post()
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateBranchDto) {
    if (!req.user?.permissions.includes('branches:create')) throw new ForbiddenException();
    return this.prisma.branch.create({ data: { ...dto, tenantId: requireTenant(req) } });
  }
}