import logo from './assets/logo.png'
import { useState, type FormEvent, type ReactNode } from 'react'
import { MIN_PASSWORD, passwordProblem } from './lib/password'
import { message, supabase } from './lib/supabase'
import type { Api } from './lib/types'
import { Field } from './ui'

const Frame = ({ children }: { children: ReactNode }) => (
  <main className="access">
    <div className="hero">
      <img src={logo} alt="" width="112" height="112" />
      <h1>Mr. Darcy Capital</h1>
    </div>
    <div className="page">{children}</div>
  </main>
)

function useSubmit(f: () => Promise<string | void>) {
  const [busy, setBusy] = useState(false),
    [msg, setMsg] = useState<{ t: string; bad: boolean } | null>(null)
  const go = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setMsg(null)
    try {
      const t = await f()
      if (t) setMsg({ t, bad: false })
    } catch (x) {
      setMsg({ t: message(x), bad: true })
    }
    setBusy(false)
  }
  return {
    busy,
    go,
    setMsg,
    note: msg && (
      <p className={msg.bad ? 'error' : 'note'} role="status">
        {msg.t}
      </p>
    ),
  }
}
const must = ({ error }: { error: unknown }) => {
  if (error) throw error
}

export function Login({ demo }: { demo: () => void }) {
  const [mode, setMode] = useState<'in' | 'up' | 'reset'>('in'),
    [email, setEmail] = useState(''),
    [pass, setPass] = useState('')
  const s = useSubmit(async () => {
    const back = location.origin
    if (mode === 'in') return must(await supabase!.auth.signInWithPassword({ email, password: pass }))
    if (mode === 'reset') {
      must(await supabase!.auth.resetPasswordForEmail(email, { redirectTo: back }))
      return 'Si el correo tiene cuenta, te llegará un enlace para cambiar la contraseña.'
    }
    const bad = passwordProblem(pass)
    if (bad) throw new Error(bad)
    const r = await supabase!.auth.signUp({ email, password: pass, options: { emailRedirectTo: back } })
    must(r)
    if (!r.data.session) return 'Te enviamos un correo. Abre el enlace para confirmar la cuenta y luego entra aquí.'
  })
  const go = (m: typeof mode) => {
    setMode(m)
    s.setMsg(null)
  }
  if (!supabase)
    return (
      <Frame>
        <p>
          Falta conectar la base de datos. Sigue los pasos del archivo README.md, o mira la app con datos de ejemplo.
        </p>
        <button className="primary" onClick={demo}>
          Ver con datos de ejemplo
        </button>
      </Frame>
    )
  return (
    <Frame>
      <form onSubmit={s.go}>
        <h2>{{ in: 'Entrar', up: 'Crear cuenta', reset: 'Recuperar contraseña' }[mode]}</h2>
        <Field label="Correo">
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        {mode !== 'reset' && (
          <Field label="Contraseña" hint={mode === 'up' ? `Mínimo ${MIN_PASSWORD} caracteres.` : undefined}>
            <input
              type="password"
              required
              autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
              value={pass}
              onChange={(e) => setPass(e.target.value)}
            />
          </Field>
        )}
        {s.note}
        <button className="primary" disabled={s.busy}>
          {{ in: 'Entrar', up: 'Crear cuenta', reset: 'Enviar enlace' }[mode]}
        </button>
      </form>
      <div className="links">
        {mode !== 'in' && (
          <button className="link" onClick={() => go('in')}>
            Ya tengo cuenta
          </button>
        )}
        {mode === 'in' && (
          <>
            <button className="link" onClick={() => go('up')}>
              Crear cuenta
            </button>
            <button className="link" onClick={() => go('reset')}>
              Olvidé mi contraseña
            </button>
          </>
        )}
        <button className="link" onClick={demo}>
          Ver con datos de ejemplo
        </button>
      </div>
    </Frame>
  )
}

export function NewPassword({ done }: { done: () => void }) {
  const [pass, setPass] = useState('')
  const s = useSubmit(async () => {
    const bad = passwordProblem(pass)
    if (bad) throw new Error(bad)
    must(await supabase!.auth.updateUser({ password: pass }))
    done()
  })
  return (
    <Frame>
      <form onSubmit={s.go}>
        <h2>Nueva contraseña</h2>
        <Field label="Contraseña" hint={`Mínimo ${MIN_PASSWORD} caracteres.`}>
          <input
            type="password"
            required
            autoComplete="new-password"
            value={pass}
            onChange={(e) => setPass(e.target.value)}
          />
        </Field>
        {s.note}
        <button className="primary" disabled={s.busy}>
          Cambiar contraseña
        </button>
      </form>
    </Frame>
  )
}

export function Onboarding({ api, done }: { api: Api; done: () => Promise<void> }) {
  const [join, setJoin] = useState(false),
    [name, setName] = useState(''),
    [home, setHome] = useState('Nuestra casa'),
    [code, setCode] = useState('')
  const s = useSubmit(async () => {
    await (join ? api.joinHousehold(code, name) : api.createHousehold(home, name))
    await done()
  })
  return (
    <Frame>
      <form onSubmit={s.go}>
        <h2>{join ? 'Entrar a un hogar' : 'Crear tu hogar'}</h2>
        <p>
          {join
            ? 'Pídele el código a quien creó el hogar. Está en Ajustes.'
            : 'Después podrás invitar a tu pareja o familia.'}
        </p>
        <Field label="Tu nombre">
          <input
            required
            maxLength={40}
            autoComplete="given-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        {join ? (
          <Field label="Código de invitación">
            <input
              required
              autoCapitalize="characters"
              autoComplete="off"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </Field>
        ) : (
          <Field label="Nombre del hogar">
            <input required maxLength={60} value={home} onChange={(e) => setHome(e.target.value)} />
          </Field>
        )}
        {s.note}
        <button className="primary" disabled={s.busy}>
          {join ? 'Entrar al hogar' : 'Crear hogar'}
        </button>
      </form>
      <div className="links">
        <button className="link" onClick={() => setJoin(!join)}>
          {join ? 'Prefiero crear un hogar' : 'Tengo un código de invitación'}
        </button>
        <button className="link" onClick={() => api.signOut()}>
          Cerrar sesión
        </button>
      </div>
    </Frame>
  )
}
