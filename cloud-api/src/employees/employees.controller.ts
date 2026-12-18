import { Body, Controller, Get, Post, Req, UseGuards, ForbiddenException } from '@nestjs/common';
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
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateEmployeeDto) {
    if (!req.user?.permissions.includes('employees:create')) throw new ForbiddenException();
    return this.prisma.employee.create({ data: { ...dto, tenantId: requireTenant(req) } });
  }
}