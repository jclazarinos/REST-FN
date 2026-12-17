import { describe, expect, it } from 'vitest';
import css from '@/index.css?raw';

/**
 * La paleta oficial (src/index.css) cumple WCAG AA y "anular" no se confunde con nada.
 * Si alguien cambia un color, este test dice qué par se rompió. Reglas: skill /diseno-ui, sección 1.
 */

// ---------- Lectura de los tokens ----------

function tokensDe(selector: ':root' | '.dark'): Record<string, string> {
  const bloque =
    css.match(new RegExp(`${selector.replace('.', '\\.')}\\s*\\{([^}]*)\\}`))?.[1] ?? '';
  return Object.fromEntries(
    [...bloque.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1]!, m[2]!.toLowerCase()]),
  );
}

// ---------- Color: contraste WCAG y tono en oklch ----------

const lineal = (hex: string) =>
  [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [
    number,
    number,
    number,
  ];

function contraste(a: string, b: string) {
  const lum = (hex: string) => {
    const [r, g, bl] = lineal(hex);
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [claro, oscuro] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (claro + 0.05) / (oscuro + 0.05);
}

/** [luminosidad, tono en grados] en oklch. */
function oklch(hex: string): [number, number] {
  const [r, g, b] = lineal(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
}

const distanciaDeTono = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

// ---------- Pares que se leen juntos (texto / fondo) ----------

const PARES_DE_TEXTO: [texto: string, fondo: string][] = [
  ['foreground', 'background'],
  ['card-foreground', 'card'],
  ['popover-foreground', 'popover'],
  ['primary-foreground', 'primary'],
  ['secondary-foreground', 'secondary'],
  ['muted-foreground', 'background'],
  ['muted-foreground', 'muted'],
  ['muted-foreground', 'secondary'],
  ['accent-foreground', 'accent'],
  ['destructive-foreground', 'destructive'],
  ['destructive', 'card'], // texto de una alerta sobre la tarjeta
  ['exito-foreground', 'exito'],
  ['advertencia-foreground', 'advertencia'],
];

describe.each([':root', '.dark'] as const)('Paleta %s', (selector) => {
  const t = tokensDe(selector);

  it('Define_todos_los_tokens_con_un_hex', () => {
    for (const [texto, fondo] of PARES_DE_TEXTO) {
      expect(t[texto], `falta --${texto}`).toMatch(/^#[0-9a-f]{6}$/);
      expect(t[fondo], `falta --${fondo}`).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it.each(PARES_DE_TEXTO)('Texto_AA: %s sobre %s', (texto, fondo) => {
    expect(contraste(t[texto]!, t[fondo]!)).toBeGreaterThanOrEqual(4.5);
  });

  it('El_anillo_de_foco_se_ve_sobre_el_fondo (3:1, no texto)', () => {
    expect(contraste(t.ring!, t.background!)).toBeGreaterThanOrEqual(3);
  });

  it('Anular_se_distingue_del_principal (tono y luminosidad)', () => {
    const [lp, hp] = oklch(t.primary!);
    const [la, ha] = oklch(t.destructive!);
    expect(distanciaDeTono(hp, ha)).toBeGreaterThanOrEqual(90);
    expect(Math.abs(lp - la)).toBeGreaterThanOrEqual(0.15);
  });

  it('El_secundario_claro_no_se_confunde_con_anular (diferente luminosidad)', () => {
    // El vino está a ~30° del rojo: por eso el peligro va sólido y el ciruela en tono claro.
    expect(contraste(t.secondary!, t.destructive!)).toBeGreaterThanOrEqual(3);
  });
});

// ---------- Colores planos y solo por token ----------

const fuentes = import.meta.glob(
  ['/src/**/*.{ts,tsx,css}', '!/src/**/*.test.{ts,tsx}', '!/src/api/generado/**'],
  {
    query: '?raw',
    import: 'default',
    eager: true,
  },
) as Record<string, string>;

describe('Reglas de color en el código', () => {
  it('Sin_degradados', () => {
    const con = Object.keys(fuentes).filter((f) =>
      /gradient|bg-linear-|bg-radial-|bg-conic-/.test(fuentes[f]!),
    );
    expect(con).toEqual([]);
  });

  it('Los_componentes_no_escriben_colores_a_mano', () => {
    const crudo =
      /#[0-9a-f]{3,8}\b|\b(?:rgb|hsl|oklch)\(|\b(?:bg|text|border|ring|fill|stroke)-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)-\d{2,3}\b/i;
    const con = Object.keys(fuentes).filter((f) => f.endsWith('.tsx') && crudo.test(fuentes[f]!));
    expect(con).toEqual([]);
  });
});
