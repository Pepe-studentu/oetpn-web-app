/**
 * Condition Parser for OETPN Guards
 *
 * Implements a lexer (tokenizer) and recursive descent parser for condition expressions.
 * Supports:
 * - Literals: numbers, strings, booleans
 * - Place references: $1, $2, $3 (Input1, Input2, Input3)
 * - Token access: $1[0], $2[5]
 * - Property access: $1.count, $1[0].model, $2.hasCarForMe
 * - Operators: +, -, *, /, %, >, <, >=, <=, ==, !=, &&, ||, !
 * - Grouping: ( )
 */

import type {
  Expression,
  NumberLiteral,
  StringLiteral,
  BooleanLiteral,
  PlaceReference,
  TokenAccess,
  PropertyAccess,
  BinaryOperation,
  UnaryOperation,
} from '../models/guards';

// ============================================================================
// Token Types
// ============================================================================

const TokenType = {
  // Literals
  NUMBER: 'NUMBER',
  STRING: 'STRING',
  TRUE: 'TRUE',
  FALSE: 'FALSE',

  // Identifiers
  PLACE_REF: 'PLACE_REF', // $1, $2, $3
  IDENTIFIER: 'IDENTIFIER', // count, model, isBus

  // Operators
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

  // Delimiters
  LPAREN: 'LPAREN',
  RPAREN: 'RPAREN',
  LBRACKET: 'LBRACKET',
  RBRACKET: 'RBRACKET',
  DOT: 'DOT',

  EOF: 'EOF',
} as const;

type TokenType = (typeof TokenType)[keyof typeof TokenType];

interface Token {
  type: TokenType;
  value: any;
  position: number;
}

// ============================================================================
// Lexer (Tokenizer)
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
    this.advance(); // Skip opening quote

    while (this.current !== null && this.current !== quote) {
      if (this.current === '\\') {
        this.advance();
        if (this.current === null) break;
        // Handle escape sequences - char can be any character after backslash
        const char: string | null = this.current;
        if (char === 'n') {
          str += '\n';
        } else if (char === 't') {
          str += '\t';
        } else if (char === 'r') {
          str += '\r';
        } else if (char === '\\') {
          str += '\\';
        } else if (char === '"') {
          str += '"';
        } else if (char === "'") {
          str += "'";
        } else if (char) {
          str += char;
        }
      } else {
        str += this.current;
      }
      this.advance();
    }

    if (this.current !== quote) {
      throw new Error(`Unterminated string at position ${start}`);
    }

    this.advance(); // Skip closing quote
    return { type: TokenType.STRING, value: str, position: start };
  }

  private readIdentifier(): Token {
    const start = this.pos;
    let id = '';

    while (this.current !== null && /[a-zA-Z_][a-zA-Z0-9_]*/.test(this.current)) {
      id += this.current;
      this.advance();
    }

    // Check for keywords
    if (id === 'true') {
      return { type: TokenType.TRUE, value: true, position: start };
    }
    if (id === 'false') {
      return { type: TokenType.FALSE, value: false, position: start };
    }

    return { type: TokenType.IDENTIFIER, value: id, position: start };
  }

  private readPlaceReference(): Token {
    const start = this.pos;
    this.advance(); // Skip $

    if (this.current === null || !/[0-9]/.test(this.current)) {
      throw new Error(`Invalid place reference at position ${start}: expected digit after $`);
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

      // Numbers
      if (/[0-9]/.test(this.current)) {
        tokens.push(this.readNumber());
        continue;
      }

      // Strings
      if (this.current === '"' || this.current === "'") {
        tokens.push(this.readString(this.current));
        continue;
      }

      // Place references ($1, $2, etc.)
      if (this.current === '$') {
        tokens.push(this.readPlaceReference());
        continue;
      }

      // Identifiers and keywords
      if (/[a-zA-Z_]/.test(this.current)) {
        tokens.push(this.readIdentifier());
        continue;
      }

      // Two-character operators
      if (this.current === '&' && this.peek() === '&') {
        tokens.push({ type: TokenType.AND, value: '&&', position: start });
        this.advance();
        this.advance();
        continue;
      }

      if (this.current === '|' && this.peek() === '|') {
        tokens.push({ type: TokenType.OR, value: '||', position: start });
        this.advance();
        this.advance();
        continue;
      }

      if (this.current === '=' && this.peek() === '=') {
        tokens.push({ type: TokenType.EQ, value: '==', position: start });
        this.advance();
        this.advance();
        continue;
      }

      if (this.current === '!' && this.peek() === '=') {
        tokens.push({ type: TokenType.NEQ, value: '!=', position: start });
        this.advance();
        this.advance();
        continue;
      }

      if (this.current === '>' && this.peek() === '=') {
        tokens.push({ type: TokenType.GTE, value: '>=', position: start });
        this.advance();
        this.advance();
        continue;
      }

      if (this.current === '<' && this.peek() === '=') {
        tokens.push({ type: TokenType.LTE, value: '<=', position: start });
        this.advance();
        this.advance();
        continue;
      }

      // Single-character operators
      switch (this.current) {
        case '+':
          tokens.push({ type: TokenType.PLUS, value: '+', position: start });
          this.advance();
          break;
        case '-':
          tokens.push({ type: TokenType.MINUS, value: '-', position: start });
          this.advance();
          break;
        case '*':
          tokens.push({ type: TokenType.MULTIPLY, value: '*', position: start });
          this.advance();
          break;
        case '/':
          tokens.push({ type: TokenType.DIVIDE, value: '/', position: start });
          this.advance();
          break;
        case '%':
          tokens.push({ type: TokenType.MODULO, value: '%', position: start });
          this.advance();
          break;
        case '>':
          tokens.push({ type: TokenType.GT, value: '>', position: start });
          this.advance();
          break;
        case '<':
          tokens.push({ type: TokenType.LT, value: '<', position: start });
          this.advance();
          break;
        case '!':
          tokens.push({ type: TokenType.NOT, value: '!', position: start });
          this.advance();
          break;
        case '(':
          tokens.push({ type: TokenType.LPAREN, value: '(', position: start });
          this.advance();
          break;
        case ')':
          tokens.push({ type: TokenType.RPAREN, value: ')', position: start });
          this.advance();
          break;
        case '[':
          tokens.push({ type: TokenType.LBRACKET, value: '[', position: start });
          this.advance();
          break;
        case ']':
          tokens.push({ type: TokenType.RBRACKET, value: ']', position: start });
          this.advance();
          break;
        case '.':
          tokens.push({ type: TokenType.DOT, value: '.', position: start });
          this.advance();
          break;
        default:
          throw new Error(`Unexpected character at position ${start}: '${this.current}'`);
      }
    }

    tokens.push({ type: TokenType.EOF, value: null, position: this.pos });
    return tokens;
  }
}

// ============================================================================
// Parser (Recursive Descent)
// ============================================================================

/**
 * Grammar (operator precedence from lowest to highest):
 *
 * expression   → logicalOr
 * logicalOr    → logicalAnd ( "||" logicalAnd )*
 * logicalAnd   → equality ( "&&" equality )*
 * equality     → comparison ( ("==" | "!=") comparison )*
 * comparison   → term ( (">" | "<" | ">=" | "<=") term )*
 * term         → factor ( ("+" | "-") factor )*
 * factor       → unary ( ("*" | "/" | "%") unary )*
 * unary        → "!" unary | primary
 * primary      → NUMBER | STRING | TRUE | FALSE | placeRef | "(" expression ")"
 * placeRef     → PLACE_REF ("[" NUMBER "]")? ("." IDENTIFIER)?
 */
class Parser {
  private tokens: Token[];
  private current: number = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token {
    return this.tokens[this.current];
  }

  private previous(): Token {
    return this.tokens[this.current - 1];
  }

  private isAtEnd(): boolean {
    return this.peek().type === TokenType.EOF;
  }

  private advance(): Token {
    if (!this.isAtEnd()) this.current++;
    return this.previous();
  }

  private check(type: TokenType): boolean {
    if (this.isAtEnd()) return false;
    return this.peek().type === type;
  }

  private match(...types: TokenType[]): boolean {
    for (const type of types) {
      if (this.check(type)) {
        this.advance();
        return true;
      }
    }
    return false;
  }

  private consume(type: TokenType, message: string): Token {
    if (this.check(type)) return this.advance();
    const token = this.peek();
    throw new Error(`${message} at position ${token.position}`);
  }

  // expression → logicalOr
  private expression(): Expression {
    return this.logicalOr();
  }

  // logicalOr → logicalAnd ( "||" logicalAnd )*
  private logicalOr(): Expression {
    let expr = this.logicalAnd();

    while (this.match(TokenType.OR)) {
      const operator = '||';
      const right = this.logicalAnd();
      expr = {
        type: 'BinaryOperation',
        operator,
        left: expr,
        right,
      } as BinaryOperation;
    }

    return expr;
  }

  // logicalAnd → equality ( "&&" equality )*
  private logicalAnd(): Expression {
    let expr = this.equality();

    while (this.match(TokenType.AND)) {
      const operator = '&&';
      const right = this.equality();
      expr = {
        type: 'BinaryOperation',
        operator,
        left: expr,
        right,
      } as BinaryOperation;
    }

    return expr;
  }

  // equality → comparison ( ("==" | "!=") comparison )*
  private equality(): Expression {
    let expr = this.comparison();

    while (this.match(TokenType.EQ, TokenType.NEQ)) {
      const operator = this.previous().value;
      const right = this.comparison();
      expr = {
        type: 'BinaryOperation',
        operator,
        left: expr,
        right,
      } as BinaryOperation;
    }

    return expr;
  }

  // comparison → term ( (">" | "<" | ">=" | "<=") term )*
  private comparison(): Expression {
    let expr = this.term();

    while (this.match(TokenType.GT, TokenType.LT, TokenType.GTE, TokenType.LTE)) {
      const operator = this.previous().value;
      const right = this.term();
      expr = {
        type: 'BinaryOperation',
        operator,
        left: expr,
        right,
      } as BinaryOperation;
    }

    return expr;
  }

  // term → factor ( ("+" | "-") factor )*
  private term(): Expression {
    let expr = this.factor();

    while (this.match(TokenType.PLUS, TokenType.MINUS)) {
      const operator = this.previous().value;
      const right = this.factor();
      expr = {
        type: 'BinaryOperation',
        operator,
        left: expr,
        right,
      } as BinaryOperation;
    }

    return expr;
  }

  // factor → unary ( ("*" | "/" | "%") unary )*
  private factor(): Expression {
    let expr = this.unary();

    while (this.match(TokenType.MULTIPLY, TokenType.DIVIDE, TokenType.MODULO)) {
      const operator = this.previous().value;
      const right = this.unary();
      expr = {
        type: 'BinaryOperation',
        operator,
        left: expr,
        right,
      } as BinaryOperation;
    }

    return expr;
  }

  // unary → "!" unary | primary
  private unary(): Expression {
    if (this.match(TokenType.NOT)) {
      const operator = '!';
      const operand = this.unary();
      return {
        type: 'UnaryOperation',
        operator,
        operand,
      } as UnaryOperation;
    }

    return this.primary();
  }

  // primary → NUMBER | STRING | TRUE | FALSE | placeRef | "(" expression ")"
  private primary(): Expression {
    // Number literal
    if (this.match(TokenType.NUMBER)) {
      return {
        type: 'NumberLiteral',
        value: this.previous().value,
      } as NumberLiteral;
    }

    // String literal
    if (this.match(TokenType.STRING)) {
      return {
        type: 'StringLiteral',
        value: this.previous().value,
      } as StringLiteral;
    }

    // Boolean literals
    if (this.match(TokenType.TRUE)) {
      return {
        type: 'BooleanLiteral',
        value: true,
      } as BooleanLiteral;
    }

    if (this.match(TokenType.FALSE)) {
      return {
        type: 'BooleanLiteral',
        value: false,
      } as BooleanLiteral;
    }

    // Place reference (with optional token access and property access)
    if (this.match(TokenType.PLACE_REF)) {
      return this.placeRef();
    }

    // Grouped expression
    if (this.match(TokenType.LPAREN)) {
      const expr = this.expression();
      this.consume(TokenType.RPAREN, 'Expected \')\' after expression');
      return expr;
    }

    const token = this.peek();
    throw new Error(`Unexpected token at position ${token.position}: ${token.value}`);
  }

  // placeRef → PLACE_REF ("[" NUMBER "]")? ("." IDENTIFIER)?
  private placeRef(): Expression {
    const inputNumber = this.previous().value;
    let base: PlaceReference | TokenAccess = {
      type: 'PlaceReference',
      inputNumber,
    };

    // Token access: $1[0]
    if (this.match(TokenType.LBRACKET)) {
      this.consume(TokenType.NUMBER, 'Expected number inside brackets');
      const index = this.previous().value;

      if (!Number.isInteger(index) || index < 0) {
        throw new Error(`Token index must be a non-negative integer, got ${index}`);
      }

      this.consume(TokenType.RBRACKET, 'Expected \']\' after token index');

      base = {
        type: 'TokenAccess',
        place: { type: 'PlaceReference', inputNumber },
        index,
      } as TokenAccess;
    }

    // Property access: $1.count or $1[0].model
    if (this.match(TokenType.DOT)) {
      this.consume(TokenType.IDENTIFIER, 'Expected property name after \'.\'');
      const property = this.previous().value;

      return {
        type: 'PropertyAccess',
        object: base,
        property,
      } as PropertyAccess;
    }

    return base;
  }

  public parse(): Expression {
    try {
      const expr = this.expression();

      if (!this.isAtEnd()) {
        const token = this.peek();
        throw new Error(`Unexpected token at position ${token.position}: ${token.value}`);
      }

      return expr;
    } catch (error) {
      throw new Error(`Parse error: ${(error as Error).message}`);
    }
  }
}

// ============================================================================
// Public API
// ============================================================================

/**
 * Parse a condition expression into an AST
 *
 * @param text - Condition text (e.g., "$1.count > 0 && $2[0] < 5")
 * @returns Parsed AST
 * @throws Error if parsing fails
 */
export function parseCondition(text: string): Expression {
  const lexer = new Lexer(text);
  const tokens = lexer.tokenize();
  const parser = new Parser(tokens);
  return parser.parse();
}
