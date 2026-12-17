import { beforeEach, describe, expect, it } from 'vitest'
import { getRepositories, listCompanies, resetWorld } from './index'
import { can } from '@/lib/permissions'
import { computeWorkOrderTotal } from '@/lib/costs'
import { userSchema } from '@/data/schema'
import type { User } from '@/data/schema'

async function companyIds(): Promise<{ myga: string; hc: string }> {
  const companies = await listCompanies()
  const myga = companies.find((c) => c.name === 'MYGA Irrigation')
  const hc = companies.find((c) => c.name === 'Hill Country Sprinkler Co.')
  if (!myga || !hc) throw new Error('mock companies not seeded')
  return { myga: myga.id, hc: hc.id }
}

beforeEach(() => {
  resetWorld()
})

describe('tenant isolation', () => {
  it('lists exactly two companies sorted by name', async () => {
    const companies = await listCompanies()
    expect(companies).toHaveLength(2)
    expect(companies.map((c) => c.name)).toEqual(
      [...companies.map((c) => c.name)].sort(),
    )
  })

  it('users, properties and zones never leak across tenants', async () => {
    const { myga, hc } = await companyIds()
    const mygaRepos = await getRepositories(myga)
    const hcRepos = await getRepositories(hc)

    const [mygaUsers, hcUsers] = await Promise.all([
      mygaRepos.users.list(),
      hcRepos.users.list(),
    ])
    expect(mygaUsers.length).toBeGreaterThan(0)
    expect(mygaUsers.every((u) => u.companyId === myga)).toBe(true)
    expect(hcUsers.every((u) => u.companyId === hc)).toBe(true)
    const mygaIds = new Set(mygaUsers.map((u) => u.id))
    expect(hcUsers.some((u) => mygaIds.has(u.id))).toBe(false)

    const [mygaZones, hcZones] = await Promise.all([
      mygaRepos.zones.list(),
      hcRepos.zones.list(),
    ])
    expect(mygaZones.every((z) => z.companyId === myga)).toBe(true)
    expect(hcZones.every((z) => z.companyId === hc)).toBe(true)
    const mygaZoneIds = new Set(mygaZones.map((z) => z.id))
    expect(hcZones.some((z) => mygaZoneIds.has(z.id))).toBe(false)
  })

  it('updates and deletes stay inside one tenant', async () => {
    const { myga, hc } = await companyIds()
    const mygaRepos = await getRepositories(myga)
    const hcRepos = await getRepositories(hc)

    const users = await mygaRepos.users.list()
    const target = users[0]
    await mygaRepos.users.update(target.id, { name: 'Updated Name' })

    const after = await mygaRepos.users.get(target.id)
    expect(after?.name).toBe('Updated Name')

    const hcUsers = await hcRepos.users.list()
    expect(hcUsers.some((u) => u.id === target.id)).toBe(false)

    await mygaRepos.users.remove(target.id)
    expect(await mygaRepos.users.get(target.id)).toBeUndefined()
    // Deletion in one tenant does not touch the other.
    expect((await hcRepos.users.list()).length).toBe(hcUsers.length)
  })
})

describe('repository validation', () => {
  it('rejects a create with an invalid record', async () => {
    const { myga } = await companyIds()
    const repos = await getRepositories(myga)
    await expect(
      repos.users.create({
        id: crypto.randomUUID(),
        companyId: myga,
        name: 'Bad',
        email: 'not-an-email',
        role: 'tech',
        active: true,
        createdAt: '2026-12-15T12:00:00Z',
      }),
    ).rejects.toThrow()
  })

  it('rejects duplicate ids', async () => {
    const { myga } = await companyIds()
    const repos = await getRepositories(myga)
    const users = await repos.users.list()
    const existing = users[0]
    await expect(repos.users.create({ ...existing })).rejects.toThrow()
  })

  it('throws when updating an unknown id', async () => {
    const { myga } = await companyIds()
    const repos = await getRepositories(myga)
    await expect(
      repos.users.update(crypto.randomUUID(), { name: 'ghost' }),
    ).rejects.toThrow()
  })

  it('reads return clones — mutating them does not affect stored data', async () => {
    const { myga } = await companyIds()
    const repos = await getRepositories(myga)
    const users = await repos.users.list()
    const target = users[0]
    target.name = 'Hacked via clone'
    const after = await repos.users.get(target.id)
    expect(after?.name).not.toBe('Hacked via clone')
  })
})

describe('permissions matrix', () => {
  function makeUser(role: User['role'], overrides: Partial<User> = {}): User {
    return userSchema.parse({
      id: crypto.randomUUID(),
      companyId: crypto.randomUUID(),
      name: 'Test',
      email: 'test@example.com',
      role,
      active: true,
      createdAt: '2026-12-15T12:00:00Z',
      ...overrides,
    })
  }

  const permissions = [
    'users.manage',
    'zones.edit',
    'properties.manage',
    'workOrders.create',
    'workOrders.assign',
    'workOrders.close',
    'parts.adjustStock',
    'reports.view',
    'company.settings',
  ] as const

  it('owner has every permission', () => {
    const owner = makeUser('owner')
    for (const permission of permissions) {
      expect(can(owner, permission), permission).toBe(true)
    }
  })

  it('manager has everything except company settings', () => {
    const manager = makeUser('manager')
    for (const permission of permissions) {
      if (permission === 'company.settings') {
        expect(can(manager, permission)).toBe(false)
      } else {
        expect(can(manager, permission), permission).toBe(true)
      }
    }
  })

  it('tech has only zones.edit, workOrders.create and reports.view', () => {
    const tech = makeUser('tech')
    for (const permission of permissions) {
      const allowed =
        permission === 'zones.edit' ||
        permission === 'workOrders.create' ||
        permission === 'reports.view'
      expect(can(tech, permission), permission).toBe(allowed)
    }
  })

  it('inactive users are denied everything', () => {
    for (const role of ['owner', 'manager', 'tech'] as const) {
      const user = makeUser(role, { active: false })
      for (const permission of permissions) {
        expect(can(user, permission), `${role}:${permission}`).toBe(false)
      }
    }
  })
})

describe('work order totals', () => {
  it('computes parts + labor in cents', async () => {
    const { myga } = await companyIds()
    const repos = await getRepositories(myga)
    const [workOrders, parts] = await Promise.all([
      repos.workOrders.list(),
      repos.parts.list(),
    ])
    const partsById = new Map(parts.map((p) => [p.id, p]))

    const totalsMatch = workOrders.every((wo) => {
      const total = computeWorkOrderTotal(wo, partsById)
      const partsCost = wo.parts.reduce((sum, line) => {
        const part = partsById.get(line.partId)
        return part == null ? sum : sum + line.quantity * part.unitPrice
      }, 0)
      const expected =
        Math.round((partsCost + wo.laborHours * wo.laborRate) * 100) / 100
      return total === expected
    })
    expect(totalsMatch).toBe(true)
  })

  it('throws on an unknown part id', async () => {
    const { myga } = await companyIds()
    const repos = await getRepositories(myga)
    const workOrders = await repos.workOrders.list()
    const partsById = new Map((await repos.parts.list()).map((p) => [p.id, p]))
    const broken = {
      ...workOrders[0],
      parts: [{ partId: 'ghost-part', quantity: 1 }],
    }
    expect(() => computeWorkOrderTotal(broken, partsById)).toThrow()
  })
})
