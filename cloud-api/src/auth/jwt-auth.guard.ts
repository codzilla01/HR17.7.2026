import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest();
    const header = request.headers.authorization ?? '';
    if (!header.startsWith('Bearer ')) throw new UnauthorizedException();
    try {
      const payload = await this.jwt.verifyAsync(header.slice(7));
      if (!payload.sub || !payload.tenantId) throw new Error('Missing identity claims');
      request.user = { id: payload.sub, tenantId: payload.tenantId, roles: payload.roles ?? [], permissions: payload.permissions ?? [] };
      return true;
    } catch { throw new UnauthorizedException('Invalid or expired access token'); }
  }
}