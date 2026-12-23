import { expect, test } from "vitest";
import { nextStep, placeOf, STEPS, startFor } from "./tour.js";

test("the tour shows the app, the chat twice, then the app again", () => {
  expect(STEPS.map((_, step) => placeOf(step))).toEqual(["app", "chat", "chat", "app"]);
});

test("the tour loops", () => {
  expect(nextStep(0)).toBe(1);
  expect(nextStep(STEPS.length - 1)).toBe(0);
});

test("the running component carries on from one step to the next", () => {
  expect(startFor(0, 1, false)).toBeUndefined();
  expect(startFor(1, 2, false)).toBeUndefined();
  expect(startFor(2, 3, false)).toBeUndefined();
});

test("a jump, a loop or a visitor's own clicks start the component again in the state the step needs", () => {
  expect(startFor(3, 0, false)).toBe("paid");
  expect(startFor(0, 2, false)).toBe("paid");
  expect(startFor(1, 3, false)).toBe("refunded");
  expect(startFor(1, 2, true)).toBe("paid");
  expect(startFor(2, 2, false)).toBe("paid");
});
