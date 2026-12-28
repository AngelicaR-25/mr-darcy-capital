// Aplica todas las migraciones en orden en un Postgres embebido y comprueba los permisos reales.
import { beforeAll, expect, it } from 'vitest'
import { A, B, C, newDb } from './db'

let db: Awaited<ReturnType<typeof newDb>>['db']
let as: Awaited<ReturnType<typeof newDb>>['as']
beforeAll(async () => {
  ;({ db, as } = await newDb())
}, 60000)

it('aísla hogares y controla la membresía', async () => {
  await as(A, `select create_household('Casa','Persona A')`)
  await as(C, `select create_household('Otra','Persona C')`)
  const [h] = await as(A, 'select * from households')
  const [cat] = await as(A, `select * from categories where name='Mercado'`)
  await as(
    A,
    `insert into transactions(household_id,kind,amount,date,category_id) values('${h.id}','expense',500,'2026-12-01','${cat.id}')`,
  )

  // Otra casa no ve ni escribe
  expect(await as(C, 'select * from transactions')).toHaveLength(0)
  expect(await as(C, 'select * from households')).toHaveLength(1)
  await expect(
    as(
      C,
      `insert into transactions(household_id,kind,amount,date,category_id) values('${h.id}','expense',1,'2026-12-01','${cat.id}')`,
    ),
  ).rejects.toThrow(/row-level/)
  const [hc] = await as(C, 'select * from households')
  await expect(
    as(
      C,
      `insert into transactions(household_id,kind,amount,date,category_id) values('${hc.id}','expense',1,'2026-12-01','${cat.id}')`,
    ),
  ).rejects.toThrow(/foreign key/)
  expect(await as(C, `update transactions set amount=9 returning id`)).toHaveLength(0)
  expect(await as(C, `delete from transactions returning id`)).toHaveLength(0)

  // Nadie se agrega a la fuerza ni cambia de hogar una fila
  await expect(as(B, `insert into members(user_id,household_id,name) values('${B}','${h.id}','x')`)).rejects.toThrow(
    /permission/,
  )
  await expect(as(A, `update transactions set household_id='${hc.id}'`)).rejects.toThrow(/permission/)
  await expect(as(B, `select join_household('MALO','B')`)).rejects.toThrow(/código/)

  // Invitación de un solo uso
  await as(B, `select join_household('${h.invite_code.toLowerCase()}','Persona B')`)
  expect(await as(B, 'select * from transactions')).toHaveLength(1)
  expect((await as(A, 'select * from households'))[0].invite_code).not.toBe(h.invite_code)

  // Administración
  await expect(as(B, `select remove_member('${A}')`)).rejects.toThrow(/administra/)
  await as(C, `select remove_member('${B}')`)
  expect(await as(A, 'select * from members')).toHaveLength(2)
  await as(A, 'select leave_household()')
  expect((await as(B, 'select role from members'))[0].role).toBe('owner')
  expect(await as(A, 'select * from transactions')).toHaveLength(0)
  // La última persona no puede salir y no se borra nada (0004)
  await expect(as(B, 'select leave_household()')).rejects.toThrow('Eres la única persona del hogar; no puedes salir')
  expect((await db.query('select * from households')).rows).toHaveLength(2)
  expect((await db.query('select * from members where user_id = $1', [B])).rows).toHaveLength(1)
  expect((await db.query('select * from transactions')).rows).toHaveLength(1)
})

it('rechaza movimientos incoherentes y al rol anónimo', async () => {
  const [h] = await as(C, 'select * from households')
  await expect(
    as(C, `insert into transactions(household_id,kind,amount,date) values('${h.id}','expense',5,'2026-12-01')`),
  ).rejects.toThrow(/check/)
  await db.exec('set role anon')
  await expect(db.query('select * from transactions')).rejects.toThrow(/permission/)
  await expect(db.query(`select create_household('x','y')`)).rejects.toThrow(/permission/)
  await db.exec('reset role')
})

it('el servidor fecha el saldo solo cuando cambia', async () => {
  const [h] = await as(C, 'select * from households')
  await as(C, `insert into debts(household_id,name,kind,balance) values('${h.id}','T','card',100)`)
  const at = async () => +(await as(C, 'select balance_at from debts'))[0].balance_at
  const a = await at()
  await new Promise((r) => setTimeout(r, 15))
  await as(C, `update debts set name='U'`)
  expect(await at()).toBe(a)
  await as(C, `update debts set balance=50`)
  expect(await at()).toBeGreaterThan(a)
})
