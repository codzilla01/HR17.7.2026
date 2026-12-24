import { Body, Controller, Get, Post, Req, UseGuards, ForbiddenException, BadRequestException } from '@nestjs/common';
import { IsEmail, IsOptional, IsString, MinLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.module';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthenticatedRequest, requireTenant } from '../tenants/tenant-context';
class CreateEmployeeDto {
  @IsString() @MinLength(2) code!: string;
  @IsString() @MinLength(2) name!: string;
  @IsOptional() @IsString() branchId?: string;
  @IsOptional() @IsEmail() email?: string;
}
@Controller('employees')
@UseGuards(JwtAuthGuard)
export class EmployeesController {
  constructor(private readonly prisma: PrismaService) {}
  @Get()
  list(@Req() req: AuthenticatedRequest) {
    const tenantId = requireTenant(req);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.employee.findMany({ where: { tenantId }, orderBy: { name: 'asc' } }),
    );
  }
  @Post()
  async create(@Req() req: AuthenticatedRequest, @Body() dto: CreateEmployeeDto) {
    if (!req.user?.permissions.includes('employees:create')) throw new ForbiddenException();
    const tenantId = requireTenant(req);
    return this.prisma.withTenant(tenantId, async (tx) => {
      if (dto.branchId) {
        const branch = await tx.branch.findFirst({
          where: { id: dto.branchId, tenantId }, select: { id: true },
        });
        if (!branch) throw new BadRequestException('Branch does not belong to this tenant');
      }
      const employee = await tx.employee.create({ data: { ...dto, tenantId } });
      await tx.auditLog.create({
        data: {
          tenantId, actorId: req.user!.id, action: 'CREATE', resource: 'Employee',
          resourceId: employee.id, ipAddress: req.ip,
        },
      });
      return employee;
    });
  }
}
