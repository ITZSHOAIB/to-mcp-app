// What a docs page does in the browser: theme, the folded menu, copy buttons and "where am I".
const page = document.querySelector<HTMLElement>(".page");
const theme = document.querySelector<HTMLButtonElement>(".theme");
theme?.setAttribute("aria-pressed", String(page?.hasAttribute("data-dark")));
theme?.addEventListener("click", () => {
  const dark = !page?.hasAttribute("data-dark");
  page?.toggleAttribute("data-dark", dark);
  theme.setAttribute("aria-pressed", String(dark));
  localStorage.setItem("theme", dark ? "dark" : "light");
});

// The menu is open beside the text on wide screens and folded above it on narrow ones.
const side = document.querySelector<HTMLDetailsElement>(".side");
const narrow = matchMedia("(max-width: 900px)");
const fold = () => {
  if (side) side.open = !narrow.matches;
};
narrow.addEventListener("change", fold);
fold();

for (const button of document.querySelectorAll<HTMLButtonElement>(".snippet-copy")) {
  button.addEventListener("click", async () => {
    const code = button.parentElement?.querySelector("code")?.textContent?.trimEnd() ?? "";
    const copied = await navigator.clipboard.writeText(code).then(
      () => true,
      () => false,
    );
    button.textContent = copied ? "Copied" : "Select it";
    setTimeout(() => (button.textContent = "Copy"), 2000);
  });
}

const entries = [...document.querySelectorAll<HTMLAnchorElement>(".toc a")];
const headings = entries.map((entry) => document.getElementById(entry.hash.slice(1)));
const mark = () => {
  const passed = headings.filter((heading) => heading && heading.getBoundingClientRect().top < 140).length;
  for (const [index, entry] of entries.entries()) entry.toggleAttribute("data-here", index === Math.max(0, passed - 1));
};
addEventListener("scroll", mark, { passive: true });
mark();
