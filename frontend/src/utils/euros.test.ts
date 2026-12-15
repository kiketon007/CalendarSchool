import { describe, expect, it } from 'vitest';
import { editableEuros, formatEuros, parseEuros } from './euros';

describe('parseEuros', () => {
  it.each([
    ['6,5', 650],
    ['6.5', 650],
    ['6,50', 650],
    ['6.50', 650],
    ['6', 600],
    ['0', 0],
    ['0,00', 0],
    ['0,05', 5],
    ['99,99', 9999],
    ['  7,25  ', 725],
  ])('reads %s as %i cents', (text, cents) => {
    expect(parseEuros(text)).toBe(cents);
  });

  it.each([
    '',
    '  ',
    'abc',
    '-1',
    '6,555',
    '6,',
    ',5',
    '100',
    '100,00',
    '6,5,5',
    '1.000,50',
    '6 €',
  ])('rejects %j', (text) => {
    expect(parseEuros(text)).toBeNull();
  });
});

describe('formatEuros', () => {
  it('writes the amount in euros with two decimals in the language format', () => {
    expect(formatEuros(650, 'es').replace(/\s/gu, ' ')).toBe('6,50 €');
    expect(formatEuros(650, 'en')).toBe('€6.50');
    expect(formatEuros(0, 'es').replace(/\s/gu, ' ')).toBe('0,00 €');
  });
});

describe('editableEuros', () => {
  it('writes the amount for a text field with its decimal separator', () => {
    expect(editableEuros(650, 'es')).toBe('6,50');
    expect(editableEuros(650, 'en')).toBe('6.50');
  });
});
