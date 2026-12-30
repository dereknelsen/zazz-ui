"use strict";

/**
 * @fileoverview Color math for `<ui-color-picker>`.
 * @description Pure functions: OKLCH to linear sRGB and Display P3 (and back from sRGB), HSL,
 * HSV, hex, gamut mapping, and painting the picker's area. The browser reads colors: the picker
 * resolves any CSS color to `oklch()` with relative color syntax and hands it to `readOklch`.
 */

/** What a color's three channels mean. */
type ColorSpace = "oklch" | "hsl" | "hsv" | "srgb";
/** How a color is written. */
type ColorFormat = "oklch" | "hsl" | "srgb" | "hex";
/** Which colors are allowed. */
type ColorGamut = "srgb" | "p3" | "none";
type Triple = [number, number, number];

/** A color as numbers. */
interface Color {
  space: ColorSpace;
  /**
   * `oklch`: lightness 0 to 1, chroma, hue. `hsl`: hue, saturation, lightness. `hsv`: hue,
   * saturation, brightness. `srgb`: red, green, blue, 0 to 255. Percentages are 0 to 100.
   */
  channels: Triple;
  /** 0 to 1. */
  alpha: number;
}

/** What `paintArea` draws. */
interface AreaOptions {
  space: ColorSpace;
  /** Index of the channel that grows from left to right. */
  x: number;
  /** Index of the channel that grows from bottom to top. */
  y: number;
  /** Gives the third channel. */
  color: Color;
  /** Pixels outside it stay clear. */
  gamut: ColorGamut;
  /** The color space of the pixels. */
  output: "srgb" | "p3";
}

/** The largest value of each channel; every one starts at 0. */
const CHANNEL_MAX: Record<ColorSpace, Triple> = {
  oklch: [1, 0.4, 360],
  hsl: [360, 100, 100],
  hsv: [360, 100, 100],
  srgb: [255, 255, 255],
};

/** Linear channels this far outside 0 to 1 still count as inside: 4 decimals of OKLCH are no closer. */
const TOLERANCE = 5e-4;
/** Painting takes no such liberty, or black grows a bump at the bottom of the area. */
const PAINT_MAX = 1 + 1e-6;
/** Less chroma than this is the browser's rounding, not a color. */
const GRAY = 5e-4;

const RADIANS = Math.PI / 180;

/** Cone response (LMS) to linear sRGB and linear Display P3, row by row. */
const FROM_LMS = {
  srgb: [
    4.0767416621, -3.3077115913, 0.2309699292, -1.2684380046, 2.6097574011, -0.3413193965,
    -0.0041960863, -0.7034186147, 1.707614701,
  ],
  p3: [
    3.1277689871, -2.2571357961, 0.129366809, -1.0910090476, 2.4133317584, -0.3223227108,
    -0.0260108131, -0.5080413257, 1.5340521389,
  ],
};

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const turn = (hue: number) => ((hue % 360) + 360) % 360;

/** The sRGB and P3 transfer curve, linear to encoded. */
const encode = (value: number) =>
  value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;
const decode = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;

// --- OKLCH ---

/** OKLCH to linear light in one gamut's primaries. Out of the gamut, a channel leaves 0 to 1. */
function toLinear([L, C, h]: Triple, m: number[]): Triple {
  const a = C * Math.cos(h * RADIANS);
  const b = C * Math.sin(h * RADIANS);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const n = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    m[0]! * l + m[1]! * n + m[2]! * s,
    m[3]! * l + m[4]! * n + m[5]! * s,
    m[6]! * l + m[7]! * n + m[8]! * s,
  ];
}

/** Encoded sRGB, 0 to 1, to OKLCH. A gray gets hue 0. */
function rgbToOklch(rgb: Triple): Triple {
  const [r, g, b] = rgb.map(decode) as Triple;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const C = Math.hypot(A, B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    C < GRAY ? 0 : C,
    C < GRAY ? 0 : turn(Math.atan2(B, A) / RADIANS),
  ];
}

// --- HSL and HSV ---

/** One channel of a pure hue, 0 to 1: `offset` is 5 for red, 3 for green, 1 for blue. */
const hueRamp = (hue: number, offset: number) => {
  const k = (offset + hue / 60) % 6;
  return clamp(Math.min(k, 4 - k), 0, 1);
};

/** HSL or HSV to encoded sRGB, 0 to 1. */
function hueToRgb(space: "hsl" | "hsv", [h, s, top]: Triple): Triple {
  const hue = turn(h);
  const S = s / 100;
  // both are a pure hue, mixed toward white, then black
  let value = top / 100;
  let depth = S;
  if (space === "hsl") {
    const reach = S * Math.min(value, 1 - value);
    value += reach;
    depth = value === 0 ? 0 : (2 * reach) / value;
  }
  // a ramp of 1 takes the channel all the way down
  return [
    value * (1 - depth * hueRamp(hue, 5)),
    value * (1 - depth * hueRamp(hue, 3)),
    value * (1 - depth * hueRamp(hue, 1)),
  ];
}

/** Encoded sRGB, 0 to 1, to HSL or HSV. A gray gets hue 0, and black and white saturation 0. */
function rgbToHue(space: "hsl" | "hsv", [r, g, b]: Triple): Triple {
  const high = Math.max(r, g, b);
  const low = Math.min(r, g, b);
  const range = high - low;
  let hue = 0;
  if (range > 1e-6) {
    if (high === r) hue = (g - b) / range;
    else if (high === g) hue = (b - r) / range + 2;
    else hue = (r - g) / range + 4;
  }
  hue = turn(hue * 60);
  if (space === "hsv") return [hue, high > 1e-6 ? (range / high) * 100 : 0, high * 100];
  const light = (high + low) / 2;
  const room = Math.min(light, 1 - light);
  return [hue, room > 1e-6 ? (range / 2 / room) * 100 : 0, light * 100];
}

// --- Public functions ---

/**
 * @description The exact color behind one that a browser converted. Chromium's OKLCH is off in the
 * fourth decimal (white is 0.999994), so a color that is this close to whole sRGB bytes is them.
 *
 * @param color - In OKLCH, as the browser gave it.
 * @returns The same object when it isn't close to one.
 */
function snapToBytes(color: Color): Color {
  if (!inGamut(color, "srgb")) return color;
  const [L, C, h] = color.channels;
  const exact = rgbToOklch(toRgb(color).map((v) => Math.round(v * 255) / 255) as Triple);
  const across = Math.hypot(
    C * Math.cos(h * RADIANS) - exact[1] * Math.cos(exact[2] * RADIANS),
    C * Math.sin(h * RADIANS) - exact[1] * Math.sin(exact[2] * RADIANS),
  );
  return Math.abs(L - exact[0]) < 1e-4 && across < 1e-4 ? { ...color, channels: exact } : color;
}

/** A color as encoded sRGB, 0 to 1. One outside sRGB is clipped, so map it with `toGamut` first. */
function toRgb({ space, channels }: Color): Triple {
  if (space === "oklch") {
    return toLinear(channels, FROM_LMS.srgb).map((v) => encode(clamp(v, 0, 1))) as Triple;
  }
  if (space === "srgb") return channels.map((v) => clamp(v / 255, 0, 1)) as Triple;
  return hueToRgb(space, channels);
}

/**
 * @description Reads a color that the browser has written as `oklch()`. `none` is 0, and so is the
 * tiny chroma a browser gives a gray.
 *
 * @param computed - A computed value.
 * @returns The color, or null for anything that isn't `oklch()` with plain numbers.
 * @example
 * readOklch("oklch(0.62 0.19 259 / 0.5)"); // { space: "oklch", channels: [0.62, 0.19, 259], alpha: 0.5 }
 */
function readOklch(computed: string): Color | null {
  const number = String.raw`(none|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)`;
  const match = new RegExp(
    String.raw`^\s*oklch\(\s*${number}\s+${number}\s+${number}(?:deg)?\s*(?:/\s*${number}\s*)?\)\s*$`,
    "i",
  ).exec(computed);
  if (!match) return null;
  const read = (text: string | undefined, missing: number) =>
    text === undefined ? missing : Number(text) || 0;
  const chroma = Math.max(0, read(match[2], 0));
  return {
    space: "oklch",
    channels: [clamp(read(match[1], 0), 0, 1), chroma < GRAY ? 0 : chroma, turn(read(match[3], 0))],
    alpha: clamp(read(match[4], 1), 0, 1),
  };
}

/**
 * @description The same color in another space. HSL, HSV, and sRGB end at the sRGB gamut, so map a
 * wider color with `toGamut` first.
 *
 * @param color - The color.
 * @param space - The space to express it in.
 * @returns A new color. A hue or saturation the color doesn't have is 0.
 */
function convertColor(color: Color, space: ColorSpace): Color {
  if (color.space === space) return { ...color, channels: [...color.channels] };
  const rgb = toRgb(color);
  let channels: Triple;
  if (space === "oklch") channels = rgbToOklch(rgb);
  else if (space === "srgb") channels = rgb.map((v) => v * 255) as Triple;
  else channels = rgbToHue(space, rgb);
  return { space, channels, alpha: color.alpha };
}

/**
 * @description Whether a gamut holds a color, within what four decimals of OKLCH can tell.
 *
 * @param color - The color.
 * @param gamut - The gamut; `none` holds everything.
 */
function inGamut(color: Color, gamut: ColorGamut): boolean {
  if (gamut === "none" || color.space !== "oklch") return true;
  // the same slip in a dark color moves linear light less, so black has no room for chroma
  const below = -TOLERANCE * color.channels[0] ** 2;
  return toLinear(color.channels, FROM_LMS[gamut]).every(
    (value) => value >= below && value <= 1 + TOLERANCE,
  );
}

/**
 * @description The closest color inside a gamut: less chroma, and the same lightness and hue.
 *
 * @param color - The color.
 * @param gamut - The gamut to fit.
 * @returns The same object when it already fits.
 */
function toGamut(color: Color, gamut: ColorGamut): Color {
  if (inGamut(color, gamut)) return color;
  const [lightness, chroma, hue] = color.channels;
  const at = (c: number): Color => ({ ...color, channels: [lightness, c, hue] });
  let low = 0;
  let high = chroma;
  for (let step = 0; step < 20; step += 1) {
    const middle = (low + high) / 2;
    if (inGamut(at(middle), gamut)) low = middle;
    else high = middle;
  }
  // down to the decimals that are written, so the text is inside too
  const most = Math.floor(low * 1e4) / 1e4;
  return at(most < GRAY ? 0 : most);
}

/** A number as short as it can be at this many decimals. */
const trim = (value: number, decimals: number) => String(Number(value.toFixed(decimals)));

/** A hue at two decimals, where 359.999 is 0. */
const trimHue = (hue: number) => trim(Number(turn(hue).toFixed(2)) % 360, 2);

/**
 * @description Writes a color as CSS. Alpha is left out when it is 1.
 *
 * @param color - The color. One outside sRGB is clipped in every format but `oklch`.
 * @param format - The format.
 * @example
 * formatColor({ space: "srgb", channels: [14, 165, 233], alpha: 1 }, "hex"); // "#0ea5e9"
 */
function formatColor(color: Color, format: ColorFormat): string {
  const alpha = clamp(color.alpha, 0, 1);
  if (format === "hex") {
    const bytes = toRgb(color);
    const digits = [...bytes, ...(Math.round(alpha * 255) < 255 ? [alpha] : [])];
    return `#${digits
      .map((v) =>
        Math.round(v * 255)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")}`;
  }
  const { channels } = convertColor(color, format);
  const after = Number(alpha.toFixed(3)) < 1 ? ` / ${trim(alpha, 3)}` : "";
  if (format === "srgb") return `rgb(${channels.map(Math.round).join(" ")}${after})`;
  if (format === "hsl") {
    return `hsl(${trimHue(channels[0])} ${trim(channels[1], 2)}% ${trim(channels[2], 2)}%${after})`;
  }
  const [lightness, chroma, hue] = channels;
  return `oklch(${trim(lightness, 4)} ${trim(chroma, 4)} ${trimHue(hue)}${after})`;
}

let gammaTable: Uint8ClampedArray | undefined;

/** Encoded bytes for 4,097 linear steps: `**` is too slow for every pixel. */
function gamma(): Uint8ClampedArray {
  gammaTable ??= Uint8ClampedArray.from({ length: 4097 }, (_, i) => encode(i / 4096) * 255);
  return gammaTable;
}

/**
 * @description Paints two channels of a space, one across and one up, into RGBA pixels. The edge
 * pixels are the ends of each channel. A pixel outside the gamut is left as it was: clear, in a new
 * `ImageData`.
 *
 * @param pixels - `ImageData.data`, `width * height * 4` bytes.
 * @param width - In pixels.
 * @param height - In pixels.
 * @param options - The channels, the color that gives the third one, and the gamut.
 */
function paintArea(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  { space, x, y, color, gamut, output }: AreaOptions,
): void {
  const max = CHANNEL_MAX[space];
  const across = Float64Array.from(
    { length: width },
    (_, i) => (i / Math.max(1, width - 1)) * max[x]!,
  );
  const up = (row: number) => (1 - row / Math.max(1, height - 1)) * max[y]!;
  const at: Triple = [...color.channels];
  let p = 0;

  if (space !== "oklch") {
    for (let row = 0; row < height; row += 1) {
      at[y] = up(row);
      for (let column = 0; column < width; column += 1, p += 4) {
        at[x] = across[column]!;
        const rgb = space === "srgb" ? at : hueToRgb(space, at);
        const scale = space === "srgb" ? 1 : 255;
        pixels[p] = rgb[0] * scale;
        pixels[p + 1] = rgb[1] * scale;
        pixels[p + 2] = rgb[2] * scale;
        pixels[p + 3] = 255;
      }
    }
    return;
  }

  const table = gamma();
  const byte = (v: number) => table[v <= 0 ? 0 : v >= 1 ? 4096 : (v * 4096 + 0.5) | 0]!;
  const edge = gamut === "none" ? null : FROM_LMS[gamut];
  const out = FROM_LMS[output];
  const cosines = across.map((hue) => Math.cos(hue * RADIANS));
  const sines = across.map((hue) => Math.sin(hue * RADIANS));
  for (let row = 0; row < height; row += 1) {
    at[y] = up(row);
    let cos = Math.cos(at[2] * RADIANS);
    let sin = Math.sin(at[2] * RADIANS);
    for (let column = 0; column < width; column += 1, p += 4) {
      at[x] = across[column]!;
      if (x === 2) {
        cos = cosines[column]!;
        sin = sines[column]!;
      }
      const L = at[0];
      const a = at[1] * cos;
      const b = at[1] * sin;
      const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
      const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
      const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
      if (edge) {
        const r = edge[0]! * l + edge[1]! * m + edge[2]! * s;
        if (r < 0 || r > PAINT_MAX) continue;
        const g = edge[3]! * l + edge[4]! * m + edge[5]! * s;
        if (g < 0 || g > PAINT_MAX) continue;
        const v = edge[6]! * l + edge[7]! * m + edge[8]! * s;
        if (v < 0 || v > PAINT_MAX) continue;
      }
      pixels[p] = byte(out[0]! * l + out[1]! * m + out[2]! * s);
      pixels[p + 1] = byte(out[3]! * l + out[4]! * m + out[5]! * s);
      pixels[p + 2] = byte(out[6]! * l + out[7]! * m + out[8]! * s);
      pixels[p + 3] = 255;
    }
  }
}

export {
  CHANNEL_MAX,
  convertColor,
  formatColor,
  inGamut,
  paintArea,
  readOklch,
  snapToBytes,
  toGamut,
};
export type { AreaOptions, Color, ColorFormat, ColorGamut, ColorSpace };
