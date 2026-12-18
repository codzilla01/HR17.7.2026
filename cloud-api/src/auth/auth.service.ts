import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.module';

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService, private readonly jwt: JwtService) {}
  async login(email: string, password: string, tenantSlug: string) {
    const tenant = await this.prisma.tenant.findUnique({ where: { slug: tenantSlug } });
    if (!tenant || tenant.status === 'SUSPENDED') throw new UnauthorizedException('Invalid credentials');
    const user = await this.prisma.user.findUnique({ where: { tenantId_email: { tenantId: tenant.id, email: email.toLowerCase() } } });
    if (!user || user.status !== 'ACTIVE' || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const roles = await this.prisma.userRole.findMany({ where: { userId: user.id }, include: { role: { include: { permissions: { include: { permission: true } } } } } });
    const permissions = [...new Set(roles.flatMap(x => x.role.permissions.map(p => p.permission.key)))];
    const accessToken = await this.jwt.signAsync({ sub: user.id, tenantId: tenant.id, roles: roles.map(x => x.role.name), permissions });
    return { accessToken, tokenType: 'Bearer', expiresIn: process.env.JWT_ACCESS_TTL ?? '15m' };
  }
}