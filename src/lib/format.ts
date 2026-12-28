export const cop = (n: number) => (n < 0 ? '−' : '') + '$' + Math.abs(Math.round(n)).toLocaleString('es-CO')
export const digits = (s: string) => Number(s.replace(/\D/g, '').slice(0, 12)) || 0
export const thousands = (n: number) => (n ? n.toLocaleString('es-CO') : '')
const local = (day: string) =>
  new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10) || 1))
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
export const monthName = (m: string) => local(m + '-01').toLocaleDateString('es-CO', { month: 'long' })
export const monthLabel = (m: string) => `${cap(monthName(m))} ${m.slice(0, 4)}`
export const dayLabel = (d: string) =>
  cap(local(d).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' }))
export const shortDay = (d: string) =>
  local(d).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }).replace('.', '')
export const span = (n: number) => {
  const y = Math.floor(n / 12),
    m = n % 12
  return [y && `${y} ${y === 1 ? 'año' : 'años'}`, m && `${m} ${m === 1 ? 'mes' : 'meses'}`].filter(Boolean).join(' y ')
}
