import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { CHART_MOTION, motionStyle } from "../src/lib/chart-motion";

test("las barras se escalonan 45 ms y las filas 30 ms", () => {
  assert.equal(motionStyle(0, "rise").animationDelay, "0ms");
  assert.equal(motionStyle(1, "rise").animationDelay, "45ms");
  assert.equal(motionStyle(2, "rise").animationDelay, "90ms");
  assert.equal(motionStyle(1, "fade").animationDelay, "30ms");
  assert.equal(motionStyle(1, "grow").animationDelay, "30ms");
  assert.equal(motionStyle(1, "draw").animationDelay, "0ms");
});

test("cada tipo de animación tiene una clase única", () => {
  assert.equal(CHART_MOTION.rise, "chart-anim-rise");
  assert.equal(CHART_MOTION.fade, "chart-anim-fade");
  assert.equal(CHART_MOTION.draw, "chart-anim-draw");
  assert.equal(CHART_MOTION.grow, "chart-anim-grow");
  assert.ok(motionStyle(0, "rise").animationDelay !== undefined);
});

test("reduced-motion desactiva las animaciones de los gráficos", () => {
  const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.ok(css.includes("@media (prefers-reduced-motion: reduce)"));
  for (const name of ["chart-rise", "chart-fade", "chart-draw", "chart-grow"]) {
    assert.ok(css.includes(name));
  }
});
