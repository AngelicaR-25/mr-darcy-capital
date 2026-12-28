// Reglas de 0002_integridad.sql, con las migraciones aplicadas en orden y sobre una base con datos.
import { beforeAll, describe, expect, it } from 'vitest'
import { A, migrations, newDb, sqlOf } from './db'

const TOPE = 1_000_000_000_000
type Db = Awaited<ReturnType<typeof newDb>>
// La consulta de revisión vive como comentario al inicio de 0002: se saca de ahí para probarla.
const reviewQuery = () => {
  const header = sqlOf('0002_integridad.sql')
    .split('\nbegin;')[0]
    .split('\n')
    .map((l) => l.replace(/^-- ?/, ''))
    .join('\n')
  return header.slice(header.search(/\bselect\b/)).match(/^[\s\S]*?;/)![0]
}

it('las migraciones se aplican en este orden', () => {
  expect(migrations()).toEqual([
    '0001_init.sql',
    '0002_integridad.sql',
    '0003_intereses.sql',
    '0004_proteger_hogar.sql',
  ])
})

describe('base nueva', () => {
  let as: Db['as'], h: string
  const id = async (q: string) => (await as(A, q))[0].id as string
  const tx = (kind: string, extra: string, cols: string) =>
    as(
      A,
      `insert into transactions(household_id,kind,amount,date,${cols}) values('${h}','${kind}',10,'2026-12-01',${extra})`,
    )
  let income: string, expense: string, card: string, loan: string, goal: string

  beforeAll(async () => {
    ;({ as } = await newDb())
    await as(A, `select create_household('Casa','Persona A')`)
    h = await id('select id from households')
    income = await id(`select id from categories where name='Salario'`)
    expense = await id(`select id from categories where name='Mercado'`)
    await as(
      A,
      `insert into debts(household_id,name,kind,balance) values('${h}','Tarjeta','card',0),('${h}','Crédito','loan',100)`,
    )
    card = await id(`select id from debts where kind='card'`)
    loan = await id(`select id from debts where kind='loan'`)
    await as(A, `insert into goals(household_id,name,target) values('${h}','Viaje',100)`)
    goal = await id('select id from goals')
  }, 60000)

  it('la categoría coincide con el tipo de movimiento', async () => {
    await tx('income', `'${income}'`, 'category_id')
    await tx('expense', `'${expense}'`, 'category_id')
    await expect(tx('income', `'${expense}'`, 'category_id')).rejects.toThrow(/no corresponde al tipo/)
    await expect(tx('expense', `'${income}'`, 'category_id')).rejects.toThrow(/no corresponde al tipo/)
    await expect(as(A, `update transactions set category_id='${income}' where kind='expense'`)).rejects.toThrow(
      /no corresponde al tipo/,
    )
  })

  it('un gasto con deuda solo admite tarjetas', async () => {
    await tx('expense', `'${expense}','${card}'`, 'category_id,debt_id')
    await expect(tx('expense', `'${expense}','${loan}'`, 'category_id,debt_id')).rejects.toThrow(
      /solo se puede pagar con una tarjeta/,
    )
    await expect(as(A, `update transactions set debt_id='${loan}' where debt_id='${card}'`)).rejects.toThrow(/tarjeta/)
    await tx('debt_payment', `'${loan}'`, 'debt_id') // pagar un crédito sigue siendo válido
  })

  describe('elementos archivados', () => {
    const cases = [
      [
        'categoría',
        'categories',
        () => expense,
        'expense',
        'category_id',
        () => `'${expense}'`,
        /categoría está archivada/,
      ],
      ['deuda', 'debts', () => card, 'debt_payment', 'debt_id', () => `'${card}'`, /deuda está archivada/],
      ['meta', 'goals', () => goal, 'saving', 'goal_id', () => `'${goal}'`, /meta está archivada/],
    ] as const
    for (const [nombre, tabla, target, kind, col, val, msg] of cases) {
      it(`${nombre}: no se enlaza si está archivada, salvo que el enlace no cambie`, async () => {
        await tx(kind, val(), col) // existente, enlazada antes de archivar
        const [prev] = await as(A, `select id from transactions where ${col}='${target()}' limit 1`)
        await as(A, `update ${tabla} set archived=true where id='${target()}'`)
        await expect(tx(kind, val(), col)).rejects.toThrow(msg)
        await as(A, `update transactions set amount=77, note='editado' where id='${prev.id}'`) // mismo enlace: se permite
        expect((await as(A, `select amount::int as amount from transactions where id='${prev.id}'`))[0].amount).toBe(77)
        await as(A, `update ${tabla} set archived=false where id='${target()}'`)
      })
    }
    it('cambiar el enlace hacia un elemento archivado se rechaza', async () => {
      const otra = await as(
        A,
        `insert into categories(household_id,name,kind) values('${h}','Vieja','expense') returning id`,
      )
      await as(A, `update categories set archived=true where id='${otra[0].id}'`)
      await expect(
        as(A, `update transactions set category_id='${otra[0].id}' where category_id='${expense}'`),
      ).rejects.toThrow(/archivada/)
    })
  })

  it('topes de monto', async () => {
    const t = (q: string) => as(A, q)
    await t(`insert into debts(household_id,name,kind,balance,installment) values('${h}','Max','loan',${TOPE},${TOPE})`)
    await expect(
      t(`insert into debts(household_id,name,kind,balance) values('${h}','X','loan',${TOPE + 1})`),
    ).rejects.toThrow(/debts_balance_max/)
    await expect(
      t(`insert into debts(household_id,name,kind,balance,installment) values('${h}','X','loan',1,${TOPE + 1})`),
    ).rejects.toThrow(/debts_installment_max/)
    await expect(t(`update debts set balance=${TOPE + 1} where id='${loan}'`)).rejects.toThrow(/debts_balance_max/)
    await t(`insert into goals(household_id,name,target,initial) values('${h}','Max',${TOPE},${TOPE})`)
    await expect(t(`insert into goals(household_id,name,target) values('${h}','X',${TOPE + 1})`)).rejects.toThrow(
      /goals_target_max/,
    )
    await expect(
      t(`insert into goals(household_id,name,target,initial) values('${h}','X',1,${TOPE + 1})`),
    ).rejects.toThrow(/goals_initial_max/)
    await t(`insert into categories(household_id,name,kind,monthly_budget) values('${h}','Max','expense',${TOPE})`)
    await expect(
      t(`insert into categories(household_id,name,kind,monthly_budget) values('${h}','X','expense',${TOPE + 1})`),
    ).rejects.toThrow(/categories_monthly_budget_max/)
    await expect(t(`update transactions set amount=${TOPE + 1}`)).rejects.toThrow(/amount/)
  })
})

describe('base con datos anteriores a 0002', () => {
  it('la consulta de revisión encuentra los problemas y la migración respeta lo demás', async () => {
    const { db, as } = await newDb([migrations()[0]])
    await as(A, `select create_household('Casa','Persona A')`)
    const one = async (q: string) => (await db.query<any>(q)).rows[0].id as string
    const h = await one('select id from households')
    const income = await one(`select id from categories where name='Salario'`)
    const expense = await one(`select id from categories where name='Mercado'`)
    await db.exec(
      `insert into debts(household_id,name,kind,balance) values('${h}','Tarjeta','card',0),('${h}','Crédito','loan',100)`,
    )
    const card = await one(`select id from debts where kind='card'`),
      loan = await one(`select id from debts where kind='loan'`)
    const ins = (kind: string, cols: string, vals: string) =>
      db.exec(
        `insert into transactions(household_id,kind,amount,date,${cols}) values('${h}','${kind}',5,'2026-12-01',${vals})`,
      )

    // Datos que ya incumplen las reglas nuevas
    await ins('expense', 'category_id', `'${income}'`)
    await ins('expense', 'category_id,debt_id', `'${expense}','${loan}'`)
    await db.exec(`update debts set balance=${TOPE + 1} where kind='loan';
      insert into goals(household_id,name,target) values('${h}','Enorme',${TOPE + 1});
      insert into categories(household_id,name,kind,monthly_budget) values('${h}','Enorme','expense',${TOPE + 1})`)
    // Dato válido que enlaza un elemento archivado: debe seguir editable
    await ins('expense', 'category_id,debt_id', `'${expense}','${card}'`)
    await db.exec(
      `update categories set archived=true where id='${expense}'; update debts set archived=true where id='${card}'`,
    )

    const problems = (await db.query<any>(reviewQuery())).rows
    expect(problems.map((p) => p.tabla).sort()).toEqual([
      'categories',
      'debts',
      'goals',
      'transactions',
      'transactions',
    ])

    // Con filas sin corregir, la migración falla completa
    await expect(db.exec(sqlOf('0002_integridad.sql'))).rejects.toThrow(/_max/)
    await db.exec('rollback')
    expect((await db.query<any>(`select 1 from pg_trigger where tgname='transactions_links'`)).rows).toHaveLength(0)

    // Se corrigen y se aplica
    await db.exec(`update debts set balance=1 where kind='loan'; delete from goals where name='Enorme'; update categories set monthly_budget=1 where name='Enorme';
      delete from transactions where amount=5 and (category_id='${income}' or debt_id='${loan}')`)
    expect((await db.query<any>(reviewQuery())).rows).toHaveLength(0)
    await db.exec(sqlOf('0002_integridad.sql'))

    expect((await db.query<any>('select count(*)::int n from transactions')).rows[0].n).toBe(1)
    await as(A, `update transactions set amount=9`) // el enlace archivado existente no cambia
    expect((await as(A, 'select amount::int as amount from transactions'))[0].amount).toBe(9)
  }, 60000)
})
