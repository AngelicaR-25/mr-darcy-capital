import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import { cloudApi } from '../src/lib/supabase'

/** Cliente falso: cada consulta termina en `.select()` y responde lo indicado. */
const fake = (res: { data: unknown[] | null; error: unknown }) => {
  const calls: string[] = []
  const q: any = new Proxy(
    {},
    {
      get:
        (_, op: string) =>
        (...a: unknown[]) => {
          calls.push(`${op}(${a.join(',')})`)
          return op === 'select' ? Promise.resolve(res) : q
        },
    },
  )
  return { sb: { from: () => q } as unknown as SupabaseClient, calls }
}

describe('update y removeTx', () => {
  it('avisan si no afectan filas', async () => {
    const { sb } = fake({ data: [], error: null })
    await expect(cloudApi(sb, 'u').update('transactions', 'x', { amount: 1 })).rejects.toThrow(
      /No se guardó.*ya no existe o no tienes permiso/,
    )
    await expect(cloudApi(sb, 'u').removeTx('x')).rejects.toThrow(/No se eliminó.*ya no existe o no tienes permiso/)
  })
  it('piden las filas afectadas y pasan si hay una', async () => {
    const { sb, calls } = fake({ data: [{ id: 'x' }], error: null })
    await cloudApi(sb, 'u').update('debts', 'x', { name: 'n' })
    await cloudApi(sb, 'u').removeTx('x')
    expect(calls.filter((c) => c.startsWith('select'))).toEqual(['select(id)', 'select(id)'])
  })
  it('mantienen el error de la base, por ejemplo una regla de 0002', async () => {
    const { sb } = fake({ data: null, error: { message: 'La categoría está archivada' } })
    await expect(cloudApi(sb, 'u').update('transactions', 'x', {})).rejects.toThrow('La categoría está archivada')
  })
})
