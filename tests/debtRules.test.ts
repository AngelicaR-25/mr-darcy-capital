import { expect, it } from 'vitest'
import { debtProblem, type DebtInput } from '../src/lib/debtRules'

const base: DebtInput = {
  name: 'Carro',
  kind: 'loan',
  rate: 12,
  day: '5',
  adjust: false,
  balance: 0,
  lastPay: '',
  installment: 600_000,
  insurance: 40_000,
  today: '2026-12-28',
}

it('al ajustar el saldo de un crédito pide la fecha del último pago', () => {
  const ajustando = { ...base, adjust: true, balance: 15_000_000 }
  expect(debtProblem(ajustando)).toMatch(/fecha del último pago.*dos veces/)
  expect(debtProblem({ ...ajustando, lastPay: '2026-12-05' })).toBeNull()
})
it('sin ajustar el saldo la fecha sigue siendo opcional', () => {
  expect(debtProblem(base)).toBeNull()
})
it('las tarjetas no piden fecha', () => {
  expect(debtProblem({ ...base, kind: 'card', adjust: true, balance: 300_000 })).toBeNull()
})
it('mantiene las demás reglas', () => {
  expect(debtProblem({ ...base, name: ' ' })).toMatch(/nombre/)
  expect(debtProblem({ ...base, rate: 1000 })).toMatch(/tasa/)
  expect(debtProblem({ ...base, day: '32' })).toMatch(/1 a 31/)
  expect(debtProblem({ ...base, adjust: true, balance: 0, lastPay: '2026-12-01' })).toMatch(/saldo capital/)
  expect(debtProblem({ ...base, lastPay: '2026-12-29' })).toMatch(/futura/)
  expect(debtProblem({ ...base, insurance: 700_000 })).toMatch(/seguro/)
})
