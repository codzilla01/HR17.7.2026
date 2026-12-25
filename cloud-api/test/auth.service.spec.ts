import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from '../src/auth/auth.service';
import * as bcrypt from 'bcryptjs';

jest.mock('bcryptjs', () => ({ compare: jest.fn() }));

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
      tenant: { findUnique: jest.fn() },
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


describe('AuthService login', () => {
  const tenantId = '11111111-1111-4111-8111-111111111111';
  const userId = '22222222-2222-4222-8222-222222222222';
  let service: AuthService;
  let prisma: any;
  let jwt: any;
  let config: any;
  let tx: any;

  beforeEach(() => {
    tx = {
      user: { findUnique: jest.fn() },
      refreshSession: { create: jest.fn().mockResolvedValue({}) },
    };
    prisma = {
      tenant: { findUnique: jest.fn().mockResolvedValue({ id: tenantId, status: 'ACTIVE' }) },
      withTenant: jest.fn((_tenantId: string, callback: (transaction: any) => Promise<any>) => callback(tx)),
    };
    jwt = { signAsync: jest.fn().mockResolvedValue('signed-token') };
    config = {
      getOrThrow: jest.fn().mockReturnValue('a-distinct-secret-with-at-least-32-characters'),
      get: jest.fn().mockReturnValue('10m'),
    };
    service = new AuthService(prisma, jwt, config);
    (bcrypt.compare as jest.Mock).mockReset().mockResolvedValue(true);
  });

  it('authenticates within the selected tenant and stores only a refresh-token hash', async () => {
    tx.user.findUnique.mockResolvedValue({
      id: userId, tenantId, passwordHash: 'bcrypt-hash', status: 'ACTIVE',
      authVersion: 0, userRoles: [],
    });

    const result = await service.login(' OWNER@EXAMPLE.TEST ', 'correct-password', 'tenant-a');

    expect(prisma.tenant.findUnique).toHaveBeenCalledWith({
      where: { slug: 'tenant-a' }, select: { id: true, status: true },
    });
    expect(prisma.withTenant).toHaveBeenCalledWith(tenantId, expect.any(Function));
    expect(tx.user.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { tenantId_email: { tenantId, email: 'owner@example.test' } },
    }));
    expect(tx.refreshSession.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ tenantId, userId, tokenHash: expect.any(String) }),
    }));
    expect(result.accessToken).toBe('signed-token');
    expect(result.refreshToken).toBe('signed-token');
  });

  it('rejects login for a suspended tenant before looking up users', async () => {
    prisma.tenant.findUnique.mockResolvedValue({ id: tenantId, status: 'SUSPENDED' });
    await expect(service.login('owner@example.test', 'password', 'tenant-a'))
      .rejects.toBeInstanceOf(UnauthorizedException);
    expect(tx.user.findUnique).not.toHaveBeenCalled();
    expect(tx.refreshSession.create).not.toHaveBeenCalled();
  });


  it('rejects an incorrect password without creating a refresh session', async () => {
    tx.user.findUnique.mockResolvedValue({
      id: userId, tenantId, passwordHash: 'bcrypt-hash', status: 'ACTIVE',
      authVersion: 0, userRoles: [],
    });
    (bcrypt.compare as jest.Mock).mockResolvedValue(false);
    await expect(service.login('owner@example.test', 'wrong-password', 'tenant-a'))
      .rejects.toBeInstanceOf(UnauthorizedException);
    expect(tx.refreshSession.create).not.toHaveBeenCalled();
  });

  it('rejects inactive users without creating a session', async () => {
    tx.user.findUnique.mockResolvedValue({
      id: userId, tenantId, passwordHash: 'bcrypt-hash', status: 'DISABLED',
      authVersion: 0, userRoles: [],
    });
    await expect(service.login('owner@example.test', 'password', 'tenant-a'))
      .rejects.toBeInstanceOf(UnauthorizedException);
    expect(tx.refreshSession.create).not.toHaveBeenCalled();
  });
});
