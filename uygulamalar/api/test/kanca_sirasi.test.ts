import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseAst } from 'rolldown/parseAst';
import { describe, expect, it } from 'vitest';

/**
 * T3-001 (29.12.2026): React kanca sırası. Bileşende erken dönüşten ("if (…) return …") sonra kanca (useX) çağrılırsa ekran beyaz kalır (firma portalı).
 * eslint-plugin-react-hooks kurulu değildir.
 * KNC-2 (31.12.2026): önceki satır tabanlı denetim, bileşen gövdesinde sütun 0'da "}" ile başlayan bir satır görünce bileşenin bittiğini sanıyordu; Dosya ekranındaki
 * (DosyaEkrani) erken dönüşten sonraki useState kaçtı ve her dosya açılışı beyaz ekranla çöktü ("Rendered more hooks than during the previous render").
 * Denetim artık sözdizimi ağacıyla yapılır (rolldown/oxc ayrıştırıcısı; JSX metnindeki kesme işareti ve iç içe süslü parantez denetimi şaşırtmaz):
 * büyük harfle başlayan her bileşen (function, const ok fonksiyonu, memo/forwardRef sarmalı) ve useX adlı her özel kancanın gövdesinde, ilk üst düzey
 * "if (…) return" (ya da dönüş içeren if bloğu) deyiminden sonraki deyimlerde useX çağrısı ihlaldir. İç içe fonksiyon gövdeleri (olay işleyicisi, useEffect
 * geri çağrısı, alt bileşen) sayılmaz; alt bileşen kendi başına denetlenir. En iyi çaba bir denetimdir: koşul içindeki kanca ve döngüdeki kanca kapsam dışıdır.
 */
type Dugum = { type: string; start: number; [k: string]: unknown };
const dugumMu = (x: unknown): x is Dugum => Boolean(x) && typeof x === 'object' && typeof (x as Dugum).type === 'string';
const FONKSIYON = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);
const KANCA = /^use([A-Z]\w*)?$/;
const BILESEN = /^[A-Z]\w*$/;

function cocuklar(d: Dugum): Dugum[] {
  const l: Dugum[] = [];
  for (const [k, v] of Object.entries(d)) {
    if (k === 'type' || k === 'start' || k === 'end') continue;
    if (Array.isArray(v)) { for (const x of v) if (dugumMu(x)) l.push(x); } else if (dugumMu(v)) l.push(v);
  }
  return l;
}
/** Deyimdeki kanca çağrıları (iç içe fonksiyonlara girmeden): [ad, konum]. */
function kancalar(d: Dugum, l: [string, number][] = []): [string, number][] {
  if (FONKSIYON.has(d.type)) return l;
  if (d.type === 'CallExpression') {
    const c = d.callee as Dugum;
    const ad = c.type === 'Identifier' ? String(c.name) : c.type === 'MemberExpression' && (c.property as Dugum)?.type === 'Identifier' ? String((c.property as Dugum).name) : '';
    if (KANCA.test(ad)) l.push([ad, d.start]);
  }
  for (const x of cocuklar(d)) kancalar(x, l);
  return l;
}
/** if deyimi bileşenden döner mi (doğrudan return ya da bloğunun üst düzeyinde return). */
const donusluIf = (s: Dugum) => s.type === 'IfStatement' && [s.consequent, s.alternate].some((x) => dugumMu(x) && (x.type === 'ReturnStatement' || (x.type === 'BlockStatement' && (x.body as Dugum[]).some((y) => y.type === 'ReturnStatement'))));

export function kancaSirasiIhlalleri(kaynak: string, dosya: string): string[] {
  const ihlal: string[] = [];
  const satir = (n: number) => kaynak.slice(0, n).split('\n').length;
  const denetle = (ad: string, f: Dugum) => {
    const govde = f.body as Dugum | undefined;
    if (!govde || govde.type !== 'BlockStatement') return;
    let donus = -1;
    for (const s of govde.body as Dugum[]) {
      if (donus >= 0) for (const [k, n] of kancalar(s)) ihlal.push(`${dosya}:${satir(n)} ${ad} · ${k} (erken dönüş: satır ${donus})`);
      if (donus < 0 && donusluIf(s)) donus = satir(s.start);
    }
  };
  const gez = (d: Dugum) => {
    if (d.type === 'FunctionDeclaration' && dugumMu(d.id) && (BILESEN.test(String(d.id.name)) || KANCA.test(String(d.id.name)))) denetle(String(d.id.name), d);
    if (d.type === 'VariableDeclarator' && dugumMu(d.id) && d.id.type === 'Identifier' && (BILESEN.test(String(d.id.name)) || KANCA.test(String(d.id.name))) && dugumMu(d.init)) {
      const i = d.init;
      const f = FONKSIYON.has(i.type) ? i : i.type === 'CallExpression' ? (i.arguments as Dugum[]).find((x) => FONKSIYON.has(x.type)) : undefined; // memo(...), forwardRef(...)
      if (f) denetle(String(d.id.name), f);
    }
    for (const x of cocuklar(d)) gez(x);
  };
  gez(parseAst(kaynak, { lang: dosya.endsWith('.tsx') ? 'tsx' : 'ts' }) as unknown as Dugum);
  return ihlal;
}

describe('kanca sırası (rules-of-hooks, T3-001, KNC-2)', () => {
  it('denetim, sütun 0 kapanışı, JSX kesme işareti ve iç içe fonksiyonla şaşırmaz; erken dönüşten sonraki kancayı yakalar', () => {
    const ornek = [
      'export function A({ d }: { d?: string }) {',
      '  const [x, setX] = useState(0);',
      '  const m = `',
      '}`;',
      '  useEffect(() => { const y = useRef(0); }, []);',
      "  if (!d) return <p>LGM'nin {'{'}kaydı</p>;",
      '  const t = () => useMemo(() => 1, []);',
      '  const [h] = useState<Record<string, string>>({});',
      '  const r = React.useRef(null);',
      '  return <B />;',
      '}',
      'const B = memo(() => { if (Math.random()) { return null; } const c = useContext(K); return <i>{c}</i>; });',
      'function useOzel(a: boolean) { if (!a) return 0; return useCallback(() => a, [a]); }',
      'function kucuk() { if (1) return; useState(1); }',
    ].join('\n');
    expect(kancaSirasiIhlalleri(ornek, 'Ornek.tsx')).toEqual([
      'Ornek.tsx:8 A · useState (erken dönüş: satır 6)',
      'Ornek.tsx:9 A · useRef (erken dönüş: satır 6)',
      'Ornek.tsx:12 B · useContext (erken dönüş: satır 12)',
      'Ornek.tsx:13 useOzel · useCallback (erken dönüş: satır 13)',
    ]);
  });

  it('hiçbir bileşende ve özel kancada erken dönüşten sonra kanca çağrılmaz', () => {
    const k = join(import.meta.dirname, '..', '..', 'web', 'src');
    const ihlal: string[] = [];
    for (const f of readdirSync(k).filter((x) => /\.tsx?$/.test(x) && !x.endsWith('.d.ts'))) ihlal.push(...kancaSirasiIhlalleri(readFileSync(join(k, f), 'utf8').replace(/\r\n/g, '\n'), f));
    expect(ihlal).toEqual([]);
  });
});
