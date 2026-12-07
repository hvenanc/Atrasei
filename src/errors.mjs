import { passwordRequirements } from './password-policy.mjs';
class UserFacingError extends Error {}
export const userError = message => new UserFacingError(
  ['Identificador inválido.', 'Ação desconhecida.'].includes(message)
    ? 'Não foi possível concluir esta ação. Atualize a página e tente novamente.' : message,
);
const fallback = 'Não foi possível concluir esta ação. Tente novamente em instantes.';
// Only messages explicitly written for people may cross the service boundary.
const invitationMessages = new Set([
  'Convite inválido.', 'Este convite expirou ou não está mais disponível.',
  'Entre com o e-mail convidado.', 'Esta conta já pertence a uma escola.',
  'Seu acesso está desativado.', 'Participante inválido.', 'Convite indisponível.',
  'Informe um e-mail válido.', 'Já existe um convite pendente para este e-mail.',
]);
export function friendly(error) {
  if (error instanceof UserFacingError) return error.message;
  const code = typeof error?.code === 'string' ? error.code : '';
  const reason = code.replace(/^(auth|firestore|functions)\//, '');
  if (['invalid-credential', 'wrong-password', 'user-not-found', 'invalid-email'].includes(reason)) return 'Confira o e-mail e a senha informados.';
  if (reason === 'email-already-in-use') return 'Este e-mail já possui uma conta. Entre com sua senha ou use a recuperação de acesso.';
  if (['weak-password', 'password-does-not-meet-requirements'].includes(reason)) return passwordRequirements;
  if (['signup-disabled', 'operation-not-allowed', 'unauthorized-domain'].includes(reason)) return 'O acesso está indisponível no momento. Entre em contato com o responsável pela escola.';
  if (reason === 'account-exists-with-different-credential') return 'Não foi possível entrar com esta conta. Use a recuperação de senha para recuperar seu acesso.';
  if (['too-many-requests', 'resource-exhausted'].includes(reason)) return 'Muitas tentativas. Aguarde alguns minutos para tentar novamente.';
  if (['network-request-failed', 'unavailable', 'deadline-exceeded'].includes(reason)) return 'Não foi possível conectar. Confira sua internet e tente novamente.';
  if (reason === 'permission-denied') return 'Você não tem permissão para realizar esta ação. Se precisar de ajuda, procure o responsável pela escola.';
  if (['unauthenticated', 'user-token-expired', 'invalid-user-token', 'requires-recent-login'].includes(reason)) return 'Entre novamente na sua conta para continuar.';
  if (reason === 'user-disabled') return 'Seu acesso está desativado. Procure o responsável pela escola.';
  if (code === 'functions/failed-precondition' && invitationMessages.has(error.message)) return error.message;
  if (reason === 'aborted') return 'As informações foram atualizadas por outra pessoa. Tente novamente.';
  if (reason === 'not-found') return 'Não foi possível encontrar este item. Atualize a página e tente novamente.';
  return fallback;
}
