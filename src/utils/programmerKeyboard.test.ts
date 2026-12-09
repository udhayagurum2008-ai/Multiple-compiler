import test from 'node:test';
import assert from 'node:assert/strict';
import type { LanguageId } from '../types/ide';
import {
  getEssentialSymbolStrip,
  getLanguageKeywords,
  getQwertyRows,
  getSymbolRows,
  resolveLetterKey,
} from './programmerKeyboard';

test('resolveLetterKey handles Shift and Caps Lock combinations properly', () => {
  assert.equal(resolveLetterKey('a', false, false), 'a');
  assert.equal(resolveLetterKey('a', true, false), 'A');
  assert.equal(resolveLetterKey('a', false, true), 'A');
  assert.equal(resolveLetterKey('a', true, true), 'a');
});

test('getQwertyRows includes all 26 letters, digits 0-9, and shifts digits to symbols', () => {
  const normalRows = getQwertyRows(false, false);
  const allNormalLabels = normalRows.flat().map((k) => k.label);

  for (const ch of 'abcdefghijklmnopqrstuvwxyz') {
    assert.ok(allNormalLabels.includes(ch), `Missing lowercase letter: ${ch}`);
  }
  for (const d of '0123456789') {
    assert.ok(allNormalLabels.includes(d), `Missing digit: ${d}`);
  }

  const shiftedRows = getQwertyRows(true, false);
  const allShiftedLabels = shiftedRows.flat().map((k) => k.label);
  for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    assert.ok(allShiftedLabels.includes(ch), `Missing uppercase letter: ${ch}`);
  }
  for (const sym of ['!', '@', '#', '$', '%', '^', '&', '*', '(', ')']) {
    assert.ok(allShiftedLabels.includes(sym), `Missing shifted digit symbol: ${sym}`);
  }
});

test('essential symbol strip and full symbol rows include all core programming tokens', () => {
  const strip = getEssentialSymbolStrip().map((k) => k.insertText);
  for (const sym of ['{', '}', '(', ')', '[', ']', '<', '>', ';', ':', '"', "'", '#', '\\', '&', '|', '_']) {
    assert.ok(strip.includes(sym), `Missing essential strip symbol: ${sym}`);
  }

  const symbolKeys = getSymbolRows().flat();
  const texts = symbolKeys.map((k) => k.insertText);
  for (const op of ['==', '!=', '<=', '>=', '&&', '||', '<<', '>>', '->', '::', '=>', '\\n', '%d']) {
    assert.ok(texts.includes(op), `Missing operator/symbol: ${op}`);
  }

  for (const k of symbolKeys) {
    if (k.cursorBackOffset !== undefined && k.insertText !== undefined) {
      assert.ok(
        k.cursorBackOffset >= 0 && k.cursorBackOffset <= k.insertText.length,
        `Invalid cursorBackOffset on key ${k.id}`
      );
    }
  }
});

test('getLanguageKeywords returns valid keyword snippets for every supported language', () => {
  const langs: LanguageId[] = ['c', 'cpp', 'python', 'java', 'javascript', 'sql', 'lua'];
  for (const lang of langs) {
    const keys = getLanguageKeywords(lang);
    assert.ok(keys.length >= 20, `Expected >= 20 keywords for ${lang}, got ${keys.length}`);
    for (const k of keys) {
      assert.ok(k.insertText && k.insertText.length > 0, `Empty insertText for ${k.id}`);
      if (k.cursorBackOffset !== undefined) {
        assert.ok(
          k.cursorBackOffset >= 0 && k.cursorBackOffset <= k.insertText.length,
          `cursorBackOffset out of bounds on ${k.id}`
        );
      }
    }
  }
});
