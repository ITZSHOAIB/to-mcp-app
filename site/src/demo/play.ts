// Clicks through the component's real buttons with a visible pointer, so the tour shows the real thing.
// It looks at two seats first, so the view from each one shows.
const SCRIPT = [
  { look: "Row H, seat 2" },
  { look: "Row A, seat 4" },
  { press: "Row D, seat 5" },
  { press: "Row D, seat 6" },
  { press: "Book 2 seats" },
];
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let run = 0;
let pointer: HTMLElement | undefined;

// The component moves focus after each click, as it should. During the tour that would pull the reader's
// focus and scroll into the frame, so it waits for a real person.
let playing = false;
const { focus } = HTMLElement.prototype;
HTMLElement.prototype.focus = function (options) {
  if (!playing) focus.call(this, options);
};

export function stop() {
  run++;
  playing = false;
  pointer?.remove();
  pointer = undefined;
}

async function find(text: string) {
  for (let tries = 0; tries < 40; tries++) {
    const found = [...document.querySelectorAll<HTMLElement>("button:not([data-state='loading'])")].find((el) =>
      (el.ariaLabel ?? el.textContent ?? "").startsWith(text),
    );
    if (found) return found;
    await wait(50);
  }
}

export async function play(calm: boolean) {
  stop();
  const mine = run;
  playing = true;
  for (const { look, press } of SCRIPT) {
    if (calm && look) continue;
    const target = await find(press ?? look ?? "");
    if (mine !== run) return;
    if (!target) break;
    if (!calm) {
      if (!pointer) {
        pointer = document.createElement("div");
        pointer.className = "pointer";
        document.body.append(pointer);
        await wait(60);
      }
      const box = target.getBoundingClientRect();
      pointer.style.translate = `${box.left + box.width * 0.6}px ${box.top + box.height * 0.6}px`;
      await wait(750);
      if (mine !== run) return;
      target.dispatchEvent(new PointerEvent("pointerover", { bubbles: true }));
      await wait(look ? 800 : 120);
      if (mine !== run) return;
      if (look) continue;
      pointer.dataset.press = "";
      await wait(150);
      delete pointer?.dataset.press;
      if (mine !== run) return;
    }
    target.click();
    if (!calm) await wait(450);
    if (mine !== run) return;
  }
  // Lets the last answer arrive before a person's clicks may move focus again.
  await wait(600);
  if (mine === run) stop();
}
