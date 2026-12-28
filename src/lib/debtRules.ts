export interface DebtInput {
  name: string
  kind: 'card' | 'loan'
  rate: number
  day: string
  adjust: boolean
  balance: number
  lastPay: string
  installment: number
  insurance: number
  today: string
}

/** Validación del formulario de deudas. Devuelve el mensaje del primer problema, o null. */
export const debtProblem = (i: DebtInput) => {
  const loan = i.kind === 'loan'
  if (!i.name.trim()) return 'Escribe un nombre.'
  if (!(i.rate >= 0 && i.rate < 1000)) return 'La tasa no es válida.'
  if (i.day && !(+i.day >= 1 && +i.day <= 31)) return 'El día va de 1 a 31.'
  if (loan && i.adjust && !i.balance) return 'Escribe el saldo capital actual.'
  // Al ajustar el saldo con el extracto, los intereses deben correr desde el último pago o se cobrarían dos veces.
  if (loan && i.adjust && !i.lastPay)
    return 'Escribe la fecha del último pago: sin ella se cobrarían intereses dos veces.'
  if (loan && i.lastPay > i.today) return 'La fecha del último pago no puede ser futura.'
  if (loan && i.installment && i.insurance > i.installment) return 'El seguro no puede ser mayor que la cuota.'
  return null
}
