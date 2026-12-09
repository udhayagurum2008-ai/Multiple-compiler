import type { LanguageId } from '../types/ide';

export type KeyboardAction =
  | 'backspace'
  | 'enter'
  | 'tab'
  | 'space'
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'home'
  | 'end'
  | 'undo'
  | 'redo'
  | 'shift'
  | 'caps';

export type KeyboardTabId = 'full' | 'symbols' | 'keywords';

export interface KeyboardKey {
  id: string;
  label: string;
  ariaLabel: string;
  insertText?: string;
  /** Number of characters to move the cursor backward after inserting (e.g. 1 for "()" places cursor inside). */
  cursorBackOffset?: number;
  action?: KeyboardAction;
  /** Visual emphasis for modifier / action / symbol keys */
  variant?: 'default' | 'symbol' | 'action' | 'primary' | 'keyword';
  /** Relative flex weight (default 1) */
  flex?: number;
}

export function resolveLetterKey(
  lowerChar: string,
  shift: boolean,
  capsLock: boolean
): string {
  const shouldUppercase = shift !== capsLock;
  return shouldUppercase ? lowerChar.toUpperCase() : lowerChar.toLowerCase();
}

const NUMBER_SHIFT_MAP: Record<string, string> = {
  '1': '!',
  '2': '@',
  '3': '#',
  '4': '$',
  '5': '%',
  '6': '^',
  '7': '&',
  '8': '*',
  '9': '(',
  '0': ')',
};

const QUICK_PROGRAMMING_BAR: Array<{ label: string; insert: string; back?: number; name: string }> = [
  { label: '{', insert: '{', name: 'Left curly brace' },
  { label: '}', insert: '}', name: 'Right curly brace' },
  { label: '(', insert: '(', name: 'Left parenthesis' },
  { label: ')', insert: ')', name: 'Right parenthesis' },
  { label: '[', insert: '[', name: 'Left square bracket' },
  { label: ']', insert: ']', name: 'Right square bracket' },
  { label: '<', insert: '<', name: 'Less than' },
  { label: '>', insert: '>', name: 'Greater than' },
  { label: ';', insert: ';', name: 'Semicolon' },
  { label: ':', insert: ':', name: 'Colon' },
  { label: '"', insert: '"', name: 'Double quote' },
  { label: "'", insert: "'", name: 'Single quote' },
  { label: '=', insert: '=', name: 'Equals sign' },
  { label: '+', insert: '+', name: 'Plus' },
  { label: '-', insert: '-', name: 'Minus' },
  { label: '*', insert: '*', name: 'Asterisk' },
  { label: '/', insert: '/', name: 'Forward slash' },
  { label: '\\', insert: '\\', name: 'Backslash' },
  { label: '#', insert: '#', name: 'Hash' },
  { label: '&', insert: '&', name: 'Ampersand' },
  { label: '|', insert: '|', name: 'Pipe' },
  { label: '%', insert: '%', name: 'Percent' },
  { label: '_', insert: '_', name: 'Underscore' },
  { label: '!', insert: '!', name: 'Exclamation mark' },
];

export function getEssentialSymbolStrip(): KeyboardKey[] {
  return QUICK_PROGRAMMING_BAR.map((item, idx) => ({
    id: `strip-${idx}`,
    label: item.label,
    ariaLabel: `Insert ${item.name}`,
    insertText: item.insert,
    cursorBackOffset: item.back,
    variant: 'symbol',
  }));
}

export function getQwertyRows(shift: boolean, capsLock: boolean): KeyboardKey[][] {
  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
  const row1: KeyboardKey[] = [
    ...digits.map((d) => {
      const ch = shift ? NUMBER_SHIFT_MAP[d] : d;
      return {
        id: `num-${d}`,
        label: ch,
        ariaLabel: `Type ${ch}`,
        insertText: ch,
        variant: shift ? ('symbol' as const) : ('default' as const),
      };
    }),
    {
      id: 'num-minus',
      label: shift ? '_' : '-',
      ariaLabel: shift ? 'Type underscore' : 'Type minus',
      insertText: shift ? '_' : '-',
      variant: 'symbol',
    },
    {
      id: 'num-eq',
      label: shift ? '+' : '=',
      ariaLabel: shift ? 'Type plus' : 'Type equals',
      insertText: shift ? '+' : '=',
      variant: 'symbol',
    },
  ];

  const topLetters = ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'];
  const row2: KeyboardKey[] = [
    ...topLetters.map((c) => {
      const out = resolveLetterKey(c, shift, capsLock);
      return {
        id: `key-${c}`,
        label: out,
        ariaLabel: `Type ${out}`,
        insertText: out,
        variant: 'default' as const,
      };
    }),
    {
      id: 'key-lbrack',
      label: shift ? '{' : '[',
      ariaLabel: shift ? 'Type left curly brace' : 'Type left square bracket',
      insertText: shift ? '{' : '[',
      variant: 'symbol',
    },
    {
      id: 'key-rbrack',
      label: shift ? '}' : ']',
      ariaLabel: shift ? 'Type right curly brace' : 'Type right square bracket',
      insertText: shift ? '}' : ']',
      variant: 'symbol',
    },
  ];

  const homeLetters = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'];
  const row3: KeyboardKey[] = [
    {
      id: 'key-caps',
      label: 'Caps',
      ariaLabel: 'Toggle Caps Lock',
      action: 'caps',
      variant: capsLock ? 'primary' : 'action',
      flex: 1.3,
    },
    ...homeLetters.map((c) => {
      const out = resolveLetterKey(c, shift, capsLock);
      return {
        id: `key-${c}`,
        label: out,
        ariaLabel: `Type ${out}`,
        insertText: out,
        variant: 'default' as const,
      };
    }),
    {
      id: 'key-semi',
      label: shift ? ':' : ';',
      ariaLabel: shift ? 'Type colon' : 'Type semicolon',
      insertText: shift ? ':' : ';',
      variant: 'symbol',
    },
    {
      id: 'key-quote',
      label: shift ? '"' : "'",
      ariaLabel: shift ? 'Type double quote' : 'Type single quote',
      insertText: shift ? '"' : "'",
      variant: 'symbol',
    },
  ];

  const bottomLetters = ['z', 'x', 'c', 'v', 'b', 'n', 'm'];
  const row4: KeyboardKey[] = [
    {
      id: 'key-shift',
      label: 'Shift',
      ariaLabel: 'Toggle Shift',
      action: 'shift',
      variant: shift ? 'primary' : 'action',
      flex: 1.5,
    },
    ...bottomLetters.map((c) => {
      const out = resolveLetterKey(c, shift, capsLock);
      return {
        id: `key-${c}`,
        label: out,
        ariaLabel: `Type ${out}`,
        insertText: out,
        variant: 'default' as const,
      };
    }),
    {
      id: 'key-comma',
      label: shift ? '<' : ',',
      ariaLabel: shift ? 'Type less than' : 'Type comma',
      insertText: shift ? '<' : ',',
      variant: 'symbol',
    },
    {
      id: 'key-dot',
      label: shift ? '>' : '.',
      ariaLabel: shift ? 'Type greater than' : 'Type period',
      insertText: shift ? '>' : '.',
      variant: 'symbol',
    },
    {
      id: 'key-slash',
      label: shift ? '?' : '/',
      ariaLabel: shift ? 'Type question mark' : 'Type slash',
      insertText: shift ? '?' : '/',
      variant: 'symbol',
    },
    {
      id: 'key-bksp',
      label: '⌫',
      ariaLabel: 'Backspace',
      action: 'backspace',
      variant: 'action',
      flex: 1.4,
    },
  ];

  const row5: KeyboardKey[] = [
    { id: 'key-tab', label: 'Tab', ariaLabel: 'Insert tab indent', action: 'tab', variant: 'action', flex: 1.3 },
    { id: 'pair-paren', label: '()', ariaLabel: 'Insert parentheses pair', insertText: '()', cursorBackOffset: 1, variant: 'symbol', flex: 1 },
    { id: 'pair-brace', label: '{}', ariaLabel: 'Insert curly braces pair', insertText: '{}', cursorBackOffset: 1, variant: 'symbol', flex: 1 },
    { id: 'pair-quote', label: '""', ariaLabel: 'Insert double quotes pair', insertText: '""', cursorBackOffset: 1, variant: 'symbol', flex: 1 },
    { id: 'key-space', label: 'Space', ariaLabel: 'Insert space', action: 'space', variant: 'default', flex: 4 },
    { id: 'key-bslash', label: '\\', ariaLabel: 'Type backslash', insertText: '\\', variant: 'symbol', flex: 1 },
    { id: 'key-enter', label: 'Enter ↵', ariaLabel: 'Insert new line', action: 'enter', variant: 'primary', flex: 2 },
  ];

  return [row1, row2, row3, row4, row5];
}

export function getSymbolRows(): KeyboardKey[][] {
  const make = (
    items: Array<{ label: string; insert?: string; back?: number; name: string }>
  ): KeyboardKey[] =>
    items.map((item, idx) => ({
      id: `sym-${item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${idx}`,
      label: item.label,
      ariaLabel: `Insert ${item.name}`,
      insertText: item.insert ?? item.label,
      cursorBackOffset: item.back,
      variant: 'symbol',
    }));

  return [
    make([
      { label: '(', name: 'left parenthesis' },
      { label: ')', name: 'right parenthesis' },
      { label: '{', name: 'left curly brace' },
      { label: '}', name: 'right curly brace' },
      { label: '[', name: 'left square bracket' },
      { label: ']', name: 'right square bracket' },
      { label: '<', name: 'less than' },
      { label: '>', name: 'greater than' },
      { label: '()', back: 1, name: 'parentheses pair' },
      { label: '{}', back: 1, name: 'curly braces pair' },
      { label: '[]', back: 1, name: 'square brackets pair' },
      { label: '<>', back: 1, name: 'angle brackets pair' },
    ]),
    make([
      { label: ';', name: 'semicolon' },
      { label: ':', name: 'colon' },
      { label: ',', name: 'comma' },
      { label: '.', name: 'dot' },
      { label: '_', name: 'underscore' },
      { label: '"', name: 'double quote' },
      { label: "'", name: 'single quote' },
      { label: '`', name: 'backtick' },
      { label: '#', name: 'hash' },
      { label: '$', name: 'dollar sign' },
      { label: '@', name: 'at sign' },
      { label: '~', name: 'tilde' },
    ]),
    make([
      { label: '+', name: 'plus' },
      { label: '-', name: 'minus' },
      { label: '*', name: 'multiply' },
      { label: '/', name: 'divide' },
      { label: '%', name: 'modulo' },
      { label: '=', name: 'assign' },
      { label: '+=', name: 'add assign' },
      { label: '-=', name: 'subtract assign' },
      { label: '++', name: 'increment' },
      { label: '--', name: 'decrement' },
      { label: '\\', name: 'backslash' },
      { label: '\\n', insert: '\\n', name: 'newline escape' },
    ]),
    make([
      { label: '==', name: 'equal to' },
      { label: '!=', name: 'not equal' },
      { label: '<=', name: 'less or equal' },
      { label: '>=', name: 'greater or equal' },
      { label: '&&', name: 'logical AND' },
      { label: '||', name: 'logical OR' },
      { label: '!', name: 'logical NOT' },
      { label: '&', name: 'ampersand address-of' },
      { label: '|', name: 'bitwise OR' },
      { label: '^', name: 'bitwise XOR' },
      { label: '<<', name: 'stream output or left shift' },
      { label: '>>', name: 'stream input or right shift' },
    ]),
    make([
      { label: '->', name: 'pointer arrow' },
      { label: '::', name: 'scope resolution' },
      { label: '=>', name: 'fat arrow' },
      { label: '?', name: 'ternary question mark' },
      { label: '// ', name: 'line comment' },
      { label: '/* */', back: 3, name: 'block comment' },
      { label: '""', back: 1, name: 'double quotes pair' },
      { label: "''", back: 1, name: 'single quotes pair' },
      { label: '\\t', insert: '\\t', name: 'tab escape' },
      { label: '%d', name: 'integer format specifier' },
      { label: '%f', name: 'float format specifier' },
      { label: '%s', name: 'string format specifier' },
    ]),
  ];
}

const LANGUAGE_KEYWORDS: Record<
  LanguageId,
  Array<{ label: string; insert: string; back?: number }>
> = {
  c: [
    { label: '#include <stdio.h>', insert: '#include <stdio.h>\n' },
    { label: 'int main()', insert: 'int main() {\n    \n    return 0;\n}', back: 16 },
    { label: 'printf("");', insert: 'printf("");', back: 3 },
    { label: 'scanf("%d", &);', insert: 'scanf("%d", &);', back: 2 },
    { label: 'return 0;', insert: 'return 0;' },
    { label: 'int ', insert: 'int ' },
    { label: 'float ', insert: 'float ' },
    { label: 'double ', insert: 'double ' },
    { label: 'char ', insert: 'char ' },
    { label: 'void ', insert: 'void ' },
    { label: 'if ()', insert: 'if ()', back: 1 },
    { label: 'else ', insert: 'else ' },
    { label: 'for ()', insert: 'for (int i = 0; i < n; i++)', back: 0 },
    { label: 'while ()', insert: 'while ()', back: 1 },
    { label: 'switch ()', insert: 'switch ()', back: 1 },
    { label: 'break;', insert: 'break;' },
    { label: 'struct ', insert: 'struct ' },
    { label: 'sizeof()', insert: 'sizeof()', back: 1 },
    { label: '%d', insert: '%d' },
    { label: '%f', insert: '%f' },
    { label: '%s', insert: '%s' },
    { label: '\\n', insert: '\\n' },
    { label: 'NULL', insert: 'NULL' },
    { label: 'const ', insert: 'const ' },
  ],
  cpp: [
    { label: '#include <bits/stdc++.h>', insert: '#include <bits/stdc++.h>\n' },
    { label: 'using namespace std;', insert: 'using namespace std;\n' },
    { label: 'int main()', insert: 'int main() {\n    \n    return 0;\n}', back: 16 },
    { label: 'cout << ', insert: 'cout << ' },
    { label: 'cin >> ', insert: 'cin >> ' },
    { label: '<< endl;', insert: ' << endl;' },
    { label: 'return 0;', insert: 'return 0;' },
    { label: 'vector<>', insert: 'vector<>', back: 1 },
    { label: 'string ', insert: 'string ' },
    { label: 'int ', insert: 'int ' },
    { label: 'double ', insert: 'double ' },
    { label: 'bool ', insert: 'bool ' },
    { label: 'auto ', insert: 'auto ' },
    { label: 'const ', insert: 'const ' },
    { label: 'if ()', insert: 'if ()', back: 1 },
    { label: 'else ', insert: 'else ' },
    { label: 'for ()', insert: 'for (int i = 0; i < n; i++)' },
    { label: 'while ()', insert: 'while ()', back: 1 },
    { label: 'class ', insert: 'class ' },
    { label: 'public:', insert: 'public:\n    ' },
    { label: 'private:', insert: 'private:\n    ' },
    { label: 'push_back()', insert: 'push_back()', back: 1 },
    { label: 'nullptr', insert: 'nullptr' },
    { label: 'std::', insert: 'std::' },
  ],
  python: [
    { label: 'print()', insert: 'print()', back: 1 },
    { label: 'input()', insert: 'input()', back: 1 },
    { label: 'def ():', insert: 'def ():', back: 3 },
    { label: 'return ', insert: 'return ' },
    { label: 'if :', insert: 'if :', back: 1 },
    { label: 'elif :', insert: 'elif :', back: 1 },
    { label: 'else:', insert: 'else:\n    ' },
    { label: 'for i in range():', insert: 'for i in range():', back: 2 },
    { label: 'while :', insert: 'while :', back: 1 },
    { label: 'import ', insert: 'import ' },
    { label: 'from ', insert: 'from ' },
    { label: 'class :', insert: 'class :', back: 1 },
    { label: 'int()', insert: 'int()', back: 1 },
    { label: 'float()', insert: 'float()', back: 1 },
    { label: 'str()', insert: 'str()', back: 1 },
    { label: 'len()', insert: 'len()', back: 1 },
    { label: 'True', insert: 'True' },
    { label: 'False', insert: 'False' },
    { label: 'None', insert: 'None' },
    { label: 'and ', insert: 'and ' },
    { label: 'or ', insert: 'or ' },
    { label: 'not ', insert: 'not ' },
    { label: 'in ', insert: 'in ' },
    { label: 'lambda ', insert: 'lambda ' },
  ],
  java: [
    { label: 'public class Main', insert: 'public class Main {\n    \n}', back: 2 },
    { label: 'main(String[] args)', insert: 'public static void main(String[] args) {\n    \n}', back: 2 },
    { label: 'System.out.println();', insert: 'System.out.println();', back: 2 },
    { label: 'Scanner sc', insert: 'Scanner sc = new Scanner(System.in);' },
    { label: 'import java.util.*;', insert: 'import java.util.*;\n' },
    { label: 'int ', insert: 'int ' },
    { label: 'double ', insert: 'double ' },
    { label: 'String ', insert: 'String ' },
    { label: 'boolean ', insert: 'boolean ' },
    { label: 'void ', insert: 'void ' },
    { label: 'return ', insert: 'return ' },
    { label: 'if ()', insert: 'if ()', back: 1 },
    { label: 'else ', insert: 'else ' },
    { label: 'for ()', insert: 'for (int i = 0; i < n; i++)' },
    { label: 'while ()', insert: 'while ()', back: 1 },
    { label: 'new ', insert: 'new ' },
    { label: 'public ', insert: 'public ' },
    { label: 'private ', insert: 'private ' },
    { label: 'static ', insert: 'static ' },
    { label: 'final ', insert: 'final ' },
    { label: 'sc.nextInt()', insert: 'sc.nextInt()' },
    { label: 'sc.nextLine()', insert: 'sc.nextLine()' },
    { label: 'true', insert: 'true' },
    { label: 'false', insert: 'false' },
  ],
  javascript: [
    { label: 'console.log();', insert: 'console.log();', back: 2 },
    { label: 'const ', insert: 'const ' },
    { label: 'let ', insert: 'let ' },
    { label: 'function ()', insert: 'function () {\n    \n}', back: 10 },
    { label: '() => {}', insert: '() => {}', back: 1 },
    { label: 'return ', insert: 'return ' },
    { label: 'if ()', insert: 'if ()', back: 1 },
    { label: 'else ', insert: 'else ' },
    { label: 'for ()', insert: 'for (let i = 0; i < n; i++)' },
    { label: 'while ()', insert: 'while ()', back: 1 },
    { label: '=== ', insert: '=== ' },
    { label: '!== ', insert: '!== ' },
    { label: 'async ', insert: 'async ' },
    { label: 'await ', insert: 'await ' },
    { label: 'true', insert: 'true' },
    { label: 'false', insert: 'false' },
    { label: 'null', insert: 'null' },
    { label: 'undefined', insert: 'undefined' },
    { label: '.map()', insert: '.map()', back: 1 },
    { label: '.filter()', insert: '.filter()', back: 1 },
    { label: '.reduce()', insert: '.reduce()', back: 1 },
    { label: '.length', insert: '.length' },
    { label: 'Math.', insert: 'Math.' },
    { label: 'JSON.stringify()', insert: 'JSON.stringify()', back: 1 },
  ],
  sql: [
    { label: 'SELECT ', insert: 'SELECT ' },
    { label: 'FROM ', insert: 'FROM ' },
    { label: 'WHERE ', insert: 'WHERE ' },
    { label: 'CREATE TABLE ', insert: 'CREATE TABLE ' },
    { label: 'INSERT INTO ', insert: 'INSERT INTO ' },
    { label: 'VALUES ()', insert: 'VALUES ()', back: 1 },
    { label: 'UPDATE ', insert: 'UPDATE ' },
    { label: 'SET ', insert: 'SET ' },
    { label: 'DELETE FROM ', insert: 'DELETE FROM ' },
    { label: 'ORDER BY ', insert: 'ORDER BY ' },
    { label: 'GROUP BY ', insert: 'GROUP BY ' },
    { label: 'HAVING ', insert: 'HAVING ' },
    { label: 'JOIN ', insert: 'JOIN ' },
    { label: 'LEFT JOIN ', insert: 'LEFT JOIN ' },
    { label: 'ON ', insert: 'ON ' },
    { label: 'AND ', insert: 'AND ' },
    { label: 'OR ', insert: 'OR ' },
    { label: 'DESC', insert: 'DESC' },
    { label: 'ASC', insert: 'ASC' },
    { label: 'COUNT(*)', insert: 'COUNT(*)' },
    { label: 'PRIMARY KEY', insert: 'PRIMARY KEY' },
    { label: 'INTEGER', insert: 'INTEGER' },
    { label: 'TEXT', insert: 'TEXT' },
    { label: 'LIMIT ', insert: 'LIMIT ' },
  ],
  lua: [
    { label: 'print()', insert: 'print()', back: 1 },
    { label: 'local ', insert: 'local ' },
    { label: 'function ()', insert: 'function ()\n    \nend', back: 10 },
    { label: 'end', insert: 'end' },
    { label: 'if  then', insert: 'if  then', back: 5 },
    { label: 'elseif  then', insert: 'elseif  then', back: 5 },
    { label: 'else', insert: 'else\n    ' },
    { label: 'for i = 1, 10 do', insert: 'for i = 1, 10 do\n    \nend', back: 4 },
    { label: 'while  do', insert: 'while  do', back: 3 },
    { label: 'return ', insert: 'return ' },
    { label: 'io.read()', insert: 'io.read()' },
    { label: 'io.write()', insert: 'io.write()', back: 1 },
    { label: 'tonumber()', insert: 'tonumber()', back: 1 },
    { label: 'tostring()', insert: 'tostring()', back: 1 },
    { label: 'table.insert()', insert: 'table.insert()', back: 1 },
    { label: 'pairs()', insert: 'pairs()', back: 1 },
    { label: 'ipairs()', insert: 'ipairs()', back: 1 },
    { label: 'nil', insert: 'nil' },
    { label: 'true', insert: 'true' },
    { label: 'false', insert: 'false' },
    { label: 'and ', insert: 'and ' },
    { label: 'or ', insert: 'or ' },
    { label: 'not ', insert: 'not ' },
    { label: '~=', insert: '~=' },
  ],
};

export function getLanguageKeywords(language: LanguageId): KeyboardKey[] {
  return LANGUAGE_KEYWORDS[language].map((item, idx) => ({
    id: `kw-${language}-${idx}`,
    label: item.label,
    ariaLabel: `Insert ${item.label.trim()}`,
    insertText: item.insert,
    cursorBackOffset: item.back,
    variant: 'keyword',
  }));
}
