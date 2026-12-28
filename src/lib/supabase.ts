import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Api, Data, Tx } from './types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null

const KNOWN: [RegExp, string][] = [
  [/failed to fetch|network|load failed/i, 'Sin conexión. Revisa tu internet e intenta de nuevo.'],
  [/invalid login/i, 'El correo o la contraseña no coinciden.'],
  [/not confirmed/i, 'Confirma tu correo con el enlace que te enviamos y vuelve a entrar.'],
  [/already registered/i, 'Ese correo ya tiene cuenta. Entra con tu contraseña.'],
  [/rate limit|security purposes/i, 'Demasiados intentos. Espera unos minutos.'],
  [/password/i, 'La contraseña no cumple los requisitos. Usa al menos 12 caracteres.'],
  [/jwt|session/i, 'Tu sesión venció. Vuelve a entrar.'],
]
export const message = (e: unknown) => {
  const m = String((e as { message?: string })?.message ?? e)
  return KNOWN.find(([r]) => r.test(m))?.[1] ?? m
}
const ok = <T>({ data, error }: { data: T; error: unknown }) => {
  if (error) throw new Error(message(error))
  return data
}
/** PostgREST no da error si un update o delete no toca filas (otra persona lo borró, o RLS lo impide). */
const touched = (r: { data: unknown[] | null; error: unknown }, fail: string) => {
  if (!ok(r)?.length) throw new Error(fail)
}

export function cloudApi(sb: SupabaseClient, me: string): Api {
  let household = ''
  const rpc = async (fn: string, args = {}) => {
    ok(await sb.rpc(fn, args))
  }
  // Supabase limita las filas por respuesta: se lee por páginas.
  const allTxs = async () => {
    const out: Tx[] = []
    for (let i = 0; ; i += 1000) {
      const page = ok(
        await sb
          .from('transactions')
          .select('*')
          .order('created_at')
          .order('id')
          .range(i, i + 999),
      ) as Tx[]
      out.push(...page)
      if (page.length < 1000) return out
    }
  }
  return {
    demo: false,
    async load() {
      const h = ok(await sb.from('households').select('id,name,invite_code').maybeSingle()) as Data['household'] | null
      if (!h) return null
      household = h.id
      const get = async (t: string) => ok(await sb.from(t).select('*').order('created_at')) as any[]
      const [members, categories, debts, goals, txs] = await Promise.all([
        get('members'),
        get('categories'),
        get('debts'),
        get('goals'),
        allTxs(),
      ])
      return { me, household: h, members, categories, debts, goals, txs }
    },
    async insert(t, row) {
      ok(await sb.from(t).insert({ ...row, household_id: household }))
    },
    async update(t, id, patch) {
      touched(
        await sb.from(t).update(patch).eq('id', id).select('id'),
        'No se guardó: el registro ya no existe o no tienes permiso para cambiarlo.',
      )
    },
    async removeTx(id) {
      touched(
        await sb.from('transactions').delete().eq('id', id).select('id'),
        'No se eliminó: el movimiento ya no existe o no tienes permiso para borrarlo.',
      )
    },
    createHousehold: (p_name, p_member) => rpc('create_household', { p_name, p_member }),
    joinHousehold: (p_code, p_member) => rpc('join_household', { p_code, p_member }),
    removeMember: (p_user) => rpc('remove_member', { p_user }),
    leave: () => rpc('leave_household'),
    async signOut() {
      await sb.auth.signOut({ scope: 'local' })
    },
  }
}
