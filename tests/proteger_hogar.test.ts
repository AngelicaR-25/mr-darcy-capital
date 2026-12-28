// 0004_proteger_hogar.sql: la última persona no puede salir del hogar.
import { describe, expect, it } from 'vitest'
import { A, B, migrations, newDb, sqlOf } from './db'

const MENSAJE = 'Eres la única persona del hogar; no puedes salir'

describe('base con datos anteriores a 0004', () => {
  it('antes borraba el hogar; después rechaza la salida y conserva todo', async () => {
    const { db, as } = await newDb(migrations().slice(0, 3))
    await as(A, `select create_household('Casa','Persona A')`)
    const [h] = await as(A, 'select id from households')
    await as(
      A,
      `insert into transactions(household_id,kind,amount,date,category_id) values('${h.id}','expense',500,'2026-12-01',(select id from categories where name='Mercado'))`,
    )
    await db.exec(sqlOf('0004_proteger_hogar.sql'))
    await expect(as(A, 'select leave_household()')).rejects.toThrow(MENSAJE)
    expect((await db.query<any>('select count(*)::int n from households')).rows[0].n).toBe(1)
    expect((await db.query<any>('select count(*)::int n from members')).rows[0].n).toBe(1)
    expect((await db.query<any>('select count(*)::int n from transactions')).rows[0].n).toBe(1)
    expect((await db.query<any>('select count(*)::int n from categories')).rows[0].n).toBe(11)
  }, 60000)
})

describe('con las migraciones aplicadas', () => {
  it('con más de una persona se puede salir, y la administración pasa a otra', async () => {
    const { db, as } = await newDb()
    await as(A, `select create_household('Casa','Persona A')`)
    const [h] = await as(A, 'select invite_code from households')
    await as(B, `select join_household('${h.invite_code}','Persona B')`)
    await as(A, 'select leave_household()') // A es la administradora
    expect((await as(B, 'select role from members'))[0].role).toBe('owner')
    expect((await db.query<any>('select count(*)::int n from members')).rows[0].n).toBe(1)
    await expect(as(B, 'select leave_household()')).rejects.toThrow(MENSAJE)
  }, 60000)

  it('quien no pertenece a ningún hogar no recibe error', async () => {
    const { as } = await newDb()
    await as(A, 'select leave_household()')
  }, 60000)

  it('conserva security definer, search_path vacío y los permisos', async () => {
    const { db } = await newDb()
    const fn = (await db.query<any>(`select prosecdef, proconfig from pg_proc where proname = 'leave_household'`))
      .rows[0]
    expect(fn.prosecdef).toBe(true)
    expect(fn.proconfig).toContain('search_path=""')
    const can = async (role: string) =>
      (await db.query<any>(`select has_function_privilege('${role}', 'public.leave_household()', 'EXECUTE') as ok`))
        .rows[0].ok
    expect(await can('authenticated')).toBe(true)
    expect(await can('anon')).toBe(false)
  }, 60000)
})
