import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.module';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService, private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest();
    const header = request.headers.authorization ?? '';
    if (!header.startsWith('Bearer ')) throw new UnauthorizedException();

    let payload: any;
    try {
      payload = await this.jwt.verifyAsync(header.slice(7), {
        algorithms: ['HS256'],
        issuer: 'hrms-cloud-api',
        audience: 'hrms-cloud',
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    if (
      payload.token_use !== 'access' ||
      typeof payload.sub !== 'string' ||
      typeof payload.tenantId !== 'string' ||
      !Number.isInteger(payload.authVersion)
    ) {
      throw new UnauthorizedException('Invalid access token claims');
    }

    const current = await this.prisma.withTenant(payload.tenantId, async (tx) => {
      const [user, tenant] = await Promise.all([
        tx.user.findFirst({
          where: { id: payload.sub, status: 'ACTIVE' },
          select: { id: true, authVersion: true },
        }),
        tx.tenant.findUnique({ where: { id: payload.tenantId }, select: { status: true } }),
      ]);
      return { user, tenant };
    });

    if (
      !current.user ||
      current.user.authVersion !== payload.authVersion ||
      !current.tenant ||
      current.tenant.status === 'SUSPENDED'
    ) {
      throw new UnauthorizedException('Session is no longer valid');
    }

    request.user = {
      id: payload.sub,
      tenantId: payload.tenantId,
      roles: Array.isArray(payload.roles) ? payload.roles : [],
      permissions: Array.isArray(payload.permissions) ? payload.permissions : [],
    };
    return true;
  }
}
