/**
 * Minimal reader for the JS object literals that TanStack Start (seroval) inlines in the page,
 * e.g. `pageJobs:$R[23]=[$R[24]={id:"x-..",title:"..",date_found:!0,locations_derived:$R[25]=["Paris, France"]}]`.
 * It understands: objects, arrays, strings (with JS escapes), numbers, !0/!1, null, void 0,
 * `$R[n]=` assignments (skipped) and bare `$R[n]` references (returned as null).
 * Anything else throws, so a format change fails loudly instead of producing garbage.
 */
export type SValue = string | number | boolean | null | SValue[] | { [k: string]: SValue };

export class SerovalReader {
  i = 0;
  constructor(private s: string) {}

  private ws() {
    while (this.i < this.s.length && /\s/.test(this.s[this.i])) this.i++;
  }

  private fail(msg: string): never {
    throw new Error(`seroval: ${msg} at ${this.i}: ${JSON.stringify(this.s.slice(this.i, this.i + 40))}`);
  }

  private refPrefix(): boolean {
    // $R[123]=  -> skip ; $R[123] (no '=') -> reference
    const m = /^\$R\[\d+\]/.exec(this.s.slice(this.i, this.i + 16));
    if (!m) return false;
    this.i += m[0].length;
    if (this.s[this.i] === "=") {
      this.i++;
      return false;
    }
    return true;
  }

  value(): SValue {
    this.ws();
    if (this.refPrefix()) return null;
    const c = this.s[this.i];
    if (c === "{") return this.object();
    if (c === "[") return this.array();
    if (c === '"') return this.string();
    if (this.s.startsWith("!0", this.i)) return (this.i += 2), true;
    if (this.s.startsWith("!1", this.i)) return (this.i += 2), false;
    if (this.s.startsWith("null", this.i)) return (this.i += 4), null;
    if (this.s.startsWith("void 0", this.i)) return (this.i += 6), null;
    const num = /^-?\d+(\.\d+)?(e[+-]?\d+)?/i.exec(this.s.slice(this.i, this.i + 32));
    if (num) {
      this.i += num[0].length;
      return Number(num[0]);
    }
    this.fail("unexpected token");
  }

  private string(): string {
    let j = this.i + 1;
    let out = "";
    while (j < this.s.length) {
      const c = this.s[j];
      if (c === '"') {
        this.i = j + 1;
        return out;
      }
      if (c === "\\") {
        const n = this.s[j + 1];
        if (n === "x") {
          out += String.fromCharCode(parseInt(this.s.slice(j + 2, j + 4), 16));
          j += 4;
        } else if (n === "u") {
          out += String.fromCharCode(parseInt(this.s.slice(j + 2, j + 6), 16));
          j += 6;
        } else {
          out += ({ n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", v: "\v", "0": "\0" } as Record<string, string>)[n] ?? n;
          j += 2;
        }
        continue;
      }
      out += c;
      j++;
    }
    this.fail("unterminated string");
  }

  private key(): string {
    this.ws();
    if (this.s[this.i] === '"') return this.string();
    const m = /^[A-Za-z_$][\w$]*/.exec(this.s.slice(this.i, this.i + 64));
    if (!m) this.fail("bad key");
    this.i += m[0].length;
    return m[0];
  }

  private object(): { [k: string]: SValue } {
    this.i++; // {
    const out: { [k: string]: SValue } = {};
    this.ws();
    if (this.s[this.i] === "}") return this.i++, out;
    for (;;) {
      const k = this.key();
      this.ws();
      if (this.s[this.i] !== ":") this.fail("expected ':'");
      this.i++;
      out[k] = this.value();
      this.ws();
      if (this.s[this.i] === ",") {
        this.i++;
        continue;
      }
      if (this.s[this.i] === "}") return this.i++, out;
      this.fail("expected ',' or '}'");
    }
  }

  private array(): SValue[] {
    this.i++; // [
    const out: SValue[] = [];
    this.ws();
    if (this.s[this.i] === "]") return this.i++, out;
    for (;;) {
      out.push(this.value());
      this.ws();
      if (this.s[this.i] === ",") {
        this.i++;
        continue;
      }
      if (this.s[this.i] === "]") return this.i++, out;
      this.fail("expected ',' or ']'");
    }
  }
}

/** Read the value right after `name:` (first occurrence). */
export function readAfter(src: string, name: string): SValue | undefined {
  const i = src.indexOf(`${name}:`);
  if (i < 0) return undefined;
  const r = new SerovalReader(src);
  r.i = i + name.length + 1;
  return r.value();
}
