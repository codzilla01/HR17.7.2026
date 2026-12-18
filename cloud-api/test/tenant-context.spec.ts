import { ForbiddenException } from '@nestjs/common';
import { requireTenant } from '../src/tenants/tenant-context';
describe('Tenant context boundary', () => {
  it('requires a verified tenant identity', () => {
    expect(() => requireTenant({ user: undefined } as any)).toThrow(ForbiddenException);
  });
  it('uses tenant identity from authenticated request, not caller input', () => {
    const request = { user: { id: 'user-a', tenantId: 'tenant-a', roles: [], permissions: [] }, body: { tenantId: 'tenant-b' } } as any;
    expect(requireTenant(request)).toBe('tenant-a');
  });
});