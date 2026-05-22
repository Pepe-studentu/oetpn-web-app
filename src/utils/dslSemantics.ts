/**
 * Registry-driven semantic analysis for the OETPN expression DSL.
 *
 * Runs after a successful parse and reports name-resolution problems —
 * unknown functions, bad place properties, unknown token fields/methods,
 * out-of-range references. It reads the type registry and the stdlib, so it
 * needs no hardcoded per-type knowledge (a new mod type just works).
 *
 * Pure TypeScript, no JSX — safe to import anywhere.
 */

import type { Program, Expression } from '../models/guards';
import { getType } from '../mods/types/data';
import { getAllFunctionNames } from '../mods/stdlib';

/** Fixed place-level properties understood by the evaluator. */
export const PLACE_PROPERTIES = ['count', 'full', 'empty', 'capacity', 'name', 'type'];

export interface DslAnalysisContext {
  mode: 'condition' | 'activation';
  /** Registered type id of each input place; index 0 is `$1`. */
  inputTypes: string[];
  /** Number of output places (for `$outN` range checks). */
  outputCount: number;
}

export interface DslDiagnostic {
  from?: number;
  to?: number;
  severity: 'error' | 'warning';
  message: string;
}

/** True for types that bundle named fields and/or methods (car, result, …). */
function isComposite(typeId: string | undefined): boolean {
  if (!typeId) return false;
  const def = getType(typeId);
  if (!def) return false;
  return def.schema.length > 0 || Object.keys(def.methods ?? {}).length > 0;
}

export function analyzeDsl(node: Program | Expression, ctx: DslAnalysisContext): DslDiagnostic[] {
  const diags: DslDiagnostic[] = [];
  const fnNames = new Set(getAllFunctionNames());

  /** Best-effort registered type id of an expression, for chained access. */
  function resolveType(e: Expression): string | undefined {
    if (e.type === 'TokenAccess') return ctx.inputTypes[e.place.inputNumber - 1];
    if (e.type === 'PropertyAccess') {
      const objType = resolveType(e.object);
      if (!objType) return undefined;
      const field = getType(objType)?.schema.find((f) => f.name === e.property);
      return field?.type;
    }
    return undefined;
  }

  /** Check a `.name` / `.name(...)` access against the object it sits on. */
  function checkMember(
    object: Expression,
    name: string,
    site: Expression,
    isMethod: boolean,
  ): void {
    // $N.foo — place-level access.
    if (object.type === 'PlaceReference') {
      if (isMethod) {
        diags.push({
          from: site.from, to: site.to, severity: 'error',
          message: `A place has no methods. Did you mean a token, e.g. $${object.inputNumber}[0].${name}(...)?`,
        });
      } else if (!PLACE_PROPERTIES.includes(name)) {
        diags.push({
          from: site.from, to: site.to, severity: 'error',
          message: `Unknown place property '${name}'. Valid: ${PLACE_PROPERTIES.join(', ')}.`,
        });
      }
      return;
    }

    // $N[i].foo / chained .foo — token-level access.
    const typeId = resolveType(object);
    if (!isComposite(typeId)) return; // primitive or unresolved — stay lenient
    const def = getType(typeId!)!;
    const fields = def.schema.map((f) => f.name);
    const methods = Object.keys(def.methods ?? {});
    const label = def.label || typeId;

    if (isMethod) {
      if (methods.includes(name)) return;
      const hint = fields.includes(name)
        ? ` '${name}' is a field — drop the ()?`
        : methods.length > 0 ? ` Methods: ${methods.join(', ')}.` : '';
      diags.push({
        from: site.from, to: site.to, severity: 'warning',
        message: `'${label}' has no method '${name}'.${hint}`,
      });
    } else {
      if (fields.includes(name)) return;
      const hint = methods.includes(name)
        ? ` '${name}' is a method — call it with ()?`
        : fields.length > 0 ? ` Fields: ${fields.join(', ')}.` : '';
      diags.push({
        from: site.from, to: site.to, severity: 'warning',
        message: `'${label}' has no field '${name}'.${hint}`,
      });
    }
  }

  function visit(n: Expression): void {
    switch (n.type) {
      case 'PlaceReference':
        if (n.inputNumber < 1 || n.inputNumber > ctx.inputTypes.length) {
          diags.push({
            from: n.from, to: n.to, severity: 'error',
            message: `$${n.inputNumber} — no such input. This transition has ${ctx.inputTypes.length} input(s).`,
          });
        }
        break;
      case 'TokenAccess':
        visit(n.place);
        break;
      case 'FunctionCall':
        if (!fnNames.has(n.name)) {
          diags.push({
            from: n.from, to: n.to, severity: 'error',
            message: `Unknown function '${n.name}'.`,
          });
        }
        n.args.forEach(visit);
        break;
      case 'PropertyAccess':
        checkMember(n.object, n.property, n, false);
        visit(n.object);
        break;
      case 'MethodCall':
        checkMember(n.object, n.method, n, true);
        visit(n.object);
        n.args.forEach(visit);
        break;
      case 'BinaryOperation':
        visit(n.left);
        visit(n.right);
        break;
      case 'UnaryOperation':
        visit(n.operand);
        break;
      // NumberLiteral / StringLiteral / BooleanLiteral / TransitionTagsReference
      // carry nothing to resolve.
    }
  }

  if (node.type === 'Program') {
    for (const stmt of node.statements) {
      const out = stmt.target.outputNumber;
      if (out < 1 || out > ctx.outputCount) {
        diags.push({
          from: stmt.target.from, to: stmt.target.to, severity: 'error',
          message: `$out${out} — no such output. This transition has ${ctx.outputCount} output(s).`,
        });
      }
      visit(stmt.value);
    }
  } else {
    visit(node);
  }

  return diags;
}
