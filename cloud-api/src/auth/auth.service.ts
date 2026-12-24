import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.module';

const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const JWT_ISSUER = 'hrms-cloud-api';
const JWT_AUDIENCE = 'hrms-cloud';

type UserWithRoles = {
  id: string;
  tenantId: string;
  passwordHash: string;
  status: string;
  authVersion: number;
  userRoles: Array<{
    role: {
      name: string;
      permissions: Array<{ permission: { key: string } }>;
    };
  }>;
};

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  private hashJti(jti: string) {
    return createHash('sha256').update(jti).digest('hex');
  }

  private async signAccessToken(user: UserWithRoles) {
    const roles = user.userRoles.map((entry) => entry.role.name);
    const permissions = [...new Set(
      user.userRoles.flatMap((entry) => entry.role.permissions.map((p) => p.permission.key)),
    )];
    return this.jwt.signAsync({
      sub: user.id,
      tenantId: user.tenantId,
      authVersion: user.authVersion,
      roles,
      permissions,
      token_use: 'access',
    });
  }

  private async signRefreshToken(userId: string, tenantId: string, jti: string) {
    return this.jwt.signAsync(
      { sub: userId, tenantId, jti, token_use: 'refresh' },
      {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
        expiresIn: '7d',
        algorithm: 'HS256',
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      },
    );
  }

  async login(email: string, password: string, tenantSlug: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { slug: tenantSlug },
      select: { id: true, status: true },
    });
    if (!tenant || tenant.status === 'SUSPENDED') {
      throw new UnauthorizedException('Invalid credentials');
    }

    const user = await this.prisma.withTenant(tenant.id, (tx) =>
      tx.user.findUnique({
        where: { tenantId_email: { tenantId: tenant.id, email: email.trim().toLowerCase() } },
        include: {
          userRoles: {
            include: {
              role: { include: { permissions: { include: { permission: true } } } },
            },
          },
        },
      }),
    ) as UserWithRoles | null;

    if (!user || user.status !== 'ACTIVE' || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const familyId = randomUUID();
    const jti = randomUUID();
    const refreshToken = await this.signRefreshToken(user.id, tenant.id, jti);
    await this.prisma.withTenant(tenant.id, (tx) =>
      tx.refreshSession.create({
        data: {
          tenantId: tenant.id,
          userId: user.id,
          familyId,
          tokenHash: this.hashJti(jti),
          expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
        },
      }),
    );

    return {
      accessToken: await this.signAccessToken(user),
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: this.config.get<string>('JWT_ACCESS_TTL') ?? '10m',
    };
  }

  async refresh(refreshToken: string) {
    let payload: any;
    try {
      payload = await this.jwt.verifyAsync(refreshToken, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
        algorithms: ['HS256'],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
        ignoreExpiration: true,
      });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
    if (payload.token_use !== 'refresh' || !payload.sub || !payload.tenantId || !payload.jti) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const now = new Date();
    const nextJti = randomUUID();
    const nextSessionId = randomUUID();
    const nextRefreshToken = await this.signRefreshToken(payload.sub, payload.tenantId, nextJti);

    const result = await this.prisma.withTenant(payload.tenantId, async (tx) => {
      const current = await tx.refreshSession.findUnique({
        where: { tokenHash: this.hashJti(payload.jti) },
      });
      if (!current || current.userId !== payload.sub || current.tenantId !== payload.tenantId) {
        return { kind: 'invalid' as const };
      }

      if (current.revokedAt) {
        // A revoked token was replayed: revoke every still-live token in its family.
        await tx.refreshSession.updateMany({
          where: { familyId: current.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        return { kind: 'reused' as const };
      }
      if (current.expiresAt <= now || (typeof payload.exp === 'number' && payload.exp * 1000 <= now.getTime())) {
        await tx.refreshSession.updateMany({
          where: { id: current.id, revokedAt: null },
          data: { revokedAt: now },
        });
        return { kind: 'invalid' as const };
      }

      const tenant = await tx.tenant.findUnique({ where: { id: payload.tenantId }, select: { status: true } });
      const user = await tx.user.findFirst({
        where: { id: payload.sub, status: 'ACTIVE' },
        include: {
          userRoles: {
            include: {
              role: { include: { permissions: { include: { permission: true } } } },
            },
          },
        },
      }) as UserWithRoles | null;

      if (!tenant || tenant.status === 'SUSPENDED' || !user) {
        await tx.refreshSession.updateMany({
          where: { familyId: current.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        return { kind: 'invalid' as const };
      }

      const rotated = await tx.refreshSession.updateMany({
        where: { id: current.id, revokedAt: null },
        data: { revokedAt: now, replacedById: nextSessionId },
      });
      if (rotated.count !== 1) {
        await tx.refreshSession.updateMany({
          where: { familyId: current.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        return { kind: 'reused' as const };
      }

      await tx.refreshSession.create({
        data: {
          id: nextSessionId,
          tenantId: payload.tenantId,
          userId: payload.sub,
          familyId: current.familyId,
          tokenHash: this.hashJti(nextJti),
          expiresAt: new Date(now.getTime() + REFRESH_TTL_MS),
        },
      });
      return { kind: 'ok' as const, user };
    });

    if (result.kind !== 'ok') throw new UnauthorizedException('Refresh session is invalid or has been revoked');
    return {
      accessToken: await this.signAccessToken(result.user),
      refreshToken: nextRefreshToken,
      tokenType: 'Bearer',
      expiresIn: this.config.get<string>('JWT_ACCESS_TTL') ?? '10m',
    };
  }

  async logout(refreshToken?: string) {
    if (!refreshToken) return;
    try {
      const payload: any = await this.jwt.verifyAsync(refreshToken, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
        algorithms: ['HS256'],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
        ignoreExpiration: true,
      });
      if (payload.token_use !== 'refresh' || !payload.sub || !payload.tenantId || !payload.jti) return;
      await this.prisma.withTenant(payload.tenantId, async (tx) => {
        const session = await tx.refreshSession.findUnique({
          where: { tokenHash: this.hashJti(payload.jti) },
        });
        if (session && session.userId === payload.sub) {
          await tx.refreshSession.updateMany({
            where: { familyId: session.familyId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }
      });
    } catch {
      // Logout is intentionally idempotent; the browser cookie is cleared by the controller.
    }
  }
}
