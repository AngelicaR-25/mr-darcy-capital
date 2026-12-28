import type { Category, Debt, Goal, RateType, Tx } from './types'

const pad = (n: number) => String(n).padStart(2, '0')
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const monthOf = (day: string) => day.slice(0, 7)
const index = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1
export const monthsBetween = (a: string, b: string) => index(b) - index(a)
export const addMonths = (m: string, n: number) => {
  const i = index(m) + n
  return `${Math.floor(i / 12)}-${pad((i % 12) + 1)}`
}
/** Día de vencimiento dentro del mes: el 31 pasa al último día si el mes es más corto. */
export const dueDate = (m: string, day: number) => {
  const last = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate()
  return `${m}-${pad(Math.min(day, last))}`
}
const sum = (xs: Tx[]) => xs.reduce((s, t) => s + t.amount, 0)

/**
 * Flujo del mes. Una compra con tarjeta gasta presupuesto, pero no saca dinero
 * hasta que se paga la tarjeta. Así no se cuenta dos veces.
 */
export function monthFlow(txs: Tx[], month: string) {
  const m = txs.filter((t) => monthOf(t.date) === month)
  const by = (k: Tx['kind']) => m.filter((t) => t.kind === k)
  const income = sum(by('income'))
  const cash = sum(by('expense').filter((t) => !t.debt_id))
  const card = sum(by('expense').filter((t) => t.debt_id))
  const debts = sum(by('debt_payment'))
  const saved = sum(by('saving')) - sum(by('withdrawal'))
  return { income, cash, card, debts, saved, left: income - cash - debts - saved }
}

export function budgets(categories: Category[], txs: Tx[], month: string) {
  const spent = new Map<string, number>()
  for (const t of txs)
    if (t.kind === 'expense' && t.category_id && monthOf(t.date) === month)
      spent.set(t.category_id, (spent.get(t.category_id) ?? 0) + t.amount)
  return categories
    .filter((c) => c.kind === 'expense' && (!c.archived || spent.has(c.id)))
    .map((c) => ({ category: c, spent: spent.get(c.id) ?? 0, budget: c.monthly_budget }))
}

/** Tasa mensual (fracción) a partir de la tasa del banco en %. E.A.: (1+t)^(1/12)-1. N.M.V.: t/12. */
export const monthlyRate = (rate: number, type: RateType = 'EA') =>
  type === 'NMV' ? rate / 100 / 12 : Math.pow(1 + rate / 100, 1 / 12) - 1

/** Días entre dos fechas ISO con meses de 30 días y año de 360 (el día 31 cuenta como 30). */
export const days360 = (a: string, b: string) => {
  const part = (x: string) => [Number(x.slice(0, 4)), Number(x.slice(5, 7)), Math.min(30, Number(x.slice(8, 10)))]
  const [y1, m1, d1] = part(a),
    [y2, m2, d2] = part(b)
  return (y2 - y1) * 360 + (m2 - m1) * 30 + (d2 - d1)
}

/** ¿El movimiento es posterior al último saldo registrado de la deuda? */
export const afterBalance = (d: Debt, t: Pick<Tx, 'date' | 'created_at'>) =>
  Date.parse(t.created_at) > Date.parse(d.balance_at) && t.date >= isoDay(new Date(d.balance_at))

export interface LoanTerms {
  rate: number
  type: RateType
  insurance: number
}
/** `accrued`: intereses vencidos sin pagar (no se suman al capital ni generan más intereses). `insuredMonth`: mes cuyo seguro ya se pagó. */
export interface LoanState {
  capital: number
  accrued: number
  last: string
  insuredMonth: string | null
}
export const loanTerms = (d: Debt): LoanTerms => ({
  rate: d.annual_rate,
  type: d.rate_type ?? 'EA',
  insurance: d.insurance ?? 0,
})

/** Intereses a pagar el día `day`: los pendientes más capital × tasa mensual × días/30 desde el último pago. */
export const interestAt = (s: LoanState, t: LoanTerms, day: string) =>
  s.accrued + Math.round((s.capital * monthlyRate(t.rate, t.type) * Math.max(0, days360(s.last, day))) / 30)

/**
 * Única función de amortización de créditos. Un pago cubre, en orden: el seguro
 * (una vez por mes), los intereses y el capital. Lo que no alcanza de intereses
 * queda pendiente. Lo que sobra del capital total se ignora.
 */
export function amortize(s: LoanState, t: LoanTerms, amount: number, day: string) {
  const owed = interestAt(s, t, day)
  const insurance = s.insuredMonth === monthOf(day) ? 0 : Math.min(t.insurance, amount)
  const interest = Math.min(owed, amount - insurance)
  const capital = Math.min(s.capital, amount - insurance - interest)
  const state: LoanState = {
    capital: s.capital - capital,
    accrued: owed - interest,
    last: day > s.last ? day : s.last,
    insuredMonth: t.insurance > 0 && insurance > 0 ? monthOf(day) : s.insuredMonth,
  }
  return { state, split: { insurance, interest, capital } }
}

export function debtStatus(d: Debt, txs: Tx[], today: string) {
  const month = monthOf(today)
  const start = isoDay(new Date(d.balance_at))
  const own = txs.filter((t) => t.debt_id === d.id)
  const moves = own
    .filter((t) => afterBalance(d, t))
    .sort((a, b) => a.date.localeCompare(b.date) || Date.parse(a.created_at) - Date.parse(b.created_at))
  const paid = sum(own.filter((t) => t.kind === 'debt_payment' && monthOf(t.date) === month))
  const loan = d.kind === 'loan',
    terms = loanTerms(d)

  // Se parte del saldo registrado; el último pago registrado se da por pagado con su seguro.
  let balance = d.balance
  let ln: LoanState = {
    capital: d.balance,
    accrued: 0,
    last: d.last_payment_date ?? start,
    insuredMonth: d.last_payment_date ? monthOf(d.last_payment_date) : null,
  }
  const payments: (Tx & { insurance: number; interest: number; capital: number })[] = []
  for (const t of moves) {
    if (!loan) {
      balance += t.kind === 'expense' ? t.amount : -t.amount
      continue
    }
    if (t.kind === 'expense') {
      ln = { ...ln, capital: ln.capital + t.amount }
      continue
    }
    const r = amortize(ln, terms, t.amount, t.date)
    ln = r.state
    payments.push({ ...t, ...r.split })
  }
  const capital = loan ? ln.capital : balance
  const interest = loan ? interestAt(ln, terms, today) : 0

  const due = d.due_day ? dueDate(month, d.due_day) : null
  let expected = d.installment ?? 0
  if (loan) {
    // La última cuota no pasa de lo que falta: capital, intereses al vencimiento y seguro del mes.
    const upTo = due && due > today ? due : today
    expected = Math.min(
      expected,
      paid + ln.capital + interestAt(ln, terms, upTo) + (ln.insuredMonth === month ? 0 : terms.insurance),
    )
  } else {
    for (const t of moves)
      if (t.kind === 'expense') {
        const k = monthsBetween(monthOf(t.date), month)
        if (k >= 1 && k <= t.installments) {
          const base = Math.floor(t.amount / t.installments)
          expected += k === t.installments ? t.amount - base * (t.installments - 1) : base
        }
      }
    expected = Math.min(expected, Math.max(0, balance) + paid)
  }

  const before = due !== null && monthOf(start) === month && due < start
  const pending = before ? 0 : Math.max(0, expected - paid)
  const state: 'none' | 'paid' | 'due' | 'late' =
    pending > 0 ? (due && due < today ? 'late' : 'due') : paid > 0 ? 'paid' : 'none'

  // Próxima cuota: la del mes si sigue pendiente; si no, la del mes siguiente.
  let next: { date: string; insurance: number; interest: number; capital: number; total: number } | null = null
  if (loan && d.installment && ln.capital + interest > 0) {
    const date =
      pending > 0 ? (due && due > today ? due : today) : d.due_day ? dueDate(addMonths(month, 1), d.due_day) : today
    const insuranceDue = ln.insuredMonth === monthOf(date) ? 0 : terms.insurance
    const { split } = amortize(
      ln,
      terms,
      Math.min(d.installment, ln.capital + interestAt(ln, terms, date) + insuranceDue),
      date,
    )
    next = { date, ...split, total: split.insurance + split.interest + split.capital }
  }
  return {
    balance: capital,
    interest,
    total: capital + interest,
    paid,
    expected,
    pending,
    due,
    state,
    insurance: terms.insurance,
    payments,
    next,
  }
}

/**
 * Meses para terminar de pagar con la cuota sin seguro. null: sin cuota.
 * Infinity: la cuota no cubre los intereses.
 */
export function payoffMonths(
  balance: number,
  rate: number,
  installment: number | null,
  type: RateType = 'EA',
  insurance = 0,
) {
  if (balance <= 0) return 0
  if (!installment) return null
  const pay = installment - insurance,
    t: LoanTerms = { rate, type, insurance: 0 }
  if (pay <= balance * monthlyRate(rate, type)) return Infinity
  let s: LoanState = { capital: balance, accrued: 0, last: '2000-01-01', insuredMonth: null },
    n = 0
  for (; s.capital > 0 && n < 1200; n++) s = amortize(s, t, pay, `${addMonths('2000-01', n + 1)}-01`).state
  return n
}

export function goalStatus(g: Goal, txs: Tx[], today: string) {
  const own = txs.filter((t) => t.goal_id === g.id)
  const saved =
    g.initial + sum(own.filter((t) => t.kind === 'saving')) - sum(own.filter((t) => t.kind === 'withdrawal'))
  const missing = Math.max(0, g.target - saved)
  const late = !!g.target_date && g.target_date < today && missing > 0
  const months = g.target_date ? Math.max(1, monthsBetween(monthOf(today), monthOf(g.target_date))) : null
  return { saved, missing, late, monthly: months && missing && !late ? Math.ceil(missing / months) : null }
}

/** Reparte la tableta de 20 cuadros; cada cuadro es 5 % del ingreso. */
export function bar(f: ReturnType<typeof monthFlow>, n = 20) {
  if (f.income <= 0) return null
  const out: ('cash' | 'debts' | 'saved' | 'left')[] = []
  let acc = 0
  for (const k of ['cash', 'debts', 'saved'] as const) {
    acc += Math.max(0, f[k])
    const upto = Math.min(n, Math.round((acc / f.income) * n))
    while (out.length < upto) out.push(k)
  }
  while (out.length < n) out.push('left')
  return out
}
