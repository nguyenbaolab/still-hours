import { afterEach, describe, expect, it, vi } from "vitest";
import { BATTLE_LAYOUT } from "../data/battle-layout";
import { DISASSEMBLY_LAYOUT } from "../data/disassembly-feel";
import { DIALOGUE_FEEL } from "../data/flow-feel";
import { LAG_CLOCK_FEEL } from "../data/rhythm-feel";
import { DRAW_FEEL } from "../data/sketch-feel";
import { GAME_HEIGHT, GAME_WIDTH, GUIDE_SLOT } from "./config";
import { canvasCssSize, pixelArtScale, Renderer } from "./renderer";

function overlaps(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

describe("pixelArtScale", () => {
  it.each([
    [1280, 720, 2],
    [1920, 1080, 3],
    [2560, 1440, 4],
    [3840, 2160, 6],
  ])("cửa sổ %d×%d pixel thiết bị → hệ số %d", (width, height, scale) => {
    expect(pixelArtScale(width, height)).toBe(scale);
  });

  it("đúng bằng độ phân giải logic thì hệ số 1", () => {
    expect(pixelArtScale(640, 360)).toBe(1);
  });

  it("cửa sổ nhỏ hơn độ phân giải logic thì thu nhỏ lẻ", () => {
    expect(pixelArtScale(320, 180)).toBe(0.5);
  });

  it("chưa đủ bội số tiếp theo thì giữ bội số thấp hơn", () => {
    expect(pixelArtScale(1919, 1079)).toBe(2);
  });
});

describe("canvasCssSize", () => {
  it("khung ngang giữ hệ số nguyên", () => {
    expect(canvasCssSize(1920, 1080, 1)).toEqual({ scale: 3, width: 1920, height: 1080 });
    expect(canvasCssSize(1919, 1079, 1).scale).toBe(2);
  });

  it("GUIDE_SLOT là 76×76 ở góc trên-trái và không đè HUD", () => {
    expect(GUIDE_SLOT).toEqual({ x: 0, y: 0, w: 76, h: 76 });
    expect(GUIDE_SLOT.x + GUIDE_SLOT.w).toBeLessThanOrEqual(GAME_WIDTH);
    expect(GUIDE_SLOT.y + GUIDE_SLOT.h).toBeLessThanOrEqual(GAME_HEIGHT);

    const { arena, borderThickness, hpBar } = BATTLE_LAYOUT;
    const frame = {
      x: arena.x - borderThickness,
      y: arena.y - borderThickness,
      w: arena.w + borderThickness * 2,
      h: arena.h + borderThickness * 2,
    };
    const hp = {
      x: arena.x,
      y: arena.y + arena.h + borderThickness + hpBar.gapBelowFrame,
      w: arena.w,
      h: hpBar.height,
    };
    const { box, lineHeight } = DIALOGUE_FEEL;
    const dialogue = { x: box.x, y: box.y - lineHeight, w: box.w, h: box.h + lineHeight };
    const memory = { x: 0, y: DISASSEMBLY_LAYOUT.memoryY, w: GAME_WIDTH, h: 24 };
    const bench = DISASSEMBLY_LAYOUT.bench;
    const benchFrame = { x: bench.x - 4, y: bench.y - 4, w: bench.w + 8, h: bench.h + 8 };
    const clockAt = (radius: number) => {
      const cx = arena.x + arena.w - radius;
      const cy = arena.y - borderThickness - radius - 6;
      const reach = radius + 2;
      return { x: cx - reach, y: cy - reach, w: reach * 2, h: reach * 2 };
    };

    expect(overlaps(GUIDE_SLOT, frame)).toBe(false);
    expect(overlaps(GUIDE_SLOT, hp)).toBe(false);
    expect(overlaps(GUIDE_SLOT, DISASSEMBLY_LAYOUT.bench)).toBe(false);
    expect(overlaps(GUIDE_SLOT, benchFrame)).toBe(false);
    expect(overlaps(GUIDE_SLOT, dialogue)).toBe(false);
    expect(overlaps(GUIDE_SLOT, memory)).toBe(false);
    expect(overlaps(GUIDE_SLOT, clockAt(LAG_CLOCK_FEEL.radius))).toBe(false);
    expect(overlaps(GUIDE_SLOT, clockAt(DRAW_FEEL.clockRadius))).toBe(false);
    expect(frame).toEqual({ x: 116, y: 96, w: 408, h: 168 });
  });

  it("khung dọc co vừa khít chiều hẹp, không làm tròn xuống thành ô nhỏ", () => {
    // Điện thoại 390×624 css, dpr 3: chiều hẹp là bề ngang. Hệ số nguyên sẽ ra 213 px, còn thiếu một phần ba màn.
    const size = canvasCssSize(390, 624, 3);
    expect(size.width).toBeCloseTo(390, 5);
    expect(size.height).toBeCloseTo(390 * (360 / 640), 5);
    expect(size.scale).toBeGreaterThan(1);
  });
});

/**
 * Dựng `Renderer` thật trên DOM giả: constructor gọi `fit()`, `fit()` gọi `placeGuideSlot()`.
 * Canvas giả nằm giữa khung như `place-items: center` của `#stage`, kích thước đọc từ style mà `fit()` vừa ghi.
 * Khung không nằm ở gốc trang, nên toạ độ của ô phải được tính tương đối với khung.
 */
function mountRenderer(boxWidth: number, boxHeight: number, dpr: number) {
  const origin = { left: 13, top: 29 };
  const frame = {
    clientWidth: boxWidth,
    clientHeight: boxHeight,
    getBoundingClientRect: () => ({ ...origin, width: boxWidth, height: boxHeight }),
  };
  const canvas = {
    width: 0,
    height: 0,
    style: { width: "", height: "" },
    getContext: () => ({}),
    getBoundingClientRect: () => {
      const width = parseFloat(canvas.style.width);
      const height = parseFloat(canvas.style.height);
      return {
        left: origin.left + (frame.clientWidth - width) / 2,
        top: origin.top + (frame.clientHeight - height) / 2,
        width,
        height,
      };
    },
  };
  const slot = { style: { left: "", top: "", width: "", height: "" } };
  vi.stubGlobal("window", { devicePixelRatio: dpr, addEventListener: () => {} });
  vi.stubGlobal("document", { getElementById: (id: string) => (id === "guide-slot" ? slot : null) });
  const renderer = new Renderer(canvas as unknown as HTMLCanvasElement, frame as unknown as HTMLElement);
  const slotBox = () => ({
    left: parseFloat(slot.style.left),
    top: parseFloat(slot.style.top),
    width: parseFloat(slot.style.width),
    height: parseFloat(slot.style.height),
  });
  return { renderer, frame, slotBox };
}

/** `unit` là số pixel CSS cho một pixel logic; `left` / `top` là lề của canvas trong khung. Tính tay cho từng màn. */
function expectSlot(
  box: { left: number; top: number; width: number; height: number },
  { unit, left, top }: { unit: number; left: number; top: number },
): void {
  expect(box.left).toBeCloseTo(left + GUIDE_SLOT.x * unit, 5);
  expect(box.top).toBeCloseTo(top + GUIDE_SLOT.y * unit, 5);
  expect(box.width).toBeCloseTo(GUIDE_SLOT.w * unit, 5);
  expect(box.height).toBeCloseTo(GUIDE_SLOT.h * unit, 5);
}

describe("Renderer đặt #guide-slot", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    { screen: "vừa khít hệ số 2", w: 1280, h: 720, dpr: 1, unit: 2, left: 0, top: 0 },
    { screen: "vừa khít hệ số 3", w: 1920, h: 1080, dpr: 1, unit: 3, left: 0, top: 0 },
    { screen: "ngang có lề hai chiều", w: 1400, h: 800, dpr: 1, unit: 2, left: 60, top: 40 },
    { screen: "Windows 125%", w: 1536, h: 864, dpr: 1.25, unit: 2.4, left: 0, top: 0 },
    { screen: "nhỏ hơn độ phân giải logic", w: 320, h: 180, dpr: 1, unit: 0.5, left: 0, top: 0 },
    { screen: "điện thoại dọc", w: 390, h: 624, dpr: 3, unit: 0.609375, left: 0, top: 202.3125 },
  ])("$screen ($w×$h, dpr $dpr)", ({ w, h, dpr, unit, left, top }) => {
    const { slotBox } = mountRenderer(w, h, dpr);
    expectSlot(slotBox(), { unit, left, top });
  });

  it("khung đổi cỡ thì fit() đặt lại ô", () => {
    const { renderer, frame, slotBox } = mountRenderer(1920, 1080, 1);
    expectSlot(slotBox(), { unit: 3, left: 0, top: 0 });

    frame.clientWidth = 1400;
    frame.clientHeight = 800;
    renderer.fit();
    expectSlot(slotBox(), { unit: 2, left: 60, top: 40 });
  });
});
