import { addMonths, dueDate, isoDay, monthOf } from './finance'
import type { Api, Data, Tx } from './types'

const KEY = 'cuentas-claras-demo'
const id = () => Math.random().toString(36).slice(2) + Date.now().toString(36)

function seed(): Data {
  const now = new Date(),
    today = isoDay(now),
    m0 = monthOf(today),
    m1 = addMonths(m0, -1),
    m2 = addMonths(m0, -2)
  const cat = (
    cid: string,
    name: string,
    icon: string,
    monthly_budget: number | null = null,
    kind: 'income' | 'expense' = 'expense',
  ) => ({ id: cid, name, icon, monthly_budget, kind, archived: false })
  const at = m2 + '-01T05:00:00.000Z',
    start = addMonths(m0, -3) + '-28T12:00:00.000Z'
  const txs: Tx[] = []
  const add = (kind: Tx['kind'], amount: number, date: string, note: string, o: Partial<Tx> = {}) => {
    if (date <= today)
      txs.push({
        id: id(),
        created_by: 'a',
        kind,
        amount,
        date,
        note,
        category_id: null,
        debt_id: null,
        goal_id: null,
        installments: 1,
        created_at: at,
        ...o,
      })
  }
  for (const [i, m] of [m2, m1, m0].entries()) {
    const d = (n: number) => dueDate(m, n)
    add('income', 3000000, d(1), 'Nómina', { category_id: 'sal' })
    add('income', 2000000, d(1), 'Nómina', { category_id: 'sal', created_by: 'b' })
    add('expense', 1000000, d(1), 'Arriendo', { category_id: 'viv' })
    add('expense', 300000 + i * 5000, d(1), 'Mercado del mes', { category_id: 'mer', created_by: 'b' })
    add('debt_payment', 500000, d(5), '', { debt_id: 'car' })
    add('saving', 200000, d(5), '', { goal_id: 'viaje' })
    add('expense', 200000, d(8), 'Energía, agua e internet', { category_id: 'ser' })
    add('expense', 100000, d(11), 'Recarga y gasolina', { category_id: 'tra', created_by: 'b' })
    add('expense', 50000, d(13), 'Almuerzo de domingo', { category_id: 'res', debt_id: 'tar' })
    add('debt_payment', 150000, d(18), '', { debt_id: 'tar' })
    add('expense', 120000, d(20), 'Plaza y carnes', { category_id: 'mer' })
    add('expense', 90000, d(22), 'Cena de aniversario', { category_id: 'res', debt_id: 'tar', created_by: 'b' })
  }
  add('expense', 900000, dueDate(m1, 16), 'Lavadora', { category_id: 'viv', debt_id: 'tar', installments: 6 })
  const day = now.getDate()
  add('expense', 25000, today, 'Droguería', { category_id: 'salud', created_at: now.toISOString() })
  return {
    me: 'a',
    household: { id: 'h', name: 'Casa de ejemplo', invite_code: 'EJEMPLO12345' },
    members: [
      { user_id: 'a', name: 'Tú', role: 'owner' },
      { user_id: 'b', name: 'Pareja', role: 'member' },
    ],
    categories: [
      cat('sal', 'Salario', '💼', null, 'income'),
      cat('otr', 'Otros ingresos', '➕', null, 'income'),
      cat('mer', 'Mercado', '🛒', 500000),
      cat('viv', 'Arriendo y vivienda', '🏠', 1100000),
      cat('ser', 'Servicios', '💡', 250000),
      cat('tra', 'Transporte', '🚌', 150000),
      cat('res', 'Restaurantes', '🍽️', 150000),
      cat('salud', 'Salud', '🩺', 100000),
      cat('oci', 'Ocio', '🎬', 150000),
      cat('gas', 'Otros gastos', '📦'),
    ],
    debts: [
      {
        id: 'tar',
        name: 'Tarjeta de crédito',
        kind: 'card',
        balance: 400000,
        balance_at: start,
        annual_rate: 0,
        rate_type: 'EA',
        insurance: 0,
        last_payment_date: null,
        installment: null,
        due_day: 18,
        archived: false,
      },
      {
        id: 'car',
        name: 'Crédito del carro',
        kind: 'loan',
        balance: 15000000,
        balance_at: start,
        annual_rate: 12,
        rate_type: 'NMV',
        insurance: 40000,
        last_payment_date: dueDate(addMonths(m0, -3), 5),
        installment: 500000,
        due_day: 5,
        archived: false,
      },
    ],
    goals: [
      {
        id: 'viaje',
        name: 'Viaje a San Andrés',
        target: 4000000,
        initial: 1000000,
        target_date: dueDate(addMonths(m0, day > 15 ? 6 : 5), 28),
        archived: false,
      },
      {
        id: 'fondo',
        name: 'Fondo de emergencia',
        target: 10000000,
        initial: 2000000,
        target_date: null,
        archived: false,
      },
    ],
    txs,
  }
}

export function demoApi(exit: () => void): Api {
  let data: Data | null = null
  try {
    data = JSON.parse(localStorage.getItem(KEY) ?? 'null')
  } catch {
    /* sin almacenamiento */
  }
  data ??= seed()
  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(data))
    } catch {
      /* solo memoria */
    }
  }
  const list = (t: string): any[] => (data as any)[t === 'transactions' ? 'txs' : t]
  const no = async () => {
    throw new Error('Esto solo funciona con una cuenta real.')
  }
  return {
    demo: true,
    load: async () => structuredClone(data),
    async insert(t, row) {
      const now = new Date().toISOString()
      const extra =
        t === 'transactions'
          ? { created_by: 'a', note: '', category_id: null, debt_id: null, goal_id: null, installments: 1 }
          : t === 'debts'
            ? { balance_at: now, archived: false, rate_type: 'EA', insurance: 0, last_payment_date: null }
            : { archived: false }
      list(t).push({ id: id(), created_at: now, ...extra, ...row })
      save()
    },
    async update(t, rid, patch) {
      const r = list(t).find((x) => x.id === rid)
      if (t === 'debts' && 'balance' in patch) r.balance_at = new Date().toISOString()
      Object.assign(r, patch)
      save()
    },
    async removeTx(rid) {
      data!.txs = data!.txs.filter((t) => t.id !== rid)
      save()
    },
    createHousehold: no,
    joinHousehold: no,
    removeMember: no,
    leave: no,
    async signOut() {
      try {
        localStorage.removeItem(KEY)
      } catch {
        /* nada */
      }
      exit()
    },
  }
}
