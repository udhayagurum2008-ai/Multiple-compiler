import test from 'node:test';
import assert from 'node:assert/strict';
import { preprocessJavaSource } from './javaPreprocessor';

test('accepts any public class name, auto-names virtual file, and strips package line in-place', () => {
  const src = `package com.college.lab;\n\nimport java.util.Scanner;\n\npublic class MatrixLab {\n    public static void main(String[] args) {\n        System.out.println("OK");\n    }\n}`;
  const res = preprocessJavaSource(src);
  assert.equal(res.mainClass, 'MatrixLab');
  assert.equal(res.virtualFileName, 'MatrixLab.java');
  assert.equal(res.strippedPackage, 'com.college.lab');
  assert.equal(res.hasMainMethod, true);
  // Line count must stay identical so javac error line numbers map 1:1
  assert.equal(res.transformedCode.split('\n').length, src.split('\n').length);
  assert.ok(res.transformedCode.split('\n')[0].startsWith('// package com.college.lab;'));
});

test('detects missing main method in Java class', () => {
  const src = `public class Helper {\n    public int add(int a, int b) { return a + b; }\n}`;
  const res = preprocessJavaSource(src);
  assert.equal(res.mainClass, 'Helper');
  assert.equal(res.hasMainMethod, false);
});
