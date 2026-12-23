// Clicks through the component's real buttons with a visible pointer, so the tour shows the real thing.
const SCRIPTS = { refund: ["Keyboard", "Refund order", "Confirm refund"], back: ["All orders"] };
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
    const found = [...document.querySelectorAll<HTMLElement>("a, button")].find((el) => el.textContent?.includes(text));
    if (found) return found;
    await wait(50);
  }
}

export async function play(what: keyof typeof SCRIPTS, calm: boolean) {
  stop();
  const mine = run;
  playing = true;
  for (const text of SCRIPTS[what]) {
    const target = await find(text);
    if (mine !== run) return;
    if (!target) break;
    if (!calm && what === "refund") {
      if (!pointer) {
        pointer = document.createElement("div");
        pointer.className = "pointer";
        document.body.append(pointer);
        await wait(60);
      }
      const box = target.getBoundingClientRect();
      pointer.style.translate = `${box.left + box.width * 0.6}px ${box.top + box.height * 0.6}px`;
      await wait(850);
      if (mine !== run) return;
      pointer.dataset.press = "";
      await wait(160);
      delete pointer?.dataset.press;
      if (mine !== run) return;
    }
    target.click();
    if (!calm) await wait(650);
    if (mine !== run) return;
  }
  // Lets the last answer arrive before a person's clicks may move focus again.
  await wait(600);
  if (mine === run) stop();
}
