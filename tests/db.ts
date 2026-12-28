// Postgres embebido para probar las migraciones tal como las ve Supabase.
import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

export const [A, B, C] = ['a', 'b', 'c'].map((x) => `${x.repeat(8)}-0000-4000-8000-000000000000`)
const DIR = 'supabase/migrations'

/** Archivos de migración en el orden en que se aplican. */
export const migrations = () =>
  readdirSync(DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort()
export const sqlOf = (file: string) => readFileSync(`${DIR}/${file}`, 'utf8')

/** Crea la base con los roles de Supabase y aplica las migraciones indicadas (por defecto, todas). */
export async function newDb(files = migrations()) {
  const db = new PGlite()
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid',true),'')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    insert into auth.users values ('${A}'),('${B}'),('${C}');`)
  for (const f of files) await db.exec(sqlOf(f))
  const as = async (u: string, q: string) => {
    await db.exec(`reset role; set app.uid='${u}'; set role authenticated`)
    try {
      return (await db.query<any>(q)).rows
    } finally {
      await db.exec('reset role')
    }
  }
  return { db, as }
}
