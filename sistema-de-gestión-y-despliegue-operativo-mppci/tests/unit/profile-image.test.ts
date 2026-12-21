import { test, describe } from 'node:test';
import assert from 'node:assert';
import { isValidProfileImageUrl } from '../../src/utils/profileImage';

describe('Validación de URL de fotografía de perfil', () => {
  test('Acepta data URLs base64 de imagen válidas y URLs http/https', () => {
    assert.strictEqual(isValidProfileImageUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), true);
    assert.strictEqual(isValidProfileImageUrl('data:image/png;base64,AAAA'), true);
    assert.strictEqual(isValidProfileImageUrl('https://sgdo.mippci.gob.ve/foto.png'), true);
    assert.strictEqual(isValidProfileImageUrl('http://sgdo.mippci.gob.ve/foto.jpg'), true);
  });

  test('Rechaza data URLs truncadas, esquemas inválidos y valores vacíos', () => {
    assert.strictEqual(isValidProfileImageUrl('data:image/jpeg;bas…'), false);
    assert.strictEqual(isValidProfileImageUrl('data:image/svg+xml;base64,AAAA'), false);
    assert.strictEqual(isValidProfileImageUrl('javascript:alert(1)'), false);
    assert.strictEqual(isValidProfileImageUrl(''), false);
    assert.strictEqual(isValidProfileImageUrl(undefined), false);
    assert.strictEqual(isValidProfileImageUrl(null), false);
  });
});
