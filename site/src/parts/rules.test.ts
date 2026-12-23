import { expect, test } from "vitest";
import { PERMISSIONS } from "../content.js";
import { reaches } from "./rules.js";

const by = (id: string) => PERMISSIONS.find((permission) => permission.id === id) ?? PERMISSIONS[0];

test("a request reaches the API only when its own rule is on", () => {
  for (const permission of PERMISSIONS) {
    expect(reaches([permission], permission)).toBe(true);
    expect(
      reaches(
        PERMISSIONS.filter((other) => other !== permission),
        permission,
      ),
    ).toBe(false);
  }
});

test("seeing the seats does not allow cancelling a booking", () => {
  expect(reaches([by("see")], by("cancel"))).toBe(false);
});
