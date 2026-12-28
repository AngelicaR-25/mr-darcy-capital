// 0003_intereses.sql: condiciones de los créditos, sobre una base con datos y sobre una nueva.
import { beforeAll, describe, expect, it } from 'vitest'
import { A, C, migrations, newDb, sqlOf } from './db'

describe('base con créditos anteriores a 0003', () => {
  it('los créditos y tarjetas existentes quedan en EA, sin seguro y sin fecha de pago', async () => {
    const { db, as } = await newDb(migrations().slice(0, 2))
    await as(A, `select create_household('Casa','Persona A')`)
    const h = (await db.query<any>('select id from households')).rows[0].id
    await db.exec(`insert into debts(household_id,name,kind,balance,annual_rate,installment) values
      ('${h}','Crédito','loan',10000000,12,500000),('${h}','Tarjeta','card',300000,0,null)`)
    await db.exec(sqlOf('0003_intereses.sql'))
    const rows = (
      await db.query<any>(
        `select kind, rate_type, insurance::int as insurance, last_payment_date, balance::int as balance, annual_rate::float as rate from debts order by kind`,
      )
    ).rows
    expect(rows).toEqual([
      { kind: 'card', rate_type: 'EA', insurance: 0, last_payment_date: null, balance: 300000, rate: 0 },
      { kind: 'loan', rate_type: 'EA', insurance: 0, last_payment_date: null, balance: 10000000, rate: 12 },
    ])
  }, 60000)
})

describe('base nueva', () => {
  let as: Awaited<ReturnType<typeof newDb>>['as'], db: Awaited<ReturnType<typeof newDb>>['db'], h: string
  const loan = (cols: string, vals: string) =>
    as(
      A,
      `insert into debts(household_id,name,kind,balance,${cols}) values('${h}','Crédito','loan',100,${vals}) returning id`,
    )
  beforeAll(async () => {
    ;({ db, as } = await newDb())
    await as(A, `select create_household('Casa','Persona A')`)
    await as(C, `select create_household('Otra','Persona C')`)
    h = (await as(A, 'select id from households'))[0].id
  }, 60000)

  it('el cliente puede escribir las columnas nuevas, y solo esas además de las anteriores', async () => {
    const can = async (col: string, priv: string) =>
      (await db.query<any>(`select has_column_privilege('authenticated','public.debts','${col}','${priv}') as ok`))
        .rows[0].ok
    for (const col of ['rate_type', 'insurance', 'last_payment_date']) {
      expect(await can(col, 'INSERT')).toBe(true)
      expect(await can(col, 'UPDATE')).toBe(true)
    }
    expect(await can('balance_at', 'UPDATE')).toBe(false)
    expect(await can('kind', 'UPDATE')).toBe(false)
  })
  it('guarda tipo de tasa, seguro y fecha del último pago', async () => {
    const [{ id }] = await loan('annual_rate,rate_type,insurance,last_payment_date', `12.6,'NMV',45000,'2026-10-03'`)
    expect(
      (
        await as(
          A,
          `select rate_type, insurance::int as insurance, last_payment_date::text as d from debts where id='${id}'`,
        )
      )[0],
    ).toEqual({ rate_type: 'NMV', insurance: 45000, d: '2026-10-03' })
    await as(A, `update debts set rate_type='EA', insurance=0, last_payment_date=null where id='${id}'`)
    expect((await as(A, `select rate_type from debts where id='${id}'`))[0].rate_type).toBe('EA')
  })
  it('por defecto un crédito nuevo es EA con seguro 0', async () => {
    const [{ id }] = await loan('annual_rate', '10')
    expect(
      (await as(A, `select rate_type, insurance::int as insurance, last_payment_date from debts where id='${id}'`))[0],
    ).toEqual({ rate_type: 'EA', insurance: 0, last_payment_date: null })
  })
  it('rechaza valores inválidos', async () => {
    await expect(loan('rate_type', `'TNA'`)).rejects.toThrow(/rate_type/)
    await expect(loan('insurance', '-1')).rejects.toThrow(/insurance/)
    await expect(loan('insurance', '1000000000001')).rejects.toThrow(/insurance/)
  })
  it('una tarjeta no admite condiciones de crédito', async () => {
    const card = (cols: string, vals: string) =>
      as(A, `insert into debts(household_id,name,kind,balance,${cols}) values('${h}','T','card',0,${vals})`)
    await expect(card('insurance', '5')).rejects.toThrow(/debts_loan_only_terms/)
    await expect(card('rate_type', `'NMV'`)).rejects.toThrow(/debts_loan_only_terms/)
    await expect(card('last_payment_date', `'2026-01-01'`)).rejects.toThrow(/debts_loan_only_terms/)
  })
  it('otro hogar no puede cambiarlas, y cambiarlas no mueve la fecha del saldo', async () => {
    const [{ id }] = await loan('insurance', '100')
    expect(await as(C, `update debts set insurance=1 where id='${id}' returning id`)).toHaveLength(0)
    const at = async () => +(await as(A, `select balance_at from debts where id='${id}'`))[0].balance_at
    const a = await at()
    await new Promise((r) => setTimeout(r, 15))
    await as(A, `update debts set insurance=200, rate_type='NMV' where id='${id}'`)
    expect(await at()).toBe(a)
  })
})
