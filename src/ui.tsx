import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { digits, thousands } from './lib/format'
import type { Api, Data } from './lib/types'

export interface Ctx {
  api: Api
  data: Data
  month: string
  today: string
  run: (f: () => Promise<unknown>, done?: string) => Promise<boolean>
  open: (s: ReactNode) => void
  close: () => void
}
export const AppCtx = createContext<Ctx>(null!)
export const useApp = () => useContext(AppCtx)

const PATHS: Record<string, string> = {
  home: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z',
  budget: 'M4 6h16M4 12h11M4 18h7',
  debt: 'M3 6h18v12H3zM3 10h18M7 15h3',
  goal: 'M6 21V4m0 1h12l-3 4 3 4H6',
  plus: 'M12 5v14M5 12h14',
  gear: 'M4 7h9m4 0h3M4 17h3m4 0h9M15 4.5v5M9 14.5v5',
  left: 'm15 5-7 7 7 7',
  right: 'm9 5 7 7-7 7',
  close: 'M6 6l12 12M18 6 6 18',
}
export const Icon = ({ n }: { n: string }) => (
  <svg
    viewBox="0 0 24 24"
    width="24"
    height="24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={PATHS[n]} />
  </svg>
)

export function Sheet({ title, children }: { title: string; children: ReactNode }) {
  const { close } = useApp()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <header>
        <h2>{title}</h2>
        <button className="round" aria-label="Cerrar" onClick={close}>
          <Icon n="close" />
        </button>
      </header>
      {children}
    </dialog>
  )
}

export function Money({
  label,
  value,
  set,
  big,
  hint,
  optional,
}: {
  label: string
  value: number
  set: (n: number) => void
  big?: boolean
  hint?: string
  optional?: boolean
}) {
  return (
    <label className={big ? 'field big' : 'field'}>
      <span>
        {label}
        {optional && <small> (opcional)</small>}
      </span>
      <div className="money">
        <b aria-hidden="true">$</b>
        <input
          inputMode="numeric"
          autoComplete="off"
          placeholder="0"
          value={thousands(value)}
          onChange={(e) => set(digits(e.target.value))}
        />
      </div>
      {hint && <small>{hint}</small>}
    </label>
  )
}
export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  )
}
export function Chips<T extends string>({
  label,
  value,
  set,
  options,
}: {
  label: string
  value: T
  set: (v: T) => void
  options: [T, string][]
}) {
  return (
    <div className="field" role="group" aria-label={label}>
      <span>{label}</span>
      <div className="chips">
        {options.map(([v, t]) => (
          <button type="button" key={v} aria-pressed={v === value} onClick={() => set(v)}>
            {t}
          </button>
        ))}
      </div>
    </div>
  )
}
export function Form({
  children,
  submit,
  label,
  check,
}: {
  children: ReactNode
  submit: () => Promise<boolean>
  label: string
  check: () => string | null
}) {
  const [busy, setBusy] = useState(false),
    [err, setErr] = useState<string | null>(null)
  const { close } = useApp()
  const go = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const problem = check()
    setErr(problem)
    if (problem) return
    setBusy(true)
    const done = await submit()
    setBusy(false)
    if (done) close()
  }
  return (
    <form onSubmit={go}>
      {children}
      {err && (
        <p className="error" role="alert">
          {err}
        </p>
      )}
      <button className="primary" disabled={busy}>
        {busy ? 'Guardando…' : label}
      </button>
    </form>
  )
}
/** Botón que pide un segundo toque antes de actuar. */
export function Confirm({ label, sure, act }: { label: string; sure: string; act: () => void }) {
  const [on, setOn] = useState(false)
  return on ? (
    <div className="confirm">
      <p>{sure}</p>
      <button type="button" className="danger" onClick={act}>
        {label}
      </button>
      <button type="button" className="ghost" onClick={() => setOn(false)}>
        Cancelar
      </button>
    </div>
  ) : (
    <button type="button" className="ghost warn" onClick={() => setOn(true)}>
      {label}
    </button>
  )
}
export const Meter = ({ v, max, label }: { v: number; max: number; label: string }) => (
  <div className={'meter' + (v > max ? ' over' : '')} role="img" aria-label={label}>
    <i style={{ width: Math.min(100, max ? (v / max) * 100 : 0) + '%' }} />
  </div>
)
