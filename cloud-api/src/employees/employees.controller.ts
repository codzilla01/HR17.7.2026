import { Body, Controller, Get, Post, Req, UseGuards, ForbiddenException, BadRequestException } from '@nestjs/common';
import { IsOptional, IsString, MinLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.module';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthenticatedRequest, requireTenant } from '../tenants/tenant-context';
class CreateEmployeeDto {
  @IsString() @MinLength(2) code!: string;
  @IsString() @MinLength(2) name!: string;
  @IsOptional() @IsString() branchId?: string;
  @IsOptional() @IsString() email?: string;
}
@Controller('employees')
@UseGuards(JwtAuthGuard)
export class EmployeesController {
  constructor(private readonly prisma: PrismaService) {}
  @Get()
  list(@Req() req: AuthenticatedRequest) {
    return this.prisma.employee.findMany({ where: { tenantId: requireTenant(req) }, orderBy: { name: 'asc' } });
  }
  @Post()
  async create(@Req() req: AuthenticatedRequest, @Body() dto: CreateEmployeeDto) {
    if (!req.user?.permissions.includes('employees:create')) throw new ForbiddenException();
    const tenantId = requireTenant(req);
    if (dto.branchId) {
      const branch = await this.prisma.branch.findFirst({ where: { id: dto.branchId, tenantId }, select: { id: true } });
      if (!branch) throw new BadRequestException('Branch does not belong to this tenant');
    }
    return this.prisma.employee.create({ data: { ...dto, tenantId } });
  }
}