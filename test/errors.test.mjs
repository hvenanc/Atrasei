import { test } from 'node:test';
import assert from 'node:assert/strict';
import { friendly, userError } from '../src/errors.mjs';
import { parseStudentCsv } from '../src/student-csv.mjs';

test('erros desconhecidos nunca expõem mensagem, stack ou conteúdo do serviço', () => {
  const fallback = friendly(null);
  for (const error of [undefined, null, 'internal [0]', 5, new Error('internal [0]'), new TypeError('Cannot read properties of undefined'), { code: 'functions/internal', message: 'internal [0]', stack: '/private/server.js:50' }, { code: 'unknown', message: 'SELECT * FROM users' }, { message: 'Firebase: secret credentials' }]) assert.equal(friendly(error), fallback);
});
test('códigos de acesso e conexão têm mensagens seguras sem refletir detalhes recebidos', () => {
  for (const code of ['permission-denied', 'firestore/permission-denied', 'functions/permission-denied', 'auth/unauthorized-domain', 'auth/operation-not-allowed', 'auth/signup-disabled', 'functions/unavailable', 'firestore/unavailable', 'auth/network-request-failed', 'functions/unauthenticated', 'auth/user-disabled', 'functions/deadline-exceeded', 'functions/resource-exhausted']) {
    const message = friendly({ code, message: 'Firebase: internal /database/private/key' });
    assert.doesNotMatch(message, /Firebase|Firestore|internal|private|Authentication|key/);
    assert.notEqual(message, friendly(null));
  }
});
test('validações locais preservam orientação, erros externos não ganham confiança pelo texto', () => {
  const message = 'Selecione uma turma ativa.';
  assert.equal(friendly(userError(message)), message);
  assert.notEqual(friendly(new Error(message)), message);
  try { parseStudentCsv(''); assert.fail('esperado erro'); } catch (error) { assert.equal(friendly(error), 'O arquivo está vazio.'); }
});
test('mensagens de convites aceitam apenas textos conhecidos e códigos esperados', () => {
  const message = 'Já existe um convite pendente para este e-mail.';
  assert.equal(friendly({ code: 'functions/failed-precondition', message }), message);
  assert.equal(friendly({ code: 'functions/failed-precondition', message: 'internal [0]' }), friendly(null));
  assert.equal(friendly({ code: 'functions/internal', message }), friendly(null));
});
