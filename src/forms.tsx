import { useState } from 'react'
import { debtProblem } from './lib/debtRules'
import { afterBalance, goalStatus } from './lib/finance'
import { cop } from './lib/format'
import type { Category, Debt, Goal, RateType, Tx } from './lib/types'
import { Chips, Confirm, Field, Form, Money, Sheet, useApp } from './ui'

type Mode = 'expense' | 'income' | 'debt_payment' | 'saving'
export function TxForm({
  tx,
  mode,
  debt,
  goal,
  amount: preset,
}: {
  tx?: Tx
  mode?: Mode
  debt?: string
  goal?: string
  amount?: number
}) {
  const { api, data, run, close, today } = useApp()
  const [kind, setKind] = useState<Mode>(tx ? (tx.kind === 'withdrawal' ? 'saving' : tx.kind) : (mode ?? 'expense'))
  const [out, setOut] = useState(tx?.kind === 'withdrawal')
  const [amount, setAmount] = useState(tx?.amount ?? preset ?? 0)
  const [date, setDate] = useState(tx?.date ?? today)
  const [note, setNote] = useState(tx?.note ?? '')
  const [cat, setCat] = useState(tx?.category_id ?? '')
  const [debtId, setDebt] = useState(tx?.debt_id ?? debt ?? '')
  const [goalId, setGoal] = useState(tx?.goal_id ?? goal ?? '')
  const [inst, setInst] = useState(String(tx?.installments ?? 1))

  const cats = data.categories.filter((c) => c.kind === kind && (!c.archived || c.id === tx?.category_id))
  const debts = data.debts.filter((d) => !d.archived || d.id === tx?.debt_id)
  const cards = debts.filter((d) => d.kind === 'card')
  const goals = data.goals.filter((g) => !g.archived || g.id === tx?.goal_id)
  const change = (k: Mode) => {
    setKind(k)
    setCat('')
    if (!(k === 'debt_payment')) setDebt('')
  }
  const picked = data.debts.find((d) => d.id === debtId)
  const old =
    picked &&
    (kind === 'expense' || kind === 'debt_payment') &&
    date &&
    !afterBalance(picked, { date, created_at: tx?.created_at ?? new Date().toISOString() })
  const n = Number(inst)

  const check = () => {
    if (!amount) return 'Escribe el valor.'
    if (!date) return 'Elige la fecha.'
    if ((kind === 'expense' || kind === 'income') && !cats.some((c) => c.id === cat)) return 'Elige una categoría.'
    if (kind === 'debt_payment' && !debtId) return 'Elige qué deuda pagaste.'
    if (kind === 'expense' && debtId && !(Number.isInteger(n) && n >= 1 && n <= 60)) return 'Las cuotas van de 1 a 60.'
    if (kind === 'saving') {
      const g = data.goals.find((x) => x.id === goalId)
      if (!g) return 'Elige una meta.'
      const have = goalStatus(
        g,
        data.txs.filter((t) => t.id !== tx?.id),
        today,
      ).saved
      if (out && amount > have) return `En esta meta hay ${cop(have)}.`
    }
    return null
  }
  const submit = () => {
    const row = {
      kind: kind === 'saving' && out ? 'withdrawal' : kind,
      amount,
      date,
      note: note.trim(),
      category_id: kind === 'expense' || kind === 'income' ? cat : null,
      debt_id: kind === 'expense' || kind === 'debt_payment' ? debtId || null : null,
      goal_id: kind === 'saving' ? goalId : null,
      installments: kind === 'expense' && debtId ? n : 1,
    }
    return run(
      () => (tx ? api.update('transactions', tx.id, row) : api.insert('transactions', row)),
      'Movimiento guardado',
    )
  }
  return (
    <Sheet title={tx ? 'Editar movimiento' : 'Nuevo movimiento'}>
      <Form check={check} submit={submit} label="Guardar movimiento">
        <div className="tabs" role="group" aria-label="Tipo de movimiento">
          {(
            [
              ['expense', 'Gasto'],
              ['income', 'Ingreso'],
              ['debt_payment', 'Pagar deuda'],
              ['saving', 'Ahorro'],
            ] as [Mode, string][]
          ).map(([k, t]) => (
            <button type="button" key={k} aria-pressed={k === kind} onClick={() => change(k)}>
              {t}
            </button>
          ))}
        </div>
        <Money big label="Valor" value={amount} set={setAmount} />
        {(kind === 'expense' || kind === 'income') && (
          <Chips label="Categoría" value={cat} set={setCat} options={cats.map((c) => [c.id, `${c.icon} ${c.name}`])} />
        )}
        {kind === 'expense' && cards.length > 0 && (
          <Chips
            label="Pagado con"
            value={debtId}
            set={setDebt}
            options={[['', 'Efectivo o cuenta'], ...cards.map((d) => [d.id, d.name] as [string, string])]}
          />
        )}
        {kind === 'expense' && debtId && (
          <Field label="Número de cuotas">
            <input
              inputMode="numeric"
              value={inst}
              onChange={(e) => setInst(e.target.value.replace(/\D/g, '').slice(0, 2))}
            />
          </Field>
        )}
        {kind === 'debt_payment' &&
          (debts.length ? (
            <Chips label="Deuda" value={debtId} set={setDebt} options={debts.map((d) => [d.id, d.name])} />
          ) : (
            <p className="note">Primero agrega una deuda en la pestaña Deudas.</p>
          ))}
        {kind === 'saving' &&
          (goals.length ? (
            <>
              <Chips
                label="Movimiento"
                value={out ? 'out' : 'in'}
                set={(v) => setOut(v === 'out')}
                options={[
                  ['in', 'Guardar'],
                  ['out', 'Retirar'],
                ]}
              />
              <Chips label="Meta" value={goalId} set={setGoal} options={goals.map((g) => [g.id, g.name])} />
            </>
          ) : (
            <p className="note">Primero crea una meta en la pestaña Metas.</p>
          ))}
        {old && (
          <p className="note">
            Es anterior al último saldo que registraste de {picked!.name}, así que no cambiará ese saldo.
          </p>
        )}
        <div className="two">
          <Field label="Fecha">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Nota (opcional)">
            <input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
      </Form>
      {tx && (
        <Confirm
          label="Eliminar movimiento"
          sure="Se eliminará para todo el hogar y no se puede deshacer."
          act={async () => {
            if (await run(() => api.removeTx(tx.id), 'Movimiento eliminado')) close()
          }}
        />
      )}
    </Sheet>
  )
}

export function DebtForm({ debt }: { debt?: Debt }) {
  const { api, run, close, today } = useApp()
  const [name, setName] = useState(debt?.name ?? ''),
    [kind, setKind] = useState<'card' | 'loan'>(debt?.kind ?? 'card')
  const [balance, setBalance] = useState(debt?.balance ?? 0),
    [inst, setInst] = useState(debt?.installment ?? 0)
  const [adjust, setAdjust] = useState(!debt)
  const [rate, setRate] = useState(debt?.annual_rate ? String(debt.annual_rate).replace('.', ',') : ''),
    [day, setDay] = useState(String(debt?.due_day ?? ''))
  const [rateType, setRateType] = useState<RateType>(debt?.rate_type ?? 'EA'),
    [insurance, setInsurance] = useState(debt?.insurance ?? 0),
    [lastPay, setLastPay] = useState(debt?.last_payment_date ?? '')
  const loan = kind === 'loan'
  const ea = rate ? Number(rate.replace(',', '.')) : 0
  const check = () =>
    debtProblem({ name, kind, rate: ea, day, adjust, balance, lastPay, installment: inst, insurance, today })
  const submit = () => {
    const terms = loan ? { rate_type: rateType, insurance, last_payment_date: lastPay || null } : {}
    const row = {
      name: name.trim(),
      annual_rate: loan ? ea : 0,
      installment: inst || null,
      due_day: day ? +day : null,
      ...terms,
      ...(adjust ? { balance } : {}),
    }
    return run(
      () => (debt ? api.update('debts', debt.id, row) : api.insert('debts', { ...row, kind })),
      'Deuda guardada',
    )
  }
  const rateName = rateType === 'EA' ? 'E.A.' : 'N.M.V.'
  return (
    <Sheet title={debt ? 'Editar deuda' : 'Nueva deuda'}>
      <Form check={check} submit={submit} label="Guardar deuda">
        {!debt && (
          <Chips
            label="Tipo"
            value={kind}
            set={setKind}
            options={[
              ['card', 'Tarjeta de crédito'],
              ['loan', 'Crédito o préstamo'],
            ]}
          />
        )}
        <Field label="Nombre">
          <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </Field>
        {adjust ? (
          <Money
            label={loan ? 'Saldo capital a hoy, según tu banco' : 'Saldo a hoy, según tu banco'}
            value={balance}
            set={setBalance}
            hint={
              debt
                ? 'Reemplaza el saldo calculado. Los movimientos nuevos se suman o restan desde aquí.'
                : loan
                  ? 'Solo el capital, sin intereses ni seguros. No registres de nuevo los pagos anteriores.'
                  : 'Incluye lo que ya debes. No registres de nuevo las compras anteriores.'
            }
          />
        ) : (
          <button
            type="button"
            className="ghost"
            onClick={() => {
              setBalance(0)
              setLastPay('')
              setAdjust(true)
            }}
          >
            Ajustar saldo con el extracto
          </button>
        )}
        {loan && (
          <Field
            label={adjust ? 'Fecha del último pago' : 'Fecha del último pago (opcional)'}
            hint={
              adjust
                ? 'El saldo de tu extracto ya incluye los pagos hasta esa fecha. Los intereses corren desde ahí; sin ella se cobrarían dos veces.'
                : 'Desde ahí corren los intereses. Si la dejas vacía, corren desde la fecha del saldo.'
            }
          >
            <input type="date" max={today} value={lastPay} onChange={(e) => setLastPay(e.target.value)} />
          </Field>
        )}
        <Money
          optional
          label={loan ? 'Cuota mensual total, con seguros' : 'Cuota mensual de ese saldo'}
          value={inst}
          set={setInst}
          hint={
            loan ? 'Lo que pagas cada mes al banco, seguro incluido.' : 'Las compras nuevas suman sus propias cuotas.'
          }
        />
        {loan && (
          <Money
            optional
            label="Seguro mensual"
            value={insurance}
            set={setInsurance}
            hint="La parte de la cuota que es seguro. Se paga primero, una vez al mes."
          />
        )}
        {loan && (
          <Chips
            label="Tipo de tasa"
            value={rateType}
            set={setRateType}
            options={
              [
                ['EA', 'E.A.'],
                ['NMV', 'N.M.V.'],
              ] as [RateType, string][]
            }
          />
        )}
        <div className="two">
          {loan && (
            <Field label={`Tasa ${rateName} (%)`}>
              <input inputMode="decimal" placeholder="0" value={rate} onChange={(e) => setRate(e.target.value)} />
            </Field>
          )}
          <Field label="Día de pago">
            <input
              inputMode="numeric"
              placeholder="1 a 31"
              value={day}
              onChange={(e) => setDay(e.target.value.replace(/\D/g, '').slice(0, 2))}
            />
          </Field>
        </div>
      </Form>
      {debt && (
        <Confirm
          label="Archivar deuda"
          sure="Dejará de aparecer. Sus movimientos se conservan."
          act={async () => {
            if (await run(() => api.update('debts', debt.id, { archived: true }), 'Deuda archivada')) close()
          }}
        />
      )}
    </Sheet>
  )
}

export function GoalForm({ goal }: { goal?: Goal }) {
  const { api, run, close } = useApp()
  const [name, setName] = useState(goal?.name ?? ''),
    [target, setTarget] = useState(goal?.target ?? 0),
    [initial, setInitial] = useState(goal?.initial ?? 0),
    [date, setDate] = useState(goal?.target_date ?? '')
  const submit = () => {
    const row = { name: name.trim(), target, initial, target_date: date || null }
    return run(() => (goal ? api.update('goals', goal.id, row) : api.insert('goals', row)), 'Meta guardada')
  }
  return (
    <Sheet title={goal ? 'Editar meta' : 'Nueva meta'}>
      <Form
        check={() => (!name.trim() ? 'Escribe un nombre.' : !target ? 'Escribe cuánto quieres reunir.' : null)}
        submit={submit}
        label="Guardar meta"
      >
        <Field label="Nombre">
          <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Money label="Cuánto quieres reunir" value={target} set={setTarget} />
        <Money optional label="Ahorrado antes de usar la app" value={initial} set={setInitial} />
        <Field label="Fecha límite (opcional)">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </Form>
      {goal && (
        <Confirm
          label="Archivar meta"
          sure="Dejará de aparecer. Sus movimientos se conservan."
          act={async () => {
            if (await run(() => api.update('goals', goal.id, { archived: true }), 'Meta archivada')) close()
          }}
        />
      )}
    </Sheet>
  )
}

const ICONS = '🛒 🏠 💡 🚌 🚗 🍽️ ☕ 🩺 💊 📚 🎬 🎁 👕 🐾 🧒 📱 ✈️ 🧾 🔧 📦 💼 💻 ➕'.split(' ')
export function CategoryForm({ category, kind: k }: { category?: Category; kind?: 'income' | 'expense' }) {
  const { api, run, close } = useApp()
  const kind = category?.kind ?? k ?? 'expense'
  const [name, setName] = useState(category?.name ?? ''),
    [icon, setIcon] = useState(category?.icon ?? '📦'),
    [budget, setBudget] = useState(category?.monthly_budget ?? 0)
  const submit = () => {
    const row = { name: name.trim(), icon, monthly_budget: kind === 'expense' ? budget || null : null }
    return run(
      () => (category ? api.update('categories', category.id, row) : api.insert('categories', { ...row, kind })),
      'Categoría guardada',
    )
  }
  return (
    <Sheet title={category ? 'Editar categoría' : 'Nueva categoría'}>
      <Form check={() => (name.trim() ? null : 'Escribe un nombre.')} submit={submit} label="Guardar categoría">
        <Field label="Nombre">
          <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        </Field>
        {kind === 'expense' && (
          <Money
            optional
            label="Presupuesto mensual"
            value={budget}
            set={setBudget}
            hint="Se aplica a todos los meses."
          />
        )}
        <Chips label="Ícono" value={icon} set={setIcon} options={ICONS.map((i) => [i, i])} />
      </Form>
      {category && (
        <Confirm
          label="Archivar categoría"
          sure="No podrás elegirla en movimientos nuevos. Los anteriores se conservan."
          act={async () => {
            if (await run(() => api.update('categories', category.id, { archived: true }), 'Categoría archivada'))
              close()
          }}
        />
      )}
    </Sheet>
  )
}
