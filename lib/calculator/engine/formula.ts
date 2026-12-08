/**
 * Hesaplama ve Teklif Motoru v2 — Güvenli Formül Ayrıştırıcı ve Değerlendirici
 *
 * GÜVENLİK:
 * - eval, new Function veya dinamik kod çalıştırma KESİNLİKLE KULLANILMAZ.
 * - Elle yazılmış tokenizer + recursive descent AST ayrıştırıcı + sınırlı değerlendirici.
 * - Uzunluk, derinlik, işlem adedi sınırları, sıfıra bölme koruması, döngüsel değişken tespiti.
 * - Beyaz listeli fonksiyonlar: EĞER/IF, MIN, MAX, YUVARLA/ROUND, TAVAN/CEIL,
 *   TABAN/FLOOR, MUTLAK/ABS, TOPLA/SUM, ORTALAMA/AVG, VE/AND, VEYA/OR, DEĞİL/NOT.
 */

import type { CalcVariableInput } from "./types"

export const FORMULA_LIMITS = {
  maxLength: 1000,
  maxDepth: 32,
  maxOperations: 500,
  maxArgs: 64,
} as const

export class FormulaError extends Error {
  readonly position: number
  readonly token?: string
  readonly code:
    | "EMPTY"
    | "TOO_LONG"
    | "SYNTAX"
    | "UNKNOWN_FUNCTION"
    | "UNKNOWN_VARIABLE"
    | "DIV_ZERO"
    | "MAX_DEPTH"
    | "MAX_OPS"
    | "INVALID_ARGS"
    | "CIRCULAR_DEPENDENCY"
    | "UNSAFE_RESULT"

  constructor(
    code: FormulaError["code"],
    message: string,
    position = 0,
    token?: string
  ) {
    super(message)
    this.name = "FormulaError"
    this.code = code
    this.position = position
    this.token = token
  }
}

type TokenType =
  | "NUMBER"
  | "IDENT"
  | "OP"
  | "LPAREN"
  | "RPAREN"
  | "SEP"
  | "EOF"

interface Token {
  type: TokenType
  value: string
  pos: number
}

const LOGICAL_KEYWORDS: Record<string, string> = {
  ve: "&&",
  and: "&&",
  veya: "||",
  or: "||",
  değil: "!",
  degil: "!",
  not: "!",
  doğru: "1",
  dogru: "1",
  true: "1",
  yanlış: "0",
  yanlis: "0",
  false: "0",
}

function normalizeFuncName(name: string): string {
  return name
    .toLocaleUpperCase("tr-TR")
    .replace(/İ/g, "I")
    .replace(/Ğ/g, "G")
    .replace(/Ü/g, "U")
    .replace(/Ş/g, "S")
    .replace(/Ö/g, "O")
    .replace(/Ç/g, "C")
}

const ALLOWED_FUNCTIONS = new Set([
  "EGER",
  "IF",
  "MIN",
  "MAX",
  "YUVARLA",
  "ROUND",
  "TAVAN",
  "CEIL",
  "TABAN",
  "FLOOR",
  "MUTLAK",
  "ABS",
  "TOPLA",
  "SUM",
  "ORTALAMA",
  "AVG",
  "VE",
  "AND",
  "VEYA",
  "OR",
  "DEGIL",
  "NOT",
])

function isIdentStart(ch: string): boolean {
  return /[A-Za-z_ğüşöçıİĞÜŞÖÇ]/.test(ch)
}

function isIdentPart(ch: string): boolean {
  return /[A-Za-z0-9_ğüşöçıİĞÜŞÖÇ]/.test(ch)
}

export function tokenizeFormula(source: string): Token[] {
  if (typeof source !== "string" || source.trim().length === 0) {
    throw new FormulaError("EMPTY", "Formül boş olamaz.", 0)
  }
  if (source.length > FORMULA_LIMITS.maxLength) {
    throw new FormulaError(
      "TOO_LONG",
      `Formül uzunluğu izin verilen sınırı (${FORMULA_LIMITS.maxLength} karakter) aşıyor.`,
      FORMULA_LIMITS.maxLength
    )
  }

  const tokens: Token[] = []
  let i = 0
  const len = source.length

  while (i < len) {
    const ch = source[i]

    if (/\s/.test(ch)) {
      i++
      continue
    }

    // Sayısal sabit (123 veya 12.34)
    if (/[0-9]/.test(ch) || (ch === "." && i + 1 < len && /[0-9]/.test(source[i + 1]))) {
      const start = i
      let hasDot = false
      while (i < len && (/[0-9]/.test(source[i]) || source[i] === ".")) {
        if (source[i] === ".") {
          if (hasDot) {
            throw new FormulaError(
              "SYNTAX",
              `Konum ${i + 1}: Geçersiz sayı biçimi (birden fazla ondalık nokta).`,
              i,
              source.slice(start, i + 1)
            )
          }
          hasDot = true
        }
        i++
      }
      tokens.push({ type: "NUMBER", value: source.slice(start, i), pos: start })
      continue
    }

    // Tanımlayıcı (değişken veya fonksiyon)
    if (isIdentStart(ch)) {
      const start = i
      while (i < len && isIdentPart(source[i])) i++
      const raw = source.slice(start, i)
      const lower = raw.toLocaleLowerCase("tr-TR")
      const nextNonSpace = source.slice(i).trimStart()[0]

      // Fonksiyon çağrısı değilse anahtar kelimeleri çevir (VE/VEYA/DEĞİL/DOĞRU/YANLIŞ)
      if (nextNonSpace !== "(" && Object.prototype.hasOwnProperty.call(LOGICAL_KEYWORDS, lower)) {
        const mapped = LOGICAL_KEYWORDS[lower]
        if (mapped === "1" || mapped === "0") {
          tokens.push({ type: "NUMBER", value: mapped, pos: start })
        } else {
          tokens.push({ type: "OP", value: mapped, pos: start })
        }
      } else {
        tokens.push({ type: "IDENT", value: raw, pos: start })
      }
      continue
    }

    // İki karakterli operatörler
    const two = source.slice(i, i + 2)
    if (
      two === "<=" ||
      two === ">=" ||
      two === "==" ||
      two === "!=" ||
      two === "<>" ||
      two === "&&" ||
      two === "||"
    ) {
      tokens.push({
        type: "OP",
        value: two === "<>" ? "!=" : two,
        pos: i,
      })
      i += 2
      continue
    }

    // Tek karakterli operatörler
    if ("+-*/^%<>=!".includes(ch)) {
      tokens.push({ type: "OP", value: ch === "=" ? "==" : ch, pos: i })
      i++
      continue
    }

    if (ch === "(") {
      tokens.push({ type: "LPAREN", value: ch, pos: i })
      i++
      continue
    }
    if (ch === ")") {
      tokens.push({ type: "RPAREN", value: ch, pos: i })
      i++
      continue
    }
    if (ch === ";" || ch === ",") {
      tokens.push({ type: "SEP", value: ch, pos: i })
      i++
      continue
    }

    throw new FormulaError(
      "SYNTAX",
      `Konum ${i + 1}: Desteklenmeyen karakter '${ch}'.`,
      i,
      ch
    )
  }

  tokens.push({ type: "EOF", value: "", pos: len })
  return tokens
}

// ── AST Düğümleri ──────────────────────────────────────────

type AstNode =
  | { kind: "number"; value: number; pos: number }
  | { kind: "variable"; name: string; pos: number }
  | { kind: "unary"; op: "+" | "-" | "!"; operand: AstNode; pos: number }
  | { kind: "binary"; op: string; left: AstNode; right: AstNode; pos: number }
  | { kind: "call"; name: string; normalizedName: string; args: AstNode[]; pos: number }

class FormulaParser {
  private tokens: Token[]
  private index = 0
  private depth = 0
  readonly referencedVariables = new Set<string>()

  constructor(tokens: Token[]) {
    this.tokens = tokens
  }

  private peek(): Token {
    return this.tokens[this.index] ?? this.tokens[this.tokens.length - 1]
  }

  private consume(): Token {
    const tok = this.peek()
    if (this.index < this.tokens.length - 1) this.index++
    return tok
  }

  private enterDepth(pos: number) {
    this.depth++
    if (this.depth > FORMULA_LIMITS.maxDepth) {
      throw new FormulaError(
        "MAX_DEPTH",
        `Konum ${pos + 1}: Formül içiçe geçme derinliği sınırını (${FORMULA_LIMITS.maxDepth}) aşıyor.`,
        pos
      )
    }
  }

  private leaveDepth() {
    this.depth--
  }

  parse(): AstNode {
    const expr = this.parseOr()
    const trailing = this.peek()
    if (trailing.type !== "EOF") {
      throw new FormulaError(
        "SYNTAX",
        `Konum ${trailing.pos + 1}: Beklenmeyen ifade '${trailing.value}'.`,
        trailing.pos,
        trailing.value
      )
    }
    return expr
  }

  private parseOr(): AstNode {
    let left = this.parseAnd()
    while (this.peek().type === "OP" && this.peek().value === "||") {
      const op = this.consume()
      const right = this.parseAnd()
      left = { kind: "binary", op: "||", left, right, pos: op.pos }
    }
    return left
  }

  private parseAnd(): AstNode {
    let left = this.parseComparison()
    while (this.peek().type === "OP" && this.peek().value === "&&") {
      const op = this.consume()
      const right = this.parseComparison()
      left = { kind: "binary", op: "&&", left, right, pos: op.pos }
    }
    return left
  }

  private parseComparison(): AstNode {
    let left = this.parseAdditive()
    while (
      this.peek().type === "OP" &&
      ["==", "!=", "<", "<=", ">", ">="].includes(this.peek().value)
    ) {
      const op = this.consume()
      const right = this.parseAdditive()
      left = { kind: "binary", op: op.value, left, right, pos: op.pos }
    }
    return left
  }

  private parseAdditive(): AstNode {
    let left = this.parseMultiplicative()
    while (this.peek().type === "OP" && (this.peek().value === "+" || this.peek().value === "-")) {
      const op = this.consume()
      const right = this.parseMultiplicative()
      left = { kind: "binary", op: op.value, left, right, pos: op.pos }
    }
    return left
  }

  private parseMultiplicative(): AstNode {
    let left = this.parsePower()
    while (
      this.peek().type === "OP" &&
      (this.peek().value === "*" || this.peek().value === "/" || this.peek().value === "%")
    ) {
      const op = this.consume()
      const right = this.parsePower()
      left = { kind: "binary", op: op.value, left, right, pos: op.pos }
    }
    return left
  }

  // Üs alma sağ-ilişkili: 2^3^2 = 2^(3^2)
  private parsePower(): AstNode {
    const base = this.parseUnary()
    if (this.peek().type === "OP" && this.peek().value === "^") {
      const op = this.consume()
      const exponent = this.parsePower()
      return { kind: "binary", op: "^", left: base, right: exponent, pos: op.pos }
    }
    return base
  }

  private parseUnary(): AstNode {
    const tok = this.peek()
    if (tok.type === "OP" && (tok.value === "+" || tok.value === "-" || tok.value === "!")) {
      this.consume()
      this.enterDepth(tok.pos)
      const operand = this.parseUnary()
      this.leaveDepth()
      return { kind: "unary", op: tok.value as "+" | "-" | "!", operand, pos: tok.pos }
    }
    return this.parsePrimary()
  }

  private parsePrimary(): AstNode {
    const tok = this.peek()

    if (tok.type === "NUMBER") {
      this.consume()
      const num = Number(tok.value)
      if (!Number.isFinite(num)) {
        throw new FormulaError("SYNTAX", `Konum ${tok.pos + 1}: Geçersiz sayı '${tok.value}'.`, tok.pos, tok.value)
      }
      return { kind: "number", value: num, pos: tok.pos }
    }

    if (tok.type === "IDENT") {
      this.consume()
      // Fonksiyon çağrısı mı?
      if (this.peek().type === "LPAREN") {
        this.consume()
        const normalizedName = normalizeFuncName(tok.value)
        if (!ALLOWED_FUNCTIONS.has(normalizedName)) {
          throw new FormulaError(
            "UNKNOWN_FUNCTION",
            `Konum ${tok.pos + 1}: İzin verilmeyen veya tanınmayan fonksiyon '${tok.value}'.`,
            tok.pos,
            tok.value
          )
        }
        this.enterDepth(tok.pos)
        const args: AstNode[] = []
        if (this.peek().type !== "RPAREN") {
          while (true) {
            if (args.length >= FORMULA_LIMITS.maxArgs) {
              throw new FormulaError(
                "INVALID_ARGS",
                `Konum ${tok.pos + 1}: '${tok.value}' fonksiyonu çok fazla argüman içeriyor.`,
                tok.pos,
                tok.value
              )
            }
            args.push(this.parseOr())
            if (this.peek().type === "SEP") {
              this.consume()
              continue
            }
            break
          }
        }
        const close = this.peek()
        if (close.type !== "RPAREN") {
          throw new FormulaError(
            "SYNTAX",
            `Konum ${close.pos + 1}: '${tok.value}' çağrısında kapanış parantezi ')' bekleniyordu.`,
            close.pos,
            close.value
          )
        }
        this.consume()
        this.leaveDepth()
        return { kind: "call", name: tok.value, normalizedName, args, pos: tok.pos }
      }

      this.referencedVariables.add(tok.value)
      return { kind: "variable", name: tok.value, pos: tok.pos }
    }

    if (tok.type === "LPAREN") {
      this.consume()
      this.enterDepth(tok.pos)
      const inner = this.parseOr()
      const close = this.peek()
      if (close.type !== "RPAREN") {
        throw new FormulaError(
          "SYNTAX",
          `Konum ${close.pos + 1}: Kapanış parantezi ')' eksik.`,
          close.pos,
          close.value
        )
      }
      this.consume()
      this.leaveDepth()
      return inner
    }

    throw new FormulaError(
      "SYNTAX",
      `Konum ${tok.pos + 1}: Beklenmeyen simge '${tok.value || "formül sonu"}'.`,
      tok.pos,
      tok.value
    )
  }
}

function evalAst(
  node: AstNode,
  vars: Record<string, number>,
  state: { ops: number }
): number {
  state.ops++
  if (state.ops > FORMULA_LIMITS.maxOperations) {
    throw new FormulaError(
      "MAX_OPS",
      `Formül işlem sayısı sınırını (${FORMULA_LIMITS.maxOperations}) aşıyor.`,
      node.pos
    )
  }

  switch (node.kind) {
    case "number":
      return node.value

    case "variable": {
      if (!Object.prototype.hasOwnProperty.call(vars, node.name)) {
        throw new FormulaError(
          "UNKNOWN_VARIABLE",
          `Konum ${node.pos + 1}: Tanımsız değişken '${node.name}'.`,
          node.pos,
          node.name
        )
      }
      const val = vars[node.name]
      if (!Number.isFinite(val)) {
        throw new FormulaError(
          "UNSAFE_RESULT",
          `Konum ${node.pos + 1}: '${node.name}' değişkeni geçerli bir sayı değil.`,
          node.pos,
          node.name
        )
      }
      return val
    }

    case "unary": {
      const val = evalAst(node.operand, vars, state)
      if (node.op === "+") return val
      if (node.op === "-") return -val
      return val === 0 ? 1 : 0
    }

    case "binary": {
      // Kısa devre mantıksal değerlendirme
      if (node.op === "&&") {
        const l = evalAst(node.left, vars, state)
        if (l === 0) return 0
        return evalAst(node.right, vars, state) !== 0 ? 1 : 0
      }
      if (node.op === "||") {
        const l = evalAst(node.left, vars, state)
        if (l !== 0) return 1
        return evalAst(node.right, vars, state) !== 0 ? 1 : 0
      }

      const left = evalAst(node.left, vars, state)
      const right = evalAst(node.right, vars, state)

      let out: number
      switch (node.op) {
        case "+":
          out = left + right
          break
        case "-":
          out = left - right
          break
        case "*":
          out = left * right
          break
        case "/":
          if (Math.abs(right) < 1e-12) {
            throw new FormulaError(
              "DIV_ZERO",
              `Konum ${node.pos + 1}: Sıfıra bölme hatası.`,
              node.pos,
              "/"
            )
          }
          out = left / right
          break
        case "%":
          if (Math.abs(right) < 1e-12) {
            throw new FormulaError(
              "DIV_ZERO",
              `Konum ${node.pos + 1}: Sıfıra göre mod (%) alınamaz.`,
              node.pos,
              "%"
            )
          }
          out = left % right
          break
        case "^":
          out = Math.pow(left, right)
          break
        case "==":
          out = Math.abs(left - right) < 1e-9 ? 1 : 0
          break
        case "!=":
          out = Math.abs(left - right) >= 1e-9 ? 1 : 0
          break
        case "<":
          out = left < right ? 1 : 0
          break
        case "<=":
          out = left <= right + 1e-9 ? 1 : 0
          break
        case ">":
          out = left > right ? 1 : 0
          break
        case ">=":
          out = left >= right - 1e-9 ? 1 : 0
          break
        default:
          throw new FormulaError("SYNTAX", `Konum ${node.pos + 1}: Bilinmeyen operatör '${node.op}'.`, node.pos, node.op)
      }

      if (!Number.isFinite(out)) {
        throw new FormulaError(
          "UNSAFE_RESULT",
          `Konum ${node.pos + 1}: Hesaplama sonucu sonsuz veya tanımsız oldu.`,
          node.pos
        )
      }
      return out
    }

    case "call": {
      const fn = node.normalizedName
      const argCount = node.args.length

      if (fn === "EGER" || fn === "IF") {
        if (argCount !== 3) {
          throw new FormulaError(
            "INVALID_ARGS",
            `Konum ${node.pos + 1}: ${node.name} fonksiyonu tam 3 argüman bekler (koşul; doğruysa; yanlışsa).`,
            node.pos,
            node.name
          )
        }
        const cond = evalAst(node.args[0], vars, state)
        return cond !== 0
          ? evalAst(node.args[1], vars, state)
          : evalAst(node.args[2], vars, state)
      }

      if (fn === "DEGIL" || fn === "NOT") {
        if (argCount !== 1) {
          throw new FormulaError(
            "INVALID_ARGS",
            `Konum ${node.pos + 1}: ${node.name} fonksiyonu 1 argüman bekler.`,
            node.pos,
            node.name
          )
        }
        return evalAst(node.args[0], vars, state) === 0 ? 1 : 0
      }

      if (argCount === 0) {
        throw new FormulaError(
          "INVALID_ARGS",
          `Konum ${node.pos + 1}: ${node.name} fonksiyonu en az 1 argüman bekler.`,
          node.pos,
          node.name
        )
      }

      const evaluated = node.args.map((a) => evalAst(a, vars, state))

      switch (fn) {
        case "MIN":
          return Math.min(...evaluated)
        case "MAX":
          return Math.max(...evaluated)
        case "TOPLA":
        case "SUM":
          return evaluated.reduce((a, b) => a + b, 0)
        case "ORTALAMA":
        case "AVG":
          return evaluated.reduce((a, b) => a + b, 0) / evaluated.length
        case "MUTLAK":
        case "ABS":
          if (argCount !== 1) {
            throw new FormulaError("INVALID_ARGS", `Konum ${node.pos + 1}: ${node.name} 1 argüman bekler.`, node.pos, node.name)
          }
          return Math.abs(evaluated[0])
        case "TAVAN":
        case "CEIL":
          if (argCount !== 1) {
            throw new FormulaError("INVALID_ARGS", `Konum ${node.pos + 1}: ${node.name} 1 argüman bekler.`, node.pos, node.name)
          }
          return Math.ceil(evaluated[0])
        case "TABAN":
        case "FLOOR":
          if (argCount !== 1) {
            throw new FormulaError("INVALID_ARGS", `Konum ${node.pos + 1}: ${node.name} 1 argüman bekler.`, node.pos, node.name)
          }
          return Math.floor(evaluated[0])
        case "YUVARLA":
        case "ROUND": {
          if (argCount < 1 || argCount > 2) {
            throw new FormulaError("INVALID_ARGS", `Konum ${node.pos + 1}: ${node.name} 1 veya 2 argüman bekler.`, node.pos, node.name)
          }
          const digits = argCount === 2 ? Math.max(0, Math.min(8, Math.trunc(evaluated[1]))) : 0
          const factor = Math.pow(10, digits)
          const v = evaluated[0]
          const sign = v < 0 ? -1 : 1
          return (sign * Math.floor(Math.abs(v) * factor + 0.5 + 1e-9)) / factor
        }
        case "VE":
        case "AND":
          return evaluated.every((v) => v !== 0) ? 1 : 0
        case "VEYA":
        case "OR":
          return evaluated.some((v) => v !== 0) ? 1 : 0
        default:
          throw new FormulaError("UNKNOWN_FUNCTION", `Konum ${node.pos + 1}: Desteklenmeyen fonksiyon '${node.name}'.`, node.pos, node.name)
      }
    }
  }
}

export interface FormulaValidationResult {
  valid: boolean
  referencedVariables: string[]
  error: {
    code: FormulaError["code"]
    message: string
    position: number
    token?: string
  } | null
}

/**
 * Formülü ayrıştırır, güvenlik ve sözdizimi kurallarını denetler.
 * İsteğe bağlı olarak tanımlı değişken listesine göre tanımsız değişken kontrolü de yapar.
 */
export function validateFormula(
  expression: string,
  knownVariables?: Iterable<string>
): FormulaValidationResult {
  try {
    const tokens = tokenizeFormula(expression)
    const parser = new FormulaParser(tokens)
    parser.parse()
    const refs = Array.from(parser.referencedVariables)

    if (knownVariables) {
      const knownSet = new Set(knownVariables)
      for (const v of refs) {
        if (!knownSet.has(v)) {
          const idx = expression.indexOf(v)
          return {
            valid: false,
            referencedVariables: refs,
            error: {
              code: "UNKNOWN_VARIABLE",
              message: `Tanımsız değişken: '${v}'.`,
              position: idx >= 0 ? idx : 0,
              token: v,
            },
          }
        }
      }
    }

    return { valid: true, referencedVariables: refs, error: null }
  } catch (err) {
    if (err instanceof FormulaError) {
      return {
        valid: false,
        referencedVariables: [],
        error: {
          code: err.code,
          message: err.message,
          position: err.position,
          token: err.token,
        },
      }
    }
    return {
      valid: false,
      referencedVariables: [],
      error: {
        code: "SYNTAX",
        message: "Formül ayrıştırılamadı.",
        position: 0,
      },
    }
  }
}

/**
 * Formülü güvenli biçimde değerlendirir.
 */
export function evaluateFormula(
  expression: string,
  variables: Record<string, number> = {}
): { value: number; referencedVariables: string[] } {
  const tokens = tokenizeFormula(expression)
  const parser = new FormulaParser(tokens)
  const ast = parser.parse()
  const state = { ops: 0 }
  const value = evalAst(ast, variables, state)
  return {
    value,
    referencedVariables: Array.from(parser.referencedVariables),
  }
}

/**
 * Değişken tanımlamalarını (sabit + formül bazlı) döngüsel bağımlılık kontrolü ile çözer.
 * Kapsam önceliği: calculation > template > global.
 * Geçerlilik tarihi kontrolü asOfDate'e göre uygulanır.
 */
export function resolveCalcVariables(
  definitions: CalcVariableInput[],
  baseContext: Record<string, number> = {},
  asOfDate?: string
): { resolved: Record<string, number>; errors: Array<{ key: string; message: string }> } {
  const targetTime = asOfDate ? new Date(asOfDate).getTime() : Date.now()
  const scopePriority: Record<string, number> = { global: 1, template: 2, calculation: 3 }

  // Geçerli ve kapsam önceliğine göre tekilleştirilmiş değişken haritası
  const effectiveDefs = new Map<string, CalcVariableInput>()
  const sorted = [...definitions].sort(
    (a, b) => (scopePriority[a.scope ?? "global"] ?? 1) - (scopePriority[b.scope ?? "global"] ?? 1)
  )

  for (const def of sorted) {
    if (!def.key) continue
    const fromTime = def.effectiveFrom ? new Date(def.effectiveFrom).getTime() : Number.NEGATIVE_INFINITY
    const toTime = def.effectiveTo ? new Date(def.effectiveTo).getTime() : Number.POSITIVE_INFINITY
    if (Number.isFinite(fromTime) && targetTime < fromTime) continue
    if (Number.isFinite(toTime) && targetTime > toTime) continue
    effectiveDefs.set(def.key, def)
  }

  const resolved: Record<string, number> = { ...baseContext }
  const errors: Array<{ key: string; message: string }> = []
  const visitState = new Map<string, "visiting" | "done">()
  const visitStack: string[] = []

  const resolveKey = (key: string): number | undefined => {
    if (visitState.get(key) === "done") return resolved[key]
    if (visitState.get(key) === "visiting") {
      const cycleStart = visitStack.indexOf(key)
      const cyclePath = [...visitStack.slice(cycleStart), key].join(" → ")
      throw new FormulaError(
        "CIRCULAR_DEPENDENCY",
        `Döngüsel değişken bağımlılığı tespit edildi: ${cyclePath}`,
        0,
        key
      )
    }

    const def = effectiveDefs.get(key)
    if (!def) return resolved[key]

    visitState.set(key, "visiting")
    visitStack.push(key)

    try {
      if (def.valueType === "formula" && def.formulaExpression?.trim()) {
        const validation = validateFormula(def.formulaExpression)
        if (!validation.valid) {
          throw new FormulaError(
            validation.error?.code ?? "SYNTAX",
            `'${key}' değişkeni formül hatası: ${validation.error?.message}`,
            validation.error?.position ?? 0,
            key
          )
        }
        for (const dep of validation.referencedVariables) {
          if (effectiveDefs.has(dep)) {
            resolveKey(dep)
          }
        }
        const evalRes = evaluateFormula(def.formulaExpression, resolved)
        resolved[key] = evalRes.value
      } else {
        resolved[key] = Number.isFinite(def.numericValue) ? Number(def.numericValue) : 0
      }
      visitState.set(key, "done")
      return resolved[key]
    } finally {
      visitStack.pop()
    }
  }

  for (const key of effectiveDefs.keys()) {
    if (visitState.get(key) === "done") continue
    try {
      resolveKey(key)
    } catch (err) {
      visitState.set(key, "done")
      errors.push({
        key,
        message: err instanceof Error ? err.message : "Değişken çözülemedi.",
      })
    }
  }

  return { resolved, errors }
}
