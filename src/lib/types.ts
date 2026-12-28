export type TxKind = 'income' | 'expense' | 'debt_payment' | 'saving' | 'withdrawal'
export interface Category {
  id: string
  name: string
  kind: 'income' | 'expense'
  icon: string
  monthly_budget: number | null
  archived: boolean
}
/** E.A.: efectiva anual. N.M.V.: nominal mes vencido. */
export type RateType = 'EA' | 'NMV'
/** En créditos, `balance` es el saldo capital. `annual_rate` guarda la tasa como la dice el banco (según `rate_type`) e `installment` es la cuota total, con seguros. */
export interface Debt {
  id: string
  name: string
  kind: 'card' | 'loan'
  balance: number
  balance_at: string
  annual_rate: number
  rate_type: RateType
  insurance: number
  last_payment_date: string | null
  installment: number | null
  due_day: number | null
  archived: boolean
}
export interface Goal {
  id: string
  name: string
  target: number
  initial: number
  target_date: string | null
  archived: boolean
}
export interface Tx {
  id: string
  created_by: string | null
  kind: TxKind
  amount: number
  date: string
  note: string
  category_id: string | null
  debt_id: string | null
  goal_id: string | null
  installments: number
  created_at: string
}
export interface Member {
  user_id: string
  name: string
  role: 'owner' | 'member'
}
export interface Data {
  me: string
  household: { id: string; name: string; invite_code: string }
  members: Member[]
  categories: Category[]
  debts: Debt[]
  goals: Goal[]
  txs: Tx[]
}
export type Table = 'categories' | 'debts' | 'goals' | 'transactions'
export type Row = Record<string, unknown>
export interface Api {
  demo: boolean
  load(): Promise<Data | null>
  insert(table: Table, row: Row): Promise<void>
  update(table: Table, id: string, patch: Row): Promise<void>
  removeTx(id: string): Promise<void>
  createHousehold(name: string, member: string): Promise<void>
  joinHousehold(code: string, member: string): Promise<void>
  removeMember(id: string): Promise<void>
  leave(): Promise<void>
  signOut(): Promise<void>
}
