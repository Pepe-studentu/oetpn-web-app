/**
 * Static analysis helpers for the DSL AST.
 *
 * Used by Expression activations to figure out which input tokens are read,
 * so the engine can automatically mark them for consumption. The rule is
 * dead simple: if a TokenAccess node like `$1[0]` appears anywhere in the
 * expression, the token at that index is consumed. Place-level reads like
 * `$1.count` do not consume anything.
 */

import type { Expression, Program, Statement } from '../models/guards';

export interface TokenReference {
  inputNumber: number;
  tokenIndex: number;
}

export function collectTokenReferences(node: Program | Statement | Expression): TokenReference[] {
  const refs: TokenReference[] = [];
  const seen = new Set<string>();
  visit(node, refs, seen);
  return refs;
}

function visit(node: Program | Statement | Expression | undefined | null, refs: TokenReference[], seen: Set<string>): void {
  if (!node) return;
  switch (node.type) {
    case 'TokenAccess': {
      const key = `${node.place.inputNumber}:${node.index}`;
      if (!seen.has(key)) {
        seen.add(key);
        refs.push({ inputNumber: node.place.inputNumber, tokenIndex: node.index });
      }
      return;
    }
    case 'PropertyAccess':
      visit(node.object, refs, seen);
      return;
    case 'MethodCall':
      visit(node.object, refs, seen);
      node.args.forEach((a) => visit(a, refs, seen));
      return;
    case 'FunctionCall':
      node.args.forEach((a) => visit(a, refs, seen));
      return;
    case 'BinaryOperation':
      visit(node.left, refs, seen);
      visit(node.right, refs, seen);
      return;
    case 'UnaryOperation':
      visit(node.operand, refs, seen);
      return;
    case 'OutputAssignment':
      visit(node.value, refs, seen);
      return;
    case 'Program':
      node.statements.forEach((s) => visit(s, refs, seen));
      return;
    // Literals, PlaceReference, OutputReference, TransitionTagsReference — no token consumption.
    default:
      return;
  }
}
