import { describe, expect, it } from 'vitest'
import {
  addMonths,
  amortize,
  bar,
  budgets,
  days360,
  debtStatus,
  dueDate,
  goalStatus,
  monthFlow,
  monthlyRate,
  payoffMonths,
} from '../src/lib/finance'
import type { Debt, Tx } from '../src/lib/types'

let n = 0
const tx = (o: Partial<Tx>): Tx => ({
  id: String(++n),
  created_by: 'a',
  kind: 'expense',
  amount: 1,
  date: '2026-12-10',
  note: '',
  category_id: null,
  debt_id: null,
  goal_id: null,
  installments: 1,
  created_at: (o.date ?? '2026-12-10') + 'T18:00:00Z',
  ...o,
})
const debt = (o: Partial<Debt>): Debt => ({
  id: 'd',
  name: 'x',
  kind: 'loan',
  balance: 1_000_000,
  balance_at: '2026-10-05T15:00:00Z',
  annual_rate: 0,
  rate_type: 'EA',
  insurance: 0,
  last_payment_date: null,
  installment: null,
  due_day: null,
  archived: false,
  ...o,
})

describe('flujo del mes', () => {
  it('no cuenta dos veces la compra con tarjeta y su pago', () => {
    const f = monthFlow(
      [
        tx({ kind: 'income', amount: 1000 }),
        tx({ amount: 200 }),
        tx({ amount: 300, debt_id: 'd' }),
        tx({ kind: 'debt_payment', amount: 300, debt_id: 'd' }),
        tx({ kind: 'saving', amount: 100 }),
        tx({ kind: 'withdrawal', amount: 40 }),
        tx({ amount: 999, date: '2026-11-30' }),
      ],
      '2026-12',
    )
    expect(f).toEqual({ income: 1000, cash: 200, card: 300, debts: 300, saved: 60, left: 440 })
  })
  it('la tableta siempre tiene 20 cuadros', () => {
    expect(
      bar({ income: 100, cash: 50, card: 0, debts: 25, saved: 0, left: 25 })!.filter((x) => x === 'left'),
    ).toHaveLength(5)
    expect(bar({ income: 100, cash: 500, card: 0, debts: 25, saved: 0, left: -425 })).toHaveLength(20)
    expect(bar({ income: 0, cash: 5, card: 0, debts: 0, saved: 0, left: -5 })).toBeNull()
  })
  it('el presupuesto incluye compras con tarjeta', () => {
    const c = { id: 'c', name: '', kind: 'expense' as const, icon: '', monthly_budget: 10, archived: false }
    expect(
      budgets(
        [c],
        [tx({ category_id: 'c', amount: 4 }), tx({ category_id: 'c', debt_id: 'd', amount: 3 })],
        '2026-12',
      )[0].spent,
    ).toBe(7)
  })
})

describe('fechas', () => {
  it('cambia de año y ajusta el día 31', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2026-01', -1)).toBe('2025-12')
    expect(dueDate('2027-02', 31)).toBe('2027-02-28')
  })
})

describe('tasas y días', () => {
  it('convierte E.A. y N.M.V. a tasa mensual', () => {
    expect(monthlyRate((Math.pow(1.02, 12) - 1) * 100)).toBeCloseTo(0.02)
    expect(monthlyRate((Math.pow(1.02, 12) - 1) * 100, 'EA')).toBeCloseTo(0.02)
    expect(monthlyRate(12.6, 'NMV')).toBeCloseTo(0.0105, 10)
  })
  it('cuenta días 30/360', () => {
    expect(days360('2026-10-03', '2026-10-30')).toBe(27)
    expect(days360('2026-01-31', '2026-03-01')).toBe(31) // el 31 cuenta como 30
    expect(days360('2026-12-15', '2027-01-15')).toBe(30)
    expect(days360('2026-05-10', '2026-05-10')).toBe(0)
  })
})

describe('amortización de créditos', () => {
  const nmv = { rate: 12.6, type: 'NMV' as const, insurance: 45_000 }
  const start = { capital: 87_654_321, accrued: 0, last: '2026-10-03', insuredMonth: null }

  it('reparte el pago: seguro, intereses y capital (caso del extracto)', () => {
    const { split, state } = amortize(start, nmv, 1_200_000, '2026-10-30') // 27 días
    expect(split.insurance).toBe(45_000)
    expect(Math.abs(split.interest - 828_333)).toBeLessThanOrEqual(2)
    expect(Math.abs(split.capital - 326_667)).toBeLessThanOrEqual(2)
    expect(split.insurance + split.interest + split.capital).toBe(1_200_000)
    expect(state.capital).toBe(87_654_321 - split.capital)
  })
  it('lo mismo, de punta a punta con debtStatus', () => {
    const d = debt({
      balance: 87_654_321,
      annual_rate: 12.6,
      rate_type: 'NMV',
      insurance: 45_000,
      last_payment_date: '2026-09-20',
      installment: 1_200_000,
      due_day: 17,
    })
    const s = debtStatus(
      d,
      [tx({ kind: 'debt_payment', debt_id: 'd', amount: 1_200_000, date: '2026-10-17' })],
      '2026-10-17',
    ) // 27 días desde el 20 de septiembre
    expect(s.payments).toHaveLength(1)
    expect(Math.abs(s.payments[0].interest - 828_333)).toBeLessThanOrEqual(2)
    expect(Math.abs(s.payments[0].capital - 326_667)).toBeLessThanOrEqual(2)
    expect(s.balance).toBe(87_654_321 - s.payments[0].capital)
  })
  it('el seguro se paga una vez al mes', () => {
    const t = { rate: 12, type: 'NMV' as const, insurance: 1000 }
    const a = amortize(
      { capital: 1_000_000, accrued: 0, last: '2026-11-05', insuredMonth: '2026-11' },
      t,
      110_000,
      '2026-12-05',
    )
    expect(a.split).toEqual({ insurance: 1000, interest: 10_000, capital: 99_000 })
    const b = amortize(a.state, t, 50_000, '2026-12-20') // mismo mes: sin seguro, 15 días
    expect(b.split.insurance).toBe(0)
    expect(b.split.interest).toBe(Math.round((a.state.capital * 0.01 * 15) / 30))
    const c = amortize(b.state, t, 10_000, '2027-01-05') // mes nuevo: vuelve el seguro
    expect(c.split.insurance).toBe(1000)
  })
  it('lo que no cubre de intereses queda pendiente y no se suma al capital', () => {
    const t = { rate: 12, type: 'NMV' as const, insurance: 0 }
    const a = amortize(
      { capital: 1_000_000, accrued: 0, last: '2026-11-05', insuredMonth: null },
      t,
      4_000,
      '2026-12-05',
    )
    expect(a.split).toEqual({ insurance: 0, interest: 4_000, capital: 0 })
    expect(a.state).toMatchObject({ capital: 1_000_000, accrued: 6_000 })
    const b = amortize(a.state, t, 20_000, '2027-01-05') // 6.000 pendientes + 10.000 nuevos, sin interés sobre interés
    expect(b.split).toEqual({ insurance: 0, interest: 16_000, capital: 4_000 })
  })
  it('un pago menor al seguro solo cubre seguro', () => {
    const a = amortize(start, nmv, 30_000, '2026-10-30')
    expect(a.split).toEqual({ insurance: 30_000, interest: 0, capital: 0 })
    expect(a.state.accrued).toBeGreaterThan(0)
  })
})

describe('deudas', () => {
  it('Hoy debes: capital más intereses hasta hoy, y una próxima cuota desglosada', () => {
    const d = debt({
      balance: 1_000_000,
      annual_rate: 12,
      rate_type: 'NMV',
      insurance: 20_000,
      last_payment_date: '2026-11-05',
      installment: 150_000,
      due_day: 5,
    })
    const s = debtStatus(d, [], '2026-12-05')
    expect(s.balance).toBe(1_000_000)
    expect(s.interest).toBe(10_000)
    expect(s.total).toBe(1_010_000)
    expect(s.next).toEqual({
      date: '2026-12-05',
      insurance: 20_000,
      interest: 10_000,
      capital: 120_000,
      total: 150_000,
    })
    const t = debtStatus(
      d,
      [tx({ kind: 'debt_payment', debt_id: 'd', amount: 150_000, date: '2026-12-05' })],
      '2026-12-06',
    )
    expect(t.payments[0]).toMatchObject({ insurance: 20_000, interest: 10_000, capital: 120_000 })
    expect(t.balance).toBe(880_000)
    expect(t.next!.date).toBe('2027-01-05')
  })
  it('sin fecha de último pago, los intereses corren desde la fecha del saldo', () => {
    const s = debtStatus(debt({ annual_rate: 12, rate_type: 'NMV' }), [], '2026-11-05') // saldo del 5 de octubre
    expect(s.interest).toBe(10_000)
  })
  it('un crédito en E.A. usa la tasa efectiva mensual', () => {
    const ea = (Math.pow(1.02, 12) - 1) * 100
    const s = debtStatus(debt({ annual_rate: ea, last_payment_date: '2026-10-05' }), [], '2026-11-05')
    expect(s.interest).toBe(20_000)
  })
  it('cuotas de tarjeta empiezan el mes siguiente y suman el total', () => {
    const d = debt({ kind: 'card', balance: 0 })
    const t = tx({ debt_id: 'd', amount: 100, installments: 3, date: '2026-10-20' })
    const cuotas = ['2026-10-25', '2026-11-25', '2026-12-25', '2027-01-25', '2027-02-25'].map(
      (x) => debtStatus(d, [t], x).expected,
    )
    expect(cuotas).toEqual([0, 33, 33, 34, 0])
    expect(debtStatus(d, [t], '2026-11-25')).toMatchObject({ balance: 100, interest: 0, total: 100, next: null })
  })
  it('ignora movimientos anteriores al saldo registrado', () => {
    expect(
      debtStatus(
        debt({}),
        [tx({ kind: 'debt_payment', debt_id: 'd', amount: 5, date: '2026-10-01', created_at: '2026-12-01T00:00:00Z' })],
        '2026-12-01',
      ).balance,
    ).toBe(1_000_000)
  })
  it('marca pagada, pendiente y vencida', () => {
    const d = debt({ installment: 100, due_day: 15 })
    expect(debtStatus(d, [], '2026-12-15').state).toBe('due')
    expect(debtStatus(d, [], '2026-12-16').state).toBe('late')
    expect(debtStatus(d, [tx({ kind: 'debt_payment', debt_id: 'd', amount: 100 })], '2026-12-16').state).toBe('paid')
    expect(debtStatus(debt({ installment: 100, due_day: 3 }), [], '2026-10-06').state).toBe('none')
  })
  it('estima el plazo con la cuota sin seguro', () => {
    expect(payoffMonths(1200, 0, 100)).toBe(12)
    expect(payoffMonths(1200, 0, null)).toBeNull()
    expect(payoffMonths(1_000_000, 30, 10_000)).toBe(Infinity)
    expect(payoffMonths(1200, 0, 120, 'EA', 20)).toBe(12) // 120 de cuota, 20 de seguro: 100 abonan
    expect(payoffMonths(1200, 0, 120)).toBe(10)
    expect(payoffMonths(1_000_000, 12, 10_000, 'NMV', 0)).toBe(Infinity) // 1 % mensual = 10.000: no cubre ni los intereses
    expect(payoffMonths(1_000_000, 12, 20_000, 'NMV', 10_001)).toBe(Infinity) // sin seguro quedan 9.999
  })
})

it('metas: aporte mensual sugerido', () => {
  const g = { id: 'g', name: '', target: 1000, initial: 100, target_date: '2027-03-31', archived: false }
  expect(goalStatus(g, [tx({ kind: 'saving', goal_id: 'g', amount: 300 })], '2026-12-28')).toEqual({
    saved: 400,
    missing: 600,
    late: false,
    monthly: 200,
  })
  expect(goalStatus(g, [], '2027-04-01').late).toBe(true)
})
