/**
 * Expression Parser for OETPN Guards and Activations
 *
 * Lexer + recursive-descent parser for the single expression language used
 * by BOTH guard conditions and Expression activations.
 *
 * Supports:
 * - Literals: numbers, strings, booleans
 * - References: $1, $2, ... (input places), $t (transition tags),
 *               $out1, $out2, ... (output places, LHS of := only)
 * - Token access: $1[0], $2[5]
 * - Chained property access: $1[0].pos.x
 * - Method calls: $1[0].distance($2[0]), $1[0].isForMe($t)
 * - Free functions: gcd($1[0], $2[0]), len("hello")
 * - Operators: +, -, *, /, %, >, <, >=, <=, ==, !=, &&, ||, !, unary -
 * - Grouping: ( )
 * - Activation programs: $out1 := <expr>; $out2 := <expr>;
 */

import type {
  Expression,
  NumberLiteral,
  StringLiteral,
  BooleanLiteral,
  PlaceReference,
  TransitionTagsReference,
  TokenAccess,
  PropertyAccess,
  MethodCall,
  FunctionCall,
  BinaryOperation,
  UnaryOperation,
  Program,
  OutputAssignment,
  OutputReference,
} from '../models/guards';

// ============================================================================
// Token Types
// ============================================================================

const TokenType = {
  NUMBER: 'NUMBER',
  STRING: 'STRING',
  TRUE: 'TRUE',
  FALSE: 'FALSE',

  PLACE_REF: 'PLACE_REF',       // $1, $2 ...
  OUTPUT_REF: 'OUTPUT_REF',     // $out1, $out2 ...
  TRANSITION_TAGS: 'TRANSITION_TAGS', // $t
  IDENTIFIER: 'IDENTIFIER',     // count, model, gcd, ...

  PLUS: 'PLUS',
  MINUS: 'MINUS',
  MULTIPLY: 'MULTIPLY',
  DIVIDE: 'DIVIDE',
  MODULO: 'MODULO',

  GT: 'GT',
  LT: 'LT',
  GTE: 'GTE',
  LTE: 'LTE',
  EQ: 'EQ',
  NEQ: 'NEQ',

  AND: 'AND',
  OR: 'OR',
  NOT: 'NOT',

  LPAREN: 'LPAREN',
  RPAREN: 'RPAREN',
  LBRACKET: 'LBRACKET',
  RBRACKET: 'RBRACKET',
  DOT: 'DOT',
  COMMA: 'COMMA',
  SEMICOLON: 'SEMICOLON',
  COLON_EQUALS: 'COLON_EQUALS', // :=

  EOF: 'EOF',
} as const;

type TokenType = (typeof TokenType)[keyof typeof TokenType];

interface Token {
  type: TokenType;
  value: any;
  position: number;
}

// ============================================================================
// Lexer
// ============================================================================

class Lexer {
  private text: string;
  private pos: number = 0;
  private current: string | null = null;

  constructor(text: string) {
    this.text = text;
    this.current = this.text.length > 0 ? this.text[0] : null;
  }

  private advance(): void {
    this.pos++;
    this.current = this.pos < this.text.length ? this.text[this.pos] : null;
  }

  private peek(offset: number = 1): string | null {
    const peekPos = this.pos + offset;
    return peekPos < this.text.length ? this.text[peekPos] : null;
  }

  private skipWhitespace(): void {
    while (this.current !== null && /\s/.test(this.current)) {
      this.advance();
    }
  }

  private readNumber(): Token {
    const start = this.pos;
    let numStr = '';
    while (this.current !== null && /[0-9.]/.test(this.current)) {
      numStr += this.current;
      this.advance();
    }
    const value = parseFloat(numStr);
    if (isNaN(value)) {
      throw new Error(`Invalid number at position ${start}: ${numStr}`);
    }
    return { type: TokenType.NUMBER, value, position: start };
  }

  private readString(quote: string): Token {
    const start = this.pos;
    let str = '';
    this.advance();
    while (this.current !== null && this.current !== quote) {
      if (this.current === '\\') {
        this.advance();
        if (this.current === null) break;
        const char: string | null = this.current;
        if (char === 'n') str += '\n';
        else if (char === 't') str += '\t';
        else if (char === 'r') str += '\r';
        else if (char === '\\') str += '\\';
        else if (char === '"') str += '"';
        else if (char === "'") str += "'";
        else if (char) str += char;
      } else {
        str += this.current;
      }
      this.advance();
    }
    if (this.current !== quote) {
      throw new Error(`Unterminated string at position ${start}`);
    }
    this.advance();
    return { type: TokenType.STRING, value: str, position: start };
  }

  private readIdentifier(): Token {
    const start = this.pos;
    let id = '';
    while (this.current !== null && /[a-zA-Z_0-9]/.test(this.current)) {
      id += this.current;
      this.advance();
    }
    if (id === 'true') return { type: TokenType.TRUE, value: true, position: start };
    if (id === 'false') return { type: TokenType.FALSE, value: false, position: start };
    return { type: TokenType.IDENTIFIER, value: id, position: start };
  }

  /**
   * Reads a $-prefixed reference:
   *   $1, $42        → PLACE_REF (numeric value)
   *   $out1, $out12  → OUTPUT_REF (numeric value)
   *   $t             → TRANSITION_TAGS
   */
  private readDollarReference(): Token {
    const start = this.pos;
    this.advance(); // skip $

    // $out<number>
    if (this.current === 'o' && this.peek(1) === 'u' && this.peek(2) === 't' && /[0-9]/.test(this.peek(3) ?? '')) {
      this.advance(); // o
      this.advance(); // u
      this.advance(); // t
      let numStr = '';
      while (this.current !== null && /[0-9]/.test(this.current)) {
        numStr += this.current;
        this.advance();
      }
      const outputNumber = parseInt(numStr, 10);
      return { type: TokenType.OUTPUT_REF, value: outputNumber, position: start };
    }

    // $t (transition tags) — must NOT be followed by another identifier char
    if (this.current === 't' && !/[a-zA-Z0-9_]/.test(this.peek(1) ?? '')) {
      this.advance();
      return { type: TokenType.TRANSITION_TAGS, value: null, position: start };
    }

    // $<digits> → PLACE_REF
    if (this.current === null || !/[0-9]/.test(this.current)) {
      throw new Error(`Invalid $-reference at position ${start}: expected digit, 'out<n>', or 't' after '$'`);
    }
    let numStr = '';
    while (this.current !== null && /[0-9]/.test(this.current)) {
      numStr += this.current;
      this.advance();
    }
    const inputNumber = parseInt(numStr, 10);
    return { type: TokenType.PLACE_REF, value: inputNumber, position: start };
  }

  public tokenize(): Token[] {
    const tokens: Token[] = [];

    while (this.current !== null) {
      this.skipWhitespace();
      if (this.current === null) break;
      const start = this.pos;

      if (/[0-9]/.test(this.current)) { tokens.push(this.readNumber()); continue; }
      if (this.current === '"' || this.current === "'") { tokens.push(this.readString(this.current)); continue; }
      if (this.current === '$') { tokens.push(this.readDollarReference()); continue; }
      if (/[a-zA-Z_]/.test(this.current)) { tokens.push(this.readIdentifier()); continue; }

      // Two-char operators
      if (this.current === '&' && this.peek() === '&') { tokens.push({ type: TokenType.AND, value: '&&', position: start }); this.advance(); this.advance(); continue; }
      if (this.current === '|' && this.peek() === '|') { tokens.push({ type: TokenType.OR, value: '||', position: start }); this.advance(); this.advance(); continue; }
      if (this.current === '=' && this.peek() === '=') { tokens.push({ type: TokenType.EQ, value: '==', position: start }); this.advance(); this.advance(); continue; }
      if (this.current === '!' && this.peek() === '=') { tokens.push({ type: TokenType.NEQ, value: '!=', position: start }); this.advance(); this.advance(); continue; }
      if (this.current === '>' && this.peek() === '=') { tokens.push({ type: TokenType.GTE, value: '>=', position: start }); this.advance(); this.advance(); continue; }
      if (this.current === '<' && this.peek() === '=') { tokens.push({ type: TokenType.LTE, value: '<=', position: start }); this.advance(); this.advance(); continue; }
      if (this.current === ':' && this.peek() === '=') { tokens.push({ type: TokenType.COLON_EQUALS, value: ':=', position: start }); this.advance(); this.advance(); continue; }

      switch (this.current) {
        case '+': tokens.push({ type: TokenType.PLUS, value: '+', position: start }); this.advance(); break;
        case '-': tokens.push({ type: TokenType.MINUS, value: '-', position: start }); this.advance(); break;
        case '*': tokens.push({ type: TokenType.MULTIPLY, value: '*', position: start }); this.advance(); break;
        case '/': tokens.push({ type: TokenType.DIVIDE, value: '/', position: start }); this.advance(); break;
        case '%': tokens.push({ type: TokenType.MODULO, value: '%', position: start }); this.advance(); break;
        case '>': tokens.push({ type: TokenType.GT, value: '>', position: start }); this.advance(); break;
        case '<': tokens.push({ type: TokenType.LT, value: '<', position: start }); this.advance(); break;
        case '!': tokens.push({ type: TokenType.NOT, value: '!', position: start }); this.advance(); break;
        case '(': tokens.push({ type: TokenType.LPAREN, value: '(', position: start }); this.advance(); break;
        case ')': tokens.push({ type: TokenType.RPAREN, value: ')', position: start }); this.advance(); break;
        case '[': tokens.push({ type: TokenType.LBRACKET, value: '[', position: start }); this.advance(); break;
        case ']': tokens.push({ type: TokenType.RBRACKET, value: ']', position: start }); this.advance(); break;
        case '.': tokens.push({ type: TokenType.DOT, value: '.', position: start }); this.advance(); break;
        case ',': tokens.push({ type: TokenType.COMMA, value: ',', position: start }); this.advance(); break;
        case ';': tokens.push({ type: TokenType.SEMICOLON, value: ';', position: start }); this.advance(); break;
        default:
          throw new Error(`Unexpected character at position ${start}: '${this.current}'`);
      }
    }

    tokens.push({ type: TokenType.EOF, value: null, position: this.pos });
    return tokens;
  }
}

// ============================================================================
// Parser
// ============================================================================

class Parser {
  private tokens: Token[];
  private current: number = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token { return this.tokens[this.current]; }
  private previous(): Token { return this.tokens[this.current - 1]; }
  private isAtEnd(): boolean { return this.peek().type === TokenType.EOF; }
  private advance(): Token { if (!this.isAtEnd()) this.current++; return this.previous(); }
  private check(type: TokenType): boolean { if (this.isAtEnd()) return false; return this.peek().type === type; }
  private match(...types: TokenType[]): boolean {
    for (const type of types) { if (this.check(type)) { this.advance(); return true; } }
    return false;
  }
  private consume(type: TokenType, message: string): Token {
    if (this.check(type)) return this.advance();
    const t = this.peek();
    throw new Error(`${message} at position ${t.position}`);
  }

  // expression → logicalOr
  private expression(): Expression { return this.logicalOr(); }

  private logicalOr(): Expression {
    let expr = this.logicalAnd();
    while (this.match(TokenType.OR)) {
      const right = this.logicalAnd();
      expr = { type: 'BinaryOperation', operator: '||', left: expr, right } as BinaryOperation;
    }
    return expr;
  }

  private logicalAnd(): Expression {
    let expr = this.equality();
    while (this.match(TokenType.AND)) {
      const right = this.equality();
      expr = { type: 'BinaryOperation', operator: '&&', left: expr, right } as BinaryOperation;
    }
    return expr;
  }

  private equality(): Expression {
    let expr = this.comparison();
    while (this.match(TokenType.EQ, TokenType.NEQ)) {
      const operator = this.previous().value;
      const right = this.comparison();
      expr = { type: 'BinaryOperation', operator, left: expr, right } as BinaryOperation;
    }
    return expr;
  }

  private comparison(): Expression {
    let expr = this.term();
    while (this.match(TokenType.GT, TokenType.LT, TokenType.GTE, TokenType.LTE)) {
      const operator = this.previous().value;
      const right = this.term();
      expr = { type: 'BinaryOperation', operator, left: expr, right } as BinaryOperation;
    }
    return expr;
  }

  private term(): Expression {
    let expr = this.factor();
    while (this.match(TokenType.PLUS, TokenType.MINUS)) {
      const operator = this.previous().value;
      const right = this.factor();
      expr = { type: 'BinaryOperation', operator, left: expr, right } as BinaryOperation;
    }
    return expr;
  }

  private factor(): Expression {
    let expr = this.unary();
    while (this.match(TokenType.MULTIPLY, TokenType.DIVIDE, TokenType.MODULO)) {
      const operator = this.previous().value;
      const right = this.unary();
      expr = { type: 'BinaryOperation', operator, left: expr, right } as BinaryOperation;
    }
    return expr;
  }

  private unary(): Expression {
    if (this.match(TokenType.NOT)) {
      const operand = this.unary();
      return { type: 'UnaryOperation', operator: '!', operand } as UnaryOperation;
    }
    if (this.match(TokenType.MINUS)) {
      const operand = this.unary();
      return { type: 'UnaryOperation', operator: '-', operand } as UnaryOperation;
    }
    return this.postfix();
  }

  /**
   * postfix → primary ( "[" NUMBER "]" | "." IDENTIFIER ("(" args ")")? )*
   * Handles chained access and method calls on any primary expression.
   */
  private postfix(): Expression {
    let expr = this.primary();
    while (true) {
      if (this.match(TokenType.LBRACKET)) {
        this.consume(TokenType.NUMBER, 'Expected number inside brackets');
        const index = this.previous().value;
        if (!Number.isInteger(index) || index < 0) {
          throw new Error(`Token index must be a non-negative integer, got ${index}`);
        }
        this.consume(TokenType.RBRACKET, "Expected ']' after token index");
        // [index] is only meaningful directly after a PlaceReference.
        // For everything else, raise a clear error.
        if (expr.type !== 'PlaceReference') {
          throw new Error(`Token index [${index}] is only valid after a place reference like $1`);
        }
        expr = {
          type: 'TokenAccess',
          place: expr as PlaceReference,
          index,
        } as TokenAccess;
      } else if (this.match(TokenType.DOT)) {
        this.consume(TokenType.IDENTIFIER, "Expected property or method name after '.'");
        const name = this.previous().value;
        if (this.match(TokenType.LPAREN)) {
          const args = this.parseCallArgs();
          expr = { type: 'MethodCall', object: expr, method: name, args } as MethodCall;
        } else {
          expr = { type: 'PropertyAccess', object: expr, property: name } as PropertyAccess;
        }
      } else {
        break;
      }
    }
    return expr;
  }

  private parseCallArgs(): Expression[] {
    const args: Expression[] = [];
    if (!this.check(TokenType.RPAREN)) {
      args.push(this.expression());
      while (this.match(TokenType.COMMA)) {
        args.push(this.expression());
      }
    }
    this.consume(TokenType.RPAREN, "Expected ')' after arguments");
    return args;
  }

  private primary(): Expression {
    if (this.match(TokenType.NUMBER)) {
      return { type: 'NumberLiteral', value: this.previous().value } as NumberLiteral;
    }
    if (this.match(TokenType.STRING)) {
      return { type: 'StringLiteral', value: this.previous().value } as StringLiteral;
    }
    if (this.match(TokenType.TRUE)) {
      return { type: 'BooleanLiteral', value: true } as BooleanLiteral;
    }
    if (this.match(TokenType.FALSE)) {
      return { type: 'BooleanLiteral', value: false } as BooleanLiteral;
    }
    if (this.match(TokenType.TRANSITION_TAGS)) {
      return { type: 'TransitionTagsReference' } as TransitionTagsReference;
    }
    if (this.match(TokenType.PLACE_REF)) {
      const inputNumber = this.previous().value;
      return { type: 'PlaceReference', inputNumber } as PlaceReference;
    }
    if (this.match(TokenType.OUTPUT_REF)) {
      const t = this.previous();
      throw new Error(`$out${t.value} is only valid on the left-hand side of ':=' at position ${t.position}`);
    }
    if (this.match(TokenType.IDENTIFIER)) {
      const name = this.previous().value;
      const namePos = this.previous().position;
      if (this.match(TokenType.LPAREN)) {
        const args = this.parseCallArgs();
        return { type: 'FunctionCall', name, args } as FunctionCall;
      }
      throw new Error(`Bare identifier '${name}' at position ${namePos}. Did you mean '${name}(...)' or '$1.${name}'?`);
    }
    if (this.match(TokenType.LPAREN)) {
      const expr = this.expression();
      this.consume(TokenType.RPAREN, "Expected ')' after expression");
      return expr;
    }
    const token = this.peek();
    throw new Error(`Unexpected token at position ${token.position}: ${token.value}`);
  }

  public parseExpression(): Expression {
    const expr = this.expression();
    if (!this.isAtEnd()) {
      const t = this.peek();
      throw new Error(`Unexpected token at position ${t.position}: ${t.value}`);
    }
    return expr;
  }

  /**
   * Parses an activation Program: a sequence of '$outN := <expression>;'
   * statements. A bare expression (no := and no ;) is treated as
   * '$out1 := <expression>' for ergonomics.
   */
  public parseProgram(): Program {
    const statements: OutputAssignment[] = [];

    // Bare-expression shorthand: if the input has no := and no ;, treat the
    // whole thing as $out1 := <expression>.
    const hasAssignment = this.tokens.some((t) => t.type === TokenType.COLON_EQUALS);
    const hasSemicolon = this.tokens.some((t) => t.type === TokenType.SEMICOLON);
    if (!hasAssignment && !hasSemicolon) {
      const value = this.expression();
      if (!this.isAtEnd()) {
        const t = this.peek();
        throw new Error(`Unexpected token at position ${t.position}: ${t.value}`);
      }
      statements.push({
        type: 'OutputAssignment',
        target: { type: 'OutputReference', outputNumber: 1 } as OutputReference,
        value,
      });
      return { type: 'Program', statements };
    }

    while (!this.isAtEnd()) {
      const target = this.parseOutputTarget();
      this.consume(TokenType.COLON_EQUALS, "Expected ':=' after $outN");
      const value = this.expression();
      statements.push({ type: 'OutputAssignment', target, value });
      if (this.match(TokenType.SEMICOLON)) {
        // Optional trailing semicolon: a `;` at EOF is fine.
        continue;
      }
      if (!this.isAtEnd()) {
        const t = this.peek();
        throw new Error(`Expected ';' between statements at position ${t.position}`);
      }
    }

    if (statements.length === 0) {
      throw new Error('Activation program is empty');
    }

    return { type: 'Program', statements };
  }

  private parseOutputTarget(): OutputReference {
    if (this.match(TokenType.OUTPUT_REF)) {
      const t = this.previous();
      return { type: 'OutputReference', outputNumber: t.value } as OutputReference;
    }
    const t = this.peek();
    throw new Error(`Expected $outN at position ${t.position}, got ${t.value}`);
  }
}

// ============================================================================
// Public API
// ============================================================================

/**
 * Parse a guard condition expression into an AST.
 * Throws on parse errors.
 */
export function parseCondition(text: string): Expression {
  const lexer = new Lexer(text);
  const tokens = lexer.tokenize();
  const parser = new Parser(tokens);
  return parser.parseExpression();
}

/**
 * Parse an activation program (one or more '$outN := <expr>;' statements,
 * or a bare expression which is treated as '$out1 := <expr>').
 */
export function parseProgram(text: string): Program {
  const lexer = new Lexer(text);
  const tokens = lexer.tokenize();
  const parser = new Parser(tokens);
  return parser.parseProgram();
}
