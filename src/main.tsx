import { StrictMode, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/gabarito'
import '@fontsource-variable/instrument-sans'
import './style.css'
import { Login, NewPassword, Onboarding } from './access'
import { ErrorBoundary } from './boundary'
import { TxForm } from './forms'
import { demoApi } from './lib/demo'
import { addMonths, isoDay, monthOf } from './lib/finance'
import { monthLabel } from './lib/format'
import { cloudApi, message, supabase } from './lib/supabase'
import type { Api, Data } from './lib/types'
import { Budget, Debts, Goals, Home, Settings } from './screens'
import { AppCtx, Icon } from './ui'

const TABS = [
  ['home', 'Inicio', Home],
  ['budget', 'Presupuesto', Budget],
  ['debt', 'Deudas', Debts],
  ['goal', 'Metas', Goals],
] as const
const SHOWCASE = import.meta.env.MODE === 'vitrina'

function Household({ api }: { api: Api }) {
  const [data, setData] = useState<Data | null | undefined>(undefined),
    [fail, setFail] = useState(''),
    [toast, setToast] = useState<{ t: string; bad?: boolean } | null>(null)
  const [tab, setTab] = useState(0),
    [today, setToday] = useState(isoDay(new Date())),
    [month, setMonth] = useState(monthOf(today)),
    [sheet, setSheet] = useState<ReactNode>(null),
    [n, setN] = useState(0)
  const load = useCallback(async () => {
    try {
      setData(await api.load())
      setFail('')
    } catch (e) {
      setFail(message(e))
    }
  }, [api])
  useEffect(() => {
    load()
    // Al volver a la app se traen los cambios de las demás personas.
    const f = () => {
      if (document.visibilityState === 'visible') {
        setToday(isoDay(new Date()))
        load()
      }
    }
    document.addEventListener('visibilitychange', f)
    addEventListener('online', f)
    return () => {
      document.removeEventListener('visibilitychange', f)
      removeEventListener('online', f)
    }
  }, [load])
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(null), toast.bad ? 6000 : 2500)
      return () => clearTimeout(t)
    }
  }, [toast])
  const run = async (f: () => Promise<unknown>, done?: string) => {
    try {
      await f()
      await load()
      if (done) setToast({ t: done })
      return true
    } catch (e) {
      setToast({ t: message(e), bad: true })
      await load()
      return false
    }
  }
  if (data === undefined)
    return (
      <main className="wait">
        {fail ? (
          <>
            <p className="error">{fail}</p>
            <button className="secondary" onClick={load}>
              Reintentar
            </button>
          </>
        ) : (
          <p role="status">Cargando…</p>
        )}
      </main>
    )
  if (data === null) return <Onboarding api={api} done={load} />
  const Screen = TABS[tab][2]
  const open = (s: ReactNode) => {
    setSheet(s)
    setN((x) => x + 1)
  }
  const nav = (i: number) => {
    const [icon, label] = TABS[i]
    return (
      <button
        key={label}
        aria-current={tab === i ? 'page' : undefined}
        onClick={() => {
          setTab(i)
          scrollTo(0, 0)
        }}
      >
        <Icon n={icon} />
        {label}
      </button>
    )
  }
  return (
    <AppCtx.Provider value={{ api, data, month, today, run, open, close: () => setSheet(null) }}>
      <header className="top">
        {tab < 2 ? (
          <div className="months">
            <button className="round" aria-label="Mes anterior" onClick={() => setMonth(addMonths(month, -1))}>
              <Icon n="left" />
            </button>
            <b>{monthLabel(month)}</b>
            <button className="round" aria-label="Mes siguiente" onClick={() => setMonth(addMonths(month, 1))}>
              <Icon n="right" />
            </button>
          </div>
        ) : (
          <b>{TABS[tab][1]}</b>
        )}
        <button className="round" aria-label="Ajustes" onClick={() => open(<Settings />)}>
          <Icon n="gear" />
        </button>
      </header>
      {api.demo && <p className="demo">Datos de ejemplo, no se guardan en la nube.</p>}
      {fail && (
        <p className="offline" role="status">
          {fail} Ves los últimos datos cargados.
        </p>
      )}
      <main>
        <Screen />
      </main>
      <nav aria-label="Secciones">
        {nav(0)}
        {nav(1)}
        <button className="add" aria-label="Agregar movimiento" onClick={() => open(<TxForm />)}>
          <Icon n="plus" />
        </button>
        {nav(2)}
        {nav(3)}
      </nav>
      {sheet && <div key={n}>{sheet}</div>}
      {toast && (
        <p
          className={'toast' + (toast.bad ? ' bad' : '')}
          role="status"
          popover="manual"
          ref={(e) => {
            if (e?.showPopover && !e.matches(':popover-open')) e.showPopover()
          }}
        >
          {toast.t}
        </p>
      )}
    </AppCtx.Provider>
  )
}

function App() {
  const [user, setUser] = useState<string | null | undefined>(supabase && !SHOWCASE ? undefined : null),
    [recovery, setRecovery] = useState(false),
    [demo, setDemo] = useState(SHOWCASE ? 1 : 0)
  useEffect(
    () =>
      supabase?.auth.onAuthStateChange((ev, s) => {
        if (ev === 'PASSWORD_RECOVERY') setRecovery(true)
        setUser(s?.user.id ?? null)
      }).data.subscription.unsubscribe,
    [],
  )
  const api = useMemo(
    () =>
      demo ? demoApi(() => setDemo((d) => (SHOWCASE ? d + 1 : 0))) : user && supabase ? cloudApi(supabase, user) : null,
    [demo, user],
  )
  if (recovery) return <NewPassword done={() => setRecovery(false)} />
  if (api) return <Household key={demo || user!} api={api} />
  if (user === undefined)
    return (
      <main className="wait">
        <p role="status">Cargando…</p>
      </main>
    )
  return <Login demo={() => setDemo(1)} />
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
