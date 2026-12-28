export const avatars = [
  { id: 'mage', label: 'Mago', symbol: '🧙' },
  { id: 'knight', label: 'Cavaleiro', symbol: '🛡️' },
  { id: 'dragon', label: 'Dragão', symbol: '🐉' },
  { id: 'scribe', label: 'Escriba', symbol: '🪶' },
]

export function authError(error: unknown) {
  const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : ''
  switch (code) {
    case 'INVALID_EMAIL_OR_PASSWORD': return 'Email ou senha incorretos.'
    case 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL':
    case 'USER_ALREADY_EXISTS': return 'Já existe uma conta com esse email. Faça login.'
    case 'INVALID_ORIGIN': return 'Abra a Wiki em atrias.petersouza.dev para continuar com segurança.'
    case 'PASSWORD_TOO_SHORT': return 'Escolha uma senha mais forte, com pelo menos 8 caracteres.'
    case 'TOO_MANY_REQUESTS': return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.'
    default: return 'Não foi possível concluir. Verifique sua conexão e tente novamente.'
  }
}
