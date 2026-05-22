/**
 * Expression Executor: evaluates an activation's DSL Program, writes its
 * results to outputs, and consumes every token referenced by `$N[i]`.
 */

import type {
  ExpressionActivation,
  Activation,
  ExecutorFn,
  InputSnapshot,
} from '../types';
import {
  markForConsumption,
  addTokensToOutput,
} from '../types';
import { parseProgram } from '../../utils/conditionParser';
import { evaluateProgram } from '../../utils/conditionEvaluator';
import { collectTokenReferences } from '../../utils/programAnalysis';
import type { ProgramContext } from '../../models/guards';
import type { Token } from '../../types';

export const executeExpression: ExecutorFn = (
  _activation: Activation,
  snapshot: InputSnapshot,
  outputs: unknown[],
  context,
) => {
  const activation = _activation as ExpressionActivation;

  if (!activation.expression || activation.expression.trim() === '') {
    throw new Error('Expression activation has empty expression');
  }

  if (!activation.ast) {
    try {
      activation.ast = parseProgram(activation.expression);
      activation.parseError = undefined;
    } catch (err) {
      activation.parseError = (err as Error).message;
      throw new Error(`Expression parse error: ${(err as Error).message}`);
    }
  }

  const frozenInputs = snapshot.frozenInputs;

  const programContext: ProgramContext = {
    inputs: frozenInputs.map((p: { id: string; name: string; type: string; tokens: Token[]; count: number; capacity?: number }) => ({
      id: p.id,
      name: p.name,
      type: p.type,
      tokens: p.tokens,
      count: p.count,
      capacity: p.capacity,
    })),
    transition: {
      id: '',
      name: '',
      tags: context?.transitionTags ?? [],
    },
    outputCount: outputs.length,
    writeOutput: (outputNumber, value) => {
      const idx = outputNumber - 1;
      const output = outputs[idx] as { type: string } | undefined;
      if (!output) return;
      // A bare list spreads into one token per element (so split()/list()
      // emit separate tokens, and an empty list emits nothing). A scalar or
      // an object — every composite type's value is a schema object — is one
      // token.
      const tokens: Token[] = Array.isArray(value)
        ? value.map((v) => ({ type: output.type, value: v }))
        : [{ type: output.type, value }];
      addTokensToOutput(output, tokens, context?.rng);
    },
  };

  evaluateProgram(activation.ast, programContext);

  // Auto-consume every $N[i] the expression references, as long as the index
  // is actually present in the frozen input.
  for (const ref of collectTokenReferences(activation.ast)) {
    const inputIndex = ref.inputNumber - 1;
    if (inputIndex < 0 || inputIndex >= frozenInputs.length) continue;
    const place = frozenInputs[inputIndex];
    if (ref.tokenIndex < 0 || ref.tokenIndex >= place.tokens.length) continue;
    markForConsumption(snapshot, ref.inputNumber, ref.tokenIndex);
  }
};
