import { describe, expect, it } from "vite-plus/test";
import {
  convertColor,
  formatColor,
  inGamut,
  paintArea,
  readOklch,
  snapToBytes,
  toGamut,
  type Color,
  type ColorSpace,
} from "./color.ts";

const color = (space: ColorSpace, channels: Color["channels"], alpha = 1): Color => ({
  space,
  channels,
  alpha,
});
const bytes = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));

describe("toGamut at white and black", () => {
  it("has no chroma left", () => {
    for (const lightness of [0, 1]) {
      const { channels } = toGamut(color("oklch", [lightness, 0.2, 40]), "p3");
      expect(channels).toEqual([lightness, 0, 40]);
    }
  });
});

describe("snapToBytes", () => {
  it("finds the sRGB bytes behind what Chromium and WebKit convert", () => {
    for (const [hex, L, C, h] of [
      ["#0ea5e9", 0.684673, 0.147842, 237.329],
      ["#0ea5e9", 0.684687, 0.147869, 237.32251],
      ["#663399", 0.440263, 0.160296, 303.381],
      ["#ffffff", 0.999994, 0, 0],
      ["#808080", 0.599867, 0, 0],
    ] as const) {
      const snapped = snapToBytes(color("oklch", [L, C, h]));
      const rgb = bytes(hex);
      convertColor(snapped, "srgb").channels.forEach((v, i) => expect(v).toBeCloseTo(rgb[i]!, 3));
    }
  });

  it("leaves a color that isn't one of them", () => {
    const between = color("oklch", [0.6847, 0.1484, 237.3]);
    expect(snapToBytes(between)).toBe(between);
    const wide = color("oklch", [0.7, 0.3, 150]);
    expect(snapToBytes(wide)).toBe(wide);
  });
});

describe("readOklch", () => {
  it("reads numbers, exponents, none, and alpha", () => {
    expect(readOklch("oklch(0.62 0.19 259)")).toEqual(color("oklch", [0.62, 0.19, 259]));
    expect(readOklch("oklch(0.62 0.19 259 / 0.5)")?.alpha).toBe(0.5);
    expect(readOklch("oklch(5e-1 1e-1 -10deg / none)")).toEqual(color("oklch", [0.5, 0.1, 350], 0));
    expect(readOklch("oklch(0.5 none none)")).toEqual(color("oklch", [0.5, 0, 0]));
  });

  it("drops a browser's rounding on a gray", () => {
    expect(readOklch("oklch(0.6 0.00003 90)")).toEqual(color("oklch", [0.6, 0, 90]));
  });

  it("returns null for anything else", () => {
    for (const text of [
      "",
      "red",
      "rgb(1 2 3)",
      "oklch(0.5 0.1)",
      "oklch(from red l c h)",
      "oklch(50% 0.1 20)",
      "x oklch(1 0 0)",
    ]) {
      expect(readOklch(text), text).toBeNull();
    }
  });
});

describe("formatColor", () => {
  const sky = color("srgb", [14, 165, 233]);

  it("writes every format", () => {
    expect(formatColor(sky, "hex")).toBe("#0ea5e9");
    expect(formatColor(sky, "srgb")).toBe("rgb(14 165 233)");
    expect(formatColor(sky, "hsl")).toBe("hsl(198.63 88.66% 48.43%)");
    expect(formatColor(sky, "oklch")).toBe("oklch(0.6847 0.1479 237.32)");
  });

  it("trims zeros and never writes a hue of 360", () => {
    expect(formatColor(color("oklch", [0.6, 0.2, 359.999]), "oklch")).toBe("oklch(0.6 0.2 0)");
    expect(formatColor(color("hsl", [120, 50, 50]), "hsl")).toBe("hsl(120 50% 50%)");
  });

  it("adds alpha only below 1", () => {
    expect(formatColor({ ...sky, alpha: 0.5 }, "hex")).toBe("#0ea5e980");
    expect(formatColor({ ...sky, alpha: 0.5 }, "srgb")).toBe("rgb(14 165 233 / 0.5)");
    expect(formatColor({ ...sky, alpha: 0 }, "oklch")).toBe("oklch(0.6847 0.1479 237.32 / 0)");
    expect(formatColor({ ...sky, alpha: 0.9999 }, "hsl")).not.toContain("/");
    expect(formatColor({ ...sky, alpha: 0.9999 }, "hex")).toBe("#0ea5e9");
  });

  it("keeps every primary and secondary exact through OKLCH text", () => {
    for (const hex of [
      "#000000",
      "#ffffff",
      "#ff0000",
      "#00ff00",
      "#0000ff",
      "#ffff00",
      "#00ffff",
      "#ff00ff",
    ]) {
      const text = formatColor(color("srgb", bytes(hex) as Color["channels"]), "oklch");
      expect(formatColor(toGamut(readOklch(text)!, "srgb"), "hex"), text).toBe(hex);
    }
  });
});

describe("conversion", () => {
  it("survives four decimals of OKLCH within 1 of 255 on every face of the sRGB cube", () => {
    let worst = 0;
    for (const face of [0, 255]) {
      for (let u = 0; u < 256; u += 5) {
        for (let v = 0; v < 256; v += 5) {
          for (const rgb of [
            [face, u, v],
            [u, face, v],
            [u, v, face],
          ] as const) {
            const text = formatColor(color("srgb", [...rgb]), "oklch");
            const back = convertColor(toGamut(readOklch(text)!, "srgb"), "srgb").channels;
            worst = Math.max(worst, ...back.map((n, i) => Math.abs(Math.round(n) - rgb[i]!)));
          }
        }
      }
    }
    expect(worst).toBeLessThanOrEqual(1);
  });

  it("goes to HSL and HSV and back without a change", () => {
    for (const space of ["hsl", "hsv"] as const) {
      for (let i = 0; i < 4096; i += 7) {
        const rgb = [i & 15, (i >> 4) & 15, (i >> 8) & 15].map((n) => n * 17) as Color["channels"];
        const back = convertColor(convertColor(color("srgb", rgb), space), "srgb").channels;
        expect(back.map(Math.round), `${space} ${rgb.join()}`).toEqual(rgb);
      }
    }
  });

  it("gives known HSL and HSV values, and 0 for what a gray doesn't have", () => {
    expect(convertColor(color("srgb", [255, 0, 0]), "hsv").channels).toEqual([0, 100, 100]);
    expect(convertColor(color("srgb", [0, 0, 128]), "hsl").channels[0]).toBe(240);
    for (const space of ["hsl", "hsv", "oklch"] as const) {
      const gray = convertColor(color("srgb", [128, 128, 128]), space).channels;
      expect(gray[space === "oklch" ? 2 : 0]).toBe(0);
      expect(gray[1]).toBe(0);
    }
    expect(convertColor(color("srgb", [255, 255, 255]), "hsl").channels).toEqual([0, 0, 100]);
  });
});

describe("toGamut", () => {
  it("lowers chroma only, to a color that is inside", () => {
    for (const gamut of ["srgb", "p3"] as const) {
      for (let hue = 0; hue < 360; hue += 13) {
        for (let L = 0; L <= 1; L += 0.05) {
          const wide = color("oklch", [L, 0.4, hue]);
          const fit = toGamut(wide, gamut);
          expect(inGamut(fit, gamut), `${gamut} ${L} ${hue}`).toBe(true);
          expect(fit.channels[0]).toBe(L);
          expect(fit.channels[2]).toBe(hue);
          expect(fit.channels[1]).toBeLessThan(0.4);
          // and no lower than it has to be
          const more = color("oklch", [L, fit.channels[1] + 2e-4, hue]);
          expect(inGamut(more, gamut), `${gamut} ${L} ${hue}`).toBe(false);
        }
      }
    }
  });

  it("leaves a color that fits alone, and holds more in P3", () => {
    const green = color("oklch", [0.8488, 0.3685, 145.65]);
    expect(toGamut(green, "none")).toBe(green);
    expect(toGamut(green, "p3")).toBe(green);
    expect(toGamut(green, "srgb").channels[1]).toBeLessThan(0.3);
    const hsl = color("hsl", [10, 20, 30]);
    expect(toGamut(hsl, "srgb")).toBe(hsl);
  });
});

describe("paintArea", () => {
  const width = 81;
  const height = 51;
  const paint = (options: Partial<Parameters<typeof paintArea>[3]>) => {
    const pixels = new Uint8ClampedArray(width * height * 4);
    paintArea(pixels, width, height, {
      space: "oklch",
      x: 1,
      y: 0,
      color: color("oklch", [0.5, 0.1, 259]),
      gamut: "srgb",
      output: "srgb",
      ...options,
    });
    return (column: number, row: number) => [
      ...pixels.subarray((row * width + column) * 4, (row * width + column) * 4 + 4),
    ];
  };

  it("draws the color under each pixel, and leaves the rest clear", () => {
    const at = paint({});
    let clear = 0;
    for (let row = 0; row < height; row += 1) {
      for (let column = 0; column < width; column += 1) {
        const channels: Color["channels"] = [
          1 - row / (height - 1),
          (column / (width - 1)) * 0.4,
          259,
        ];
        const pixel = at(column, row);
        if (pixel[3] === 0) {
          clear += 1;
          continue;
        }
        const wanted = convertColor(color("oklch", channels), "srgb").channels;
        for (const i of [0, 1, 2]) {
          expect(Math.abs(pixel[i]! - wanted[i]!), `${column} ${row}`).toBeLessThan(2.5);
        }
        expect(inGamut(color("oklch", channels), "srgb"), `${column} ${row}`).toBe(true);
      }
    }
    expect(clear).toBeGreaterThan(width * height * 0.4);
  });

  it("paints nothing but black in the bottom row, at every hue", () => {
    for (let hue = 0; hue < 360; hue += 10) {
      const at = paint({ color: color("oklch", [0.5, 0.1, hue]) });
      for (let column = 0; column < width; column += 1) {
        const [r, g, b] = at(column, height - 1);
        expect([r, g, b], `${hue} ${column}`).toEqual([0, 0, 0]);
      }
      expect(at(0, 0)).toEqual([255, 255, 255, 255]);
    }
  });

  it("reaches further in P3, and everywhere with no gamut", () => {
    const count = (options: Partial<Parameters<typeof paintArea>[3]>) => {
      const at = paint(options);
      let filled = 0;
      for (let row = 0; row < height; row += 1) {
        for (let column = 0; column < width; column += 1) filled += at(column, row)[3]! ? 1 : 0;
      }
      return filled;
    };
    expect(count({ gamut: "p3", output: "p3" })).toBeGreaterThan(count({}));
    expect(count({ gamut: "none" })).toBe(width * height);
  });

  it("paints any pair of channels in every space, hue included", () => {
    for (const space of ["oklch", "hsl", "hsv", "srgb"] as const) {
      const start = convertColor(color("srgb", [200, 80, 40]), space);
      for (const [x, y] of [
        [0, 1],
        [1, 2],
        [2, 0],
      ] as const) {
        const at = paint({ space, x, y, color: start, gamut: "none" });
        const [column, row] = [20, 10];
        const max = { oklch: [1, 0.4, 360], hsl: [360, 100, 100], hsv: [360, 100, 100] };
        const top = space === "srgb" ? [255, 255, 255] : max[space];
        const channels = [...start.channels] as Color["channels"];
        channels[x] = (column / (width - 1)) * top[x]!;
        channels[y] = (1 - row / (height - 1)) * top[y]!;
        const wanted = convertColor(color(space, channels), "srgb").channels;
        for (const i of [0, 1, 2]) {
          expect(Math.abs(at(column, row)[i]! - wanted[i]!), `${space} ${x} ${y}`).toBeLessThan(
            2.5,
          );
        }
      }
    }
  });
});
