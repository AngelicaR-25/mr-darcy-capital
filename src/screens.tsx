import { useEffect, useState } from 'react'
import { CategoryForm, DebtForm, GoalForm, TxForm } from './forms'
import { bar, budgets, debtStatus, goalStatus, monthFlow, monthOf, payoffMonths } from './lib/finance'
import { cop, dayLabel, monthName, shortDay, span } from './lib/format'
import type { Tx } from './lib/types'
import { Confirm, Meter, Sheet, useApp } from './ui'

export function Home() {
  const { data, month, today, open } = useApp()
  const [q, setQ] = useState('')
  const f = monthFlow(data.txs, month),
    squares = bar(f)
  const current = month === monthOf(today)
  const pending = current
    ? data.debts
        .filter((d) => !d.archived)
        .map((d) => ({ d, s: debtStatus(d, data.txs, today) }))
        .filter((x) => x.s.pending > 0)
    : []
  const title = (t: Tx) => {
    const c = data.categories.find((x) => x.id === t.category_id),
      d = data.debts.find((x) => x.id === t.debt_id),
      g = data.goals.find((x) => x.id === t.goal_id)
    if (c)
      return {
        icon: c.icon,
        name: t.note || c.name,
        sub: [t.note && c.name, d && `${d.name}${t.installments > 1 ? `, ${t.installments} cuotas` : ''}`],
      }
    if (d) return { icon: '💳', name: `Pago de ${d.name}`, sub: [t.note] }
    return { icon: '🎯', name: `${t.kind === 'saving' ? 'Ahorro' : 'Retiro'}: ${g?.name}`, sub: [t.note] }
  }
  const who = (t: Tx) => (data.members.length > 1 ? data.members.find((m) => m.user_id === t.created_by)?.name : null)
  const plain = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
  const rows = data.txs
    .filter((t) => monthOf(t.date) === month)
    .map((t) => ({ t, ...title(t), who: who(t) }))
    .filter((r) => !q || plain([r.name, ...r.sub, r.who].join(' ')).includes(plain(q)))
    .sort((a, b) => b.t.date.localeCompare(a.t.date) || b.t.created_at.localeCompare(a.t.created_at))
  const days = [...new Set(rows.map((r) => r.t.date))]
  const parts = [
    ['cash', 'Gastos', f.cash],
    ['debts', 'Deudas', f.debts],
    ['saved', 'Ahorro', f.saved],
  ] as const
  return (
    <>
      <section className="hero">
        <p>{f.left < 0 ? `Te pasaste en ${monthName(month)}` : `Te queda de ${monthName(month)}`}</p>
        <h1>{cop(Math.abs(f.left))}</h1>
        {squares ? (
          <>
            <div className="bar" role="img" aria-label={`De ${cop(f.income)} que entraron, te quedan ${cop(f.left)}`}>
              {squares.map((k, i) => (
                <i key={i} className={k} />
              ))}
            </div>
            <p className="tiny">Cada cuadro es el 5 % de los {cop(f.income)} que entraron.</p>
          </>
        ) : (
          <p className="tiny">Registra un ingreso y verás aquí cuánto del mes te queda.</p>
        )}
        <dl>
          {parts.map(([k, t, v]) => (
            <div key={k}>
              <dt>
                <i className={k} />
                {t}
              </dt>
              <dd>{cop(v)}</dd>
            </div>
          ))}
        </dl>
        {f.card > 0 && (
          <p className="tiny">Con tarjeta compraste {cop(f.card)}. Se descuenta cuando pagues la tarjeta.</p>
        )}
      </section>
      <div className="page">
        {pending.length > 0 && (
          <section>
            <h2>Por pagar este mes</h2>
            <ul className="list">
              {pending.map(({ d, s }) => (
                <li key={d.id}>
                  <button onClick={() => open(<TxForm mode="debt_payment" debt={d.id} amount={s.pending} />)}>
                    <span>
                      <b>{d.name}</b>
                      <small className={s.state === 'late' ? 'bad' : ''}>
                        {s.due
                          ? (s.state === 'late' ? 'Venció el ' : s.due === today ? 'Vence hoy, ' : 'Vence el ') +
                            shortDay(s.due)
                          : 'Sin fecha de pago'}
                      </small>
                    </span>
                    <strong>{cop(s.pending)}</strong>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <h2>Movimientos</h2>
          <input
            type="search"
            id="buscar"
            aria-label="Buscar movimientos del mes"
            placeholder="Buscar en el mes"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {!rows.length && (
            <p className="empty">
              {q
                ? 'Nada coincide con esa búsqueda.'
                : 'Aún no hay movimientos este mes. Toca + para agregar el primero.'}
            </p>
          )}
          {days.map((d) => (
            <div key={d}>
              <h3>{dayLabel(d)}</h3>
              <ul className="list">
                {rows
                  .filter((r) => r.t.date === d)
                  .map(({ t, icon, name, sub, who }) => (
                    <li key={t.id}>
                      <button onClick={() => open(<TxForm tx={t} />)}>
                        <em aria-hidden="true">{icon}</em>
                        <span>
                          <b>{name}</b>
                          <small>{[...sub, who].filter(Boolean).join(' · ')}</small>
                        </span>
                        <strong className={t.kind === 'income' || t.kind === 'withdrawal' ? 'good' : ''}>
                          {t.kind === 'income' || t.kind === 'withdrawal' ? '+' : '−'}
                          {cop(t.amount)}
                        </strong>
                      </button>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </section>
      </div>
    </>
  )
}

export function Budget() {
  const { data, month, open } = useApp()
  const rows = budgets(data.categories, data.txs, month)
  const total = rows.reduce((s, r) => s + (r.budget ?? 0), 0),
    spent = rows.reduce((s, r) => s + (r.budget ? r.spent : 0), 0)
  const set = rows.filter((r) => r.budget).sort((a, b) => b.spent / b.budget! - a.spent / a.budget!),
    rest = rows.filter((r) => !r.budget)
  return (
    <>
      <section className="hero">
        <p>{spent > total ? 'Por encima del presupuesto' : 'Disponible del presupuesto'}</p>
        <h1>{cop(Math.abs(total - spent))}</h1>
        {total > 0 && <Meter v={spent} max={total} label={`${cop(spent)} de ${cop(total)}`} />}
        <p className="tiny">
          {total
            ? `Gastaste ${cop(spent)} de ${cop(total)}, con las compras de tarjeta incluidas.`
            : 'Toca una categoría para ponerle un tope mensual.'}
        </p>
      </section>
      <div className="page">
        <ul className="list roomy">
          {set.map(({ category: c, spent, budget }) => (
            <li key={c.id}>
              <button className="stack" onClick={() => open(<CategoryForm category={c} />)}>
                <span className="row">
                  <b>
                    {c.icon} {c.name}
                  </b>
                  <strong className={spent > budget! ? 'bad' : ''}>
                    {spent > budget! ? `${cop(spent - budget!)} de más` : `Quedan ${cop(budget! - spent)}`}
                  </strong>
                </span>
                <Meter v={spent} max={budget!} label={`${cop(spent)} de ${cop(budget!)}`} />
                <small>
                  {cop(spent)} de {cop(budget!)}
                </small>
              </button>
            </li>
          ))}
        </ul>
        {rest.length > 0 && (
          <section>
            <h2>Sin presupuesto</h2>
            <ul className="list">
              {rest.map(({ category: c, spent }) => (
                <li key={c.id}>
                  <button onClick={() => open(<CategoryForm category={c} />)}>
                    <em aria-hidden="true">{c.icon}</em>
                    <span>
                      <b>{c.name}</b>
                    </span>
                    <strong>{cop(spent)}</strong>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <button className="secondary" onClick={() => open(<CategoryForm />)}>
          Agregar categoría
        </button>
      </div>
    </>
  )
}

export function Debts() {
  const { data, today, open } = useApp()
  const rows = data.debts.filter((d) => !d.archived).map((d) => ({ d, s: debtStatus(d, data.txs, today) }))
  const total = rows.reduce((t, r) => t + Math.max(0, r.s.total), 0),
    pending = rows.reduce((t, r) => t + r.s.pending, 0)
  const withInterest = rows.some((r) => r.s.interest > 0)
  return (
    <>
      <section className="hero">
        <p>Deben en total</p>
        <h1>{cop(total)}</h1>
        <p className="tiny">
          {pending ? `Este mes faltan por pagar ${cop(pending)}.` : 'No hay cuotas pendientes este mes.'}
          {withInterest && ' El total incluye los intereses de los créditos hasta hoy.'}
        </p>
      </section>
      <div className="page">
        {!rows.length && <p className="empty">Agrega una tarjeta o un crédito para seguir su saldo y sus cuotas.</p>}
        {rows.map(({ d, s }) => {
          const loan = d.kind === 'loan',
            n = loan ? payoffMonths(s.balance, d.annual_rate, d.installment, d.rate_type, d.insurance) : null
          return (
            <article key={d.id}>
              <div className="row">
                <h2>{d.name}</h2>
                <button className="link" onClick={() => open(<DebtForm debt={d} />)} aria-label={`Editar ${d.name}`}>
                  Editar
                </button>
              </div>
              {loan ? (
                <>
                  <div className="split">
                    <h3>Hoy debes</h3>
                    <dl>
                      <div>
                        <dt>Capital</dt>
                        <dd>{cop(s.balance)}</dd>
                      </div>
                      <div>
                        <dt>Intereses hasta hoy</dt>
                        <dd>{cop(s.interest)}</dd>
                      </div>
                      <div className="sum">
                        <dt>Total</dt>
                        <dd>{cop(s.total)}</dd>
                      </div>
                    </dl>
                  </div>
                  {s.next && (
                    <div className="split">
                      <h3>Próxima cuota, {shortDay(s.next.date)}</h3>
                      <dl>
                        <div>
                          <dt>Intereses</dt>
                          <dd>{cop(s.next.interest)}</dd>
                        </div>
                        <div>
                          <dt>Capital</dt>
                          <dd>{cop(s.next.capital)}</dd>
                        </div>
                        <div>
                          <dt>Seguros</dt>
                          <dd>{cop(s.next.insurance)}</dd>
                        </div>
                        <div className="sum">
                          <dt>Total</dt>
                          <dd>{cop(s.next.total)}</dd>
                        </div>
                      </dl>
                    </div>
                  )}
                </>
              ) : (
                <p className="figure">
                  {cop(Math.abs(s.balance))}
                  {s.balance < 0 && ' a favor'}
                </p>
              )}
              <p>
                {s.state === 'paid' ? (
                  `Pagaste ${cop(s.paid)} este mes.`
                ) : s.pending > 0 ? (
                  <>
                    <span className={s.state === 'late' ? 'bad' : ''}>
                      {s.state === 'late' ? 'Cuota vencida' : 'Cuota pendiente'}: {cop(s.pending)}
                    </span>
                    {s.due && `, ${s.state === 'late' ? 'venció' : 'vence'} el ${shortDay(s.due)}`}
                  </>
                ) : (
                  'Sin cuota pendiente este mes.'
                )}
              </p>
              {loan && n !== null && n > 0 && (
                <p className={n === Infinity ? 'bad' : ''}>
                  {n === Infinity
                    ? 'La cuota, sin el seguro, no alcanza a cubrir los intereses.'
                    : `A este ritmo, con la cuota sin seguro, terminan en ${span(n)}.`}
                </p>
              )}
              {s.payments.length > 0 && (
                <div className="split">
                  <h3>Pagos registrados</h3>
                  <ul className="list">
                    {[...s.payments].reverse().map((p) => (
                      <li key={p.id} className="pay">
                        <span>
                          <b>{shortDay(p.date)}</b>
                          <small>
                            Seguro {cop(p.insurance)} · Intereses {cop(p.interest)} · Capital {cop(p.capital)}
                          </small>
                        </span>
                        <strong>{cop(p.amount)}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <small>
                {loan
                  ? `Estimado con la tasa ${d.rate_type === 'NMV' ? 'N.M.V.' : 'E.A.'} que registraste y días de 30/360.`
                  : 'No incluye intereses ni cuota de manejo.'}{' '}
                Ajústalo con cada extracto.
              </small>
              <button
                className="secondary"
                onClick={() => open(<TxForm mode="debt_payment" debt={d.id} amount={s.pending || undefined} />)}
              >
                Registrar pago
              </button>
            </article>
          )
        })}
        <button className="secondary" onClick={() => open(<DebtForm />)}>
          Agregar deuda
        </button>
      </div>
    </>
  )
}

export function Goals() {
  const { data, today, open } = useApp()
  const rows = data.goals.filter((g) => !g.archived).map((g) => ({ g, s: goalStatus(g, data.txs, today) }))
  return (
    <>
      <section className="hero">
        <p>Ahorrado en metas</p>
        <h1>{cop(rows.reduce((t, r) => t + r.s.saved, 0))}</h1>
      </section>
      <div className="page">
        {!rows.length && <p className="empty">Crea una meta y la app calcula cuánto guardar cada mes.</p>}
        {rows.map(({ g, s }) => (
          <article key={g.id}>
            <div className="row">
              <h2>{g.name}</h2>
              <button className="link" onClick={() => open(<GoalForm goal={g} />)} aria-label={`Editar ${g.name}`}>
                Editar
              </button>
            </div>
            <p className="figure">
              {cop(s.saved)} <small>de {cop(g.target)}</small>
            </p>
            <div className="goal">
              <Meter
                v={Math.min(s.saved, g.target)}
                max={g.target}
                label={`${Math.floor((s.saved / g.target) * 100)} %`}
              />
            </div>
            <p>
              {!s.missing ? (
                'Meta cumplida.'
              ) : s.late ? (
                <span className="bad">La fecha ya pasó y faltan {cop(s.missing)}.</span>
              ) : s.monthly ? (
                `Guarden ${cop(s.monthly)} al mes para llegar en ${monthName(g.target_date!.slice(0, 7))} de ${g.target_date!.slice(0, 4)}.`
              ) : (
                `Faltan ${cop(s.missing)}.`
              )}
            </p>
            <button className="secondary" onClick={() => open(<TxForm mode="saving" goal={g.id} />)}>
              Guardar o retirar
            </button>
          </article>
        ))}
        <button className="secondary" onClick={() => open(<GoalForm />)}>
          Agregar meta
        </button>
      </div>
    </>
  )
}

let installEvent: any = null
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  installEvent = e
})

export function Settings() {
  const { api, data, run, close, open } = useApp()
  const me = data.members.find((m) => m.user_id === data.me)
  const [code, setCode] = useState(false),
    [copied, setCopied] = useState(''),
    [canInstall, setCan] = useState(!!installEvent)
  useEffect(() => {
    const f = () => setCan(true)
    addEventListener('beforeinstallprompt', f)
    return () => removeEventListener('beforeinstallprompt', f)
  }, [])
  const kinds = {
    income: 'Ingreso',
    expense: 'Gasto',
    debt_payment: 'Pago de deuda',
    saving: 'Ahorro',
    withdrawal: 'Retiro de ahorro',
  }
  const csv = () => {
    const cell = (v: unknown) => {
      let s = String(v ?? '')
      if (typeof v === 'string' && /^[=+\-@\t]/.test(s)) s = "'" + s
      return `"${s.replace(/"/g, '""')}"`
    }
    const nameOf = (xs: { id: string; name: string }[], id: string | null) => xs.find((x) => x.id === id)?.name ?? ''
    const lines = [
      ['Fecha', 'Tipo', 'Valor', 'Categoría', 'Deuda o tarjeta', 'Cuotas', 'Meta', 'Nota', 'Registró'],
      ...[...data.txs]
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((t) => [
          t.date,
          kinds[t.kind],
          t.amount,
          nameOf(data.categories, t.category_id),
          nameOf(data.debts, t.debt_id),
          t.installments,
          nameOf(data.goals, t.goal_id),
          t.note,
          data.members.find((m) => m.user_id === t.created_by)?.name ?? '',
        ]),
    ]
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob(['\ufeff' + lines.map((l) => l.map(cell).join(';')).join('\r\n')], { type: 'text/csv' }),
    )
    a.download = 'mr-darcy-capital.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  return (
    <Sheet title="Ajustes">
      <section>
        <h3>{data.household.name}</h3>
        <ul className="list">
          {data.members.map((m) => (
            <li key={m.user_id} className="plain">
              <span>
                <b>{m.name}</b>
                <small>{m.role === 'owner' ? 'Administra el hogar' : 'Miembro'}</small>
              </span>
              {!api.demo && me?.role === 'owner' && m.user_id !== data.me && (
                <Confirm
                  label={`Retirar a ${m.name}`}
                  sure="Perderá el acceso de inmediato. Lo que registró se conserva."
                  act={() => run(() => api.removeMember(m.user_id), 'Persona retirada')}
                />
              )}
            </li>
          ))}
        </ul>
        <p>Todas las personas del hogar ven y editan todo.</p>
        {code ? (
          <div className="code">
            <output>{data.household.invite_code.match(/.{1,4}/g)!.join(' ')}</output>
            <button
              className="secondary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(data.household.invite_code)
                  setCopied('Código copiado')
                } catch {
                  setCopied('Copia el código a mano')
                }
              }}
            >
              {copied || 'Copiar código'}
            </button>
            <small>
              {api.demo
                ? 'Código de ejemplo: no abre ningún hogar.'
                : 'Sirve una sola vez. Compártelo solo con quien vaya a entrar.'}
            </small>
          </div>
        ) : (
          <button className="secondary" onClick={() => setCode(true)}>
            Invitar a alguien
          </button>
        )}
      </section>
      <section>
        <h3>Categorías de ingreso</h3>
        <div className="chips">
          {data.categories
            .filter((c) => c.kind === 'income' && !c.archived)
            .map((c) => (
              <button key={c.id} onClick={() => open(<CategoryForm category={c} />)}>
                {c.icon} {c.name}
              </button>
            ))}
          <button onClick={() => open(<CategoryForm kind="income" />)}>Agregar</button>
        </div>
      </section>
      {import.meta.env.MODE !== 'vitrina' && (
        <section>
          <h3>Respaldo</h3>
          <button className="secondary" onClick={csv}>
            Descargar movimientos para Excel
          </button>
        </section>
      )}
      {import.meta.env.MODE !== 'vitrina' && (
        <section>
          <h3>Instalar en el celular</h3>
          {canInstall ? (
            <button
              className="secondary"
              onClick={async () => {
                await installEvent?.prompt()
                installEvent = null
                setCan(false)
              }}
            >
              Instalar app
            </button>
          ) : (
            <p>En iPhone: Compartir y luego Agregar a inicio. En Android: menú del navegador y luego Instalar app.</p>
          )}
        </section>
      )}
      <section>
        {api.demo ? (
          <button
            className="secondary"
            onClick={() => {
              close()
              api.signOut()
            }}
          >
            {import.meta.env.MODE === 'vitrina' ? 'Restablecer el ejemplo' : 'Salir del ejemplo y borrarlo'}
          </button>
        ) : (
          <button className="secondary" onClick={() => api.signOut()}>
            Cerrar sesión
          </button>
        )}
      </section>
      {!api.demo && data.members.length > 1 && (
        <section>
          <Confirm
            label="Salir del hogar"
            sure={
              'Perderás el acceso. Los datos quedan para las demás personas.' +
              (me?.role === 'owner' ? ' La administración pasa a la persona más antigua del hogar.' : '')
            }
            act={async () => {
              if (await run(() => api.leave())) close()
            }}
          />
        </section>
      )}
    </Sheet>
  )
}
