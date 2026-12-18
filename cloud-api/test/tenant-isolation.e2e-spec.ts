import { ForbiddenException } from '@nestjs/common';
import { requireTenant } from '../src/tenants/tenant-context';
describe('Multi-tenant isolation contract', () => {
  it('never accepts tenantId from request body as authority', () => {
    const req = { user: { id: 'u1', tenantId: 'tenant-a', roles: [], permissions: [] }, body: { tenantId: 'tenant-b' } } as any;
    expect(requireTenant(req)).toBe('tenant-a');
  });
  it('rejects requests without authenticated tenant context', () => {
    expect(() => requireTenant({ user: null } as any)).toThrow(ForbiddenException);
  });
});