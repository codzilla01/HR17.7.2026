import { PrismaClient } from '@prisma/client';

const databaseConfigured = Boolean(process.env.DATABASE_URL);
const prisma = new PrismaClient();

async function asTenant<T>(tenantId: string, work: (tx: any) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
    return work(tx);
  });
}

const tenantIsolationSuite = databaseConfigured ? describe : describe.skip;

tenantIsolationSuite('PostgreSQL tenant isolation (real RLS + composite FKs)', () => {
  let tenantA: { id: string };
  let tenantB: { id: string };
  let branchA: { id: string };
  let branchB: { id: string };

  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    tenantA = await prisma.tenant.create({ data: { name: 'Tenant A', slug: `tenant-a-${Date.now()}-${Math.random()}` } });
    tenantB = await prisma.tenant.create({ data: { name: 'Tenant B', slug: `tenant-b-${Date.now()}-${Math.random()}` } });
    branchA = await asTenant(tenantA.id, (tx) =>
      tx.branch.create({ data: { tenantId: tenantA.id, name: 'A Branch', code: 'A-1' } }),
    );
    branchB = await asTenant(tenantB.id, (tx) =>
      tx.branch.create({ data: { tenantId: tenantB.id, name: 'B Branch', code: 'B-1' } }),
    );
  });

  afterEach(async () => {
    if (tenantA?.id && tenantB?.id) {
      await prisma.tenant.deleteMany({ where: { id: { in: [tenantA.id, tenantB.id] } } });
    }
  });

  afterAll(async () => {
    if (databaseConfigured) await prisma.$disconnect();
  });

  it('does not expose another tenant rows even without an explicit tenant filter', async () => {
    const visible = await asTenant(tenantA.id, (tx) => tx.branch.findMany());
    expect(visible.map((row: { id: string }) => row.id)).toEqual([branchA.id]);
    expect(visible.some((row: { id: string }) => row.id === branchB.id)).toBe(false);
  });

  it('rejects inserting a row with another tenantId through PostgreSQL WITH CHECK', async () => {
    await expect(
      asTenant(tenantA.id, (tx) =>
        tx.branch.create({ data: { tenantId: tenantB.id, name: 'Injected', code: 'INJECTED' } }),
      ),
    ).rejects.toThrow();
  });

  it('rejects linking an employee to a branch owned by another tenant', async () => {
    await expect(
      asTenant(tenantA.id, (tx) =>
        tx.employee.create({
          data: { tenantId: tenantA.id, branchId: branchB.id, code: 'EMP-X', name: 'Cross Tenant' },
        }),
      ),
    ).rejects.toThrow();
  });

  it('rejects assigning a role from another tenant to a user', async () => {
    const userA = await asTenant(tenantA.id, (tx) =>
      tx.user.create({
        data: { tenantId: tenantA.id, email: 'user@tenant-a.test', passwordHash: 'test-hash', status: 'ACTIVE' },
      }),
    );
    const roleB = await asTenant(tenantB.id, (tx) =>
      tx.role.create({ data: { tenantId: tenantB.id, name: 'Tenant B Admin' } }),
    );

    await expect(
      asTenant(tenantA.id, (tx) =>
        tx.userRole.create({ data: { tenantId: tenantA.id, userId: userA.id, roleId: roleB.id } }),
      ),
    ).rejects.toThrow();
  });
});
