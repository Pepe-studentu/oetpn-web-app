import { describe, it, expect } from 'vitest';
import { parseCondition, parseProgram } from './conditionParser';
import { analyzeDsl } from './dslSemantics';

describe('analyzeDsl — registry-driven semantic checks', () => {
  it('flags an unknown free function as an error', () => {
    const ast = parseProgram('$out1 := gcd2($1[0])');
    const diags = analyzeDsl(ast, { mode: 'activation', inputTypes: ['integer'], outputCount: 1 });
    expect(diags).toHaveLength(1);
    expect(diags[0].severity).toBe('error');
    expect(diags[0].message).toContain('gcd2');
  });

  it('accepts a known free function', () => {
    const ast = parseProgram('$out1 := gcd($1[0], $2[0])');
    const diags = analyzeDsl(ast, { mode: 'activation', inputTypes: ['integer', 'integer'], outputCount: 1 });
    expect(diags).toHaveLength(0);
  });

  it('flags an unknown place property as an error', () => {
    const ast = parseCondition('$1.non_existent');
    const diags = analyzeDsl(ast, { mode: 'condition', inputTypes: ['integer'], outputCount: 0 });
    expect(diags).toHaveLength(1);
    expect(diags[0].severity).toBe('error');
    expect(diags[0].message).toContain('non_existent');
  });

  it('accepts valid place properties', () => {
    const ast = parseCondition('$1.count > 0 && $1.full');
    const diags = analyzeDsl(ast, { mode: 'condition', inputTypes: ['integer'], outputCount: 0 });
    expect(diags).toHaveLength(0);
  });

  it('flags an out-of-range input reference', () => {
    const ast = parseCondition('$2[0] > 0');
    const diags = analyzeDsl(ast, { mode: 'condition', inputTypes: ['integer'], outputCount: 0 });
    expect(diags.some((d) => d.severity === 'error' && d.message.includes('$2'))).toBe(true);
  });

  it('flags an out-of-range output reference', () => {
    const ast = parseProgram('$out2 := $1[0]');
    const diags = analyzeDsl(ast, { mode: 'activation', inputTypes: ['integer'], outputCount: 1 });
    expect(diags.some((d) => d.severity === 'error' && d.message.includes('$out2'))).toBe(true);
  });

  it('warns on an unknown field of a composite type', () => {
    const ast = parseCondition('$1[0].nonexistent');
    const diags = analyzeDsl(ast, { mode: 'condition', inputTypes: ['car'], outputCount: 0 });
    expect(diags).toHaveLength(1);
    expect(diags[0].severity).toBe('warning');
  });

  it('accepts a known field of a composite type', () => {
    const ast = parseCondition('$1[0].model == "x"');
    const diags = analyzeDsl(ast, { mode: 'condition', inputTypes: ['car'], outputCount: 0 });
    expect(diags).toHaveLength(0);
  });

  it('does not flag a native JS method on a primitive type', () => {
    // `split` is not a registered string method; the evaluator falls back to
    // the native String.prototype.split — the checker must stay quiet.
    const ast = parseProgram('$out1 := $1[0].split(",")');
    const diags = analyzeDsl(ast, { mode: 'activation', inputTypes: ['string'], outputCount: 1 });
    expect(diags).toHaveLength(0);
  });
});
