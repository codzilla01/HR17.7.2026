import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from '../src/auth/auth.service';

describe('AuthService refresh-token lifecycle', () => {
  const tenantId = '11111111-1111-4111-8111-111111111111';
  const userId = '22222222-2222-4222-8222-222222222222';
  const familyId = '33333333-3333-4333-8333-333333333333';
  const jti = '44444444-4444-4444-8444-444444444444';
  let service: AuthService;
  let prisma: any;
  let jwt: any;
  let config: any;
  let tx: any;

  beforeEach(() => {
    tx = {
      refreshSession: {
        findUnique: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        create: jest.fn().mockResolvedValue({}),
      },
      tenant: { findUnique: jest.fn().mockResolvedValue({ status: 'ACTIVE' }) },
      user: {
        findFirst: jest.fn().mockResolvedValue({
          id: userId, tenantId, status: 'ACTIVE', authVersion: 0, userRoles: [],
        }),
      },
    };
    prisma = {
      withTenant: jest.fn((_tenantId: string, callback: (transaction: any) => Promise<any>) => callback(tx)),
    };
    jwt = {
      verifyAsync: jest.fn().mockResolvedValue({
        sub: userId, tenantId, jti, token_use: 'refresh',
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
      signAsync: jest.fn().mockResolvedValue('signed-token'),
    };
    config = {
      getOrThrow: jest.fn().mockReturnValue('a-distinct-secret-with-at-least-32-characters'),
      get: jest.fn().mockReturnValue('10m'),
    };
    service = new AuthService(prisma, jwt, config);
  });

  it('rotates a valid refresh token and revokes the old session atomically', async () => {
    tx.refreshSession.findUnique.mockResolvedValue({
      id: '55555555-5555-4555-8555-555555555555',
      tenantId, userId, familyId, tokenHash: 'stored-hash',
      expiresAt: new Date(Date.now() + 60_000), revokedAt: null,
    });

    const result = await service.refresh('presented-refresh-token');

    expect(result.accessToken).toBe('signed-token');
    expect(result.refreshToken).toBe('signed-token');
    expect(tx.refreshSession.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: '55555555-5555-4555-8555-555555555555', revokedAt: null },
    }));
    expect(tx.refreshSession.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ tenantId, userId, familyId }),
    }));
  });

  it('detects reuse of a revoked refresh token and revokes its active token family', async () => {
    tx.refreshSession.findUnique.mockResolvedValue({
      id: '55555555-5555-4555-8555-555555555555',
      tenantId, userId, familyId, tokenHash: 'stored-hash',
      expiresAt: new Date(Date.now() + 60_000), revokedAt: new Date(),
    });

    await expect(service.refresh('replayed-refresh-token')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(tx.refreshSession.updateMany).toHaveBeenCalledWith({
      where: { familyId, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(tx.refreshSession.create).not.toHaveBeenCalled();
  });

  it('rejects tokens signed for another purpose', async () => {
    jwt.verifyAsync.mockResolvedValue({ sub: userId, tenantId, jti, token_use: 'access' });
    await expect(service.refresh('access-token')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.withTenant).not.toHaveBeenCalled();
  });
});
