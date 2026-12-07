import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validPassword } from '../src/password-policy.mjs';
test('senha exige comprimento, maiúscula, número e caractere especial', () => {
  for (const password of ['Abc123!x', 'ABCDEFG1!', 'Senha12_', 'Abc1234\\']) assert.equal(validPassword(password), true);
  for (const password of ['', 'Abc12!x', 'abcdef1!', 'Abcdefg!', 'Abcdef12', 'Abcdef1 ', 'Abcdef1😀']) assert.equal(validPassword(password), false);
});
