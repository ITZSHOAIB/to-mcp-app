import { useRef, useState } from "react";
import alps from "./assets/alps.webp";
import app from "./assets/app.webp";
// The 3D object that travels between the two places. To bring the suitcase back, swap these two lines,
// and the two "traveller" blocks in page.css.
import traveller from "./assets/balloon.webp";
// import traveller from "./assets/suitcase.webp";
import key from "./assets/key.webp";
import signpost from "./assets/signpost.webp";
import toggle from "./assets/toggle.webp";
import twilight from "./assets/twilight.webp";
import { FOOTER, LEAD, LINKS, PAINTINGS, PHOTO } from "./content.js";
import { Install } from "./parts/code.js";
import { KnowsDemo, Questions, RulesDemo, SetupDemo, WhatDemo, WhyDemo } from "./parts/explain.js";
import { FitDemo } from "./parts/fit-demo.js";
import { HeroDemo } from "./parts/hero-demo.js";
import type { Place } from "./parts/tour.js";
import { useSeen } from "./parts/use-seen.js";
import "./page.css";

export function Page() {
  const [dark, setDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  const top = useRef<HTMLElement>(null);
  const hero = useSeen(top, 0, "-140px 0px 0px");
  const [place, setPlace] = useState<Place>("app");
  return (
    <div className="page" data-dark={dark || undefined}>
      <header className="nav" data-place={place} data-past={(hero.ever && !hero.now) || undefined}>
        <a className="brand" href="#top">
          to-mcp-app
        </a>
        <nav aria-label="Main">
          <a href="#what">What it is</a>
          <a href="#setup">How it works</a>
          <a href={LINKS.readme}>Docs</a>
          <a href={LINKS.github}>GitHub</a>
          <button type="button" className="theme" aria-pressed={dark} onClick={() => setDark(!dark)}>
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <title>Theme</title>
              <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M10 2a8 8 0 0 1 0 16Z" fill="currentColor" />
            </svg>
            <span className="sr-only">Dark theme</span>
          </button>
          <a className="nav-start" href="#start">
            Install
          </a>
        </nav>
      </header>
      <main>
        <section id="top" ref={top} className="hero" data-place={place}>
          <div className="scenery" aria-hidden="true">
            <img src={alps} alt="" />
            <img src={twilight} alt="" />
          </div>
          <div className="hero-words">
            <h1>
              <span>
                Your <img src={toggle} alt="" /> components,
              </span>{" "}
              <span>
                live inside <img src={app} alt="" /> the chat.
              </span>
            </h1>
            <p>{LEAD}</p>
            <Install />
          </div>
          <div className="demo">
            <HeroDemo onPlace={setPlace} />
          </div>
          {/* One leaves on the left as the other arrives on the right, so nothing flies through the words. */}
          <div className="traveller" data-at="app" aria-hidden="true">
            <img src={traveller} alt="" />
          </div>
          <div className="traveller" data-at="chat" aria-hidden="true">
            <img src={traveller} alt="" />
          </div>
        </section>
        <p className="note">This is a real component with sample data. Click inside it to take over.</p>

        <section id="what" className="wrap centred">
          <h2>A chat you can click, not only read.</h2>
          <p className="lead">
            Most chats answer in text. With an MCP App, the answer can be a real screen, with real buttons. MCP Apps are
            an open standard, and Claude and ChatGPT both support them.
          </p>
          <WhatDemo />
        </section>

        <div className="band">
          <section id="why" className="wrap centred">
            <img className="object" src={traveller} alt="" />
            <h2>Your component can't just move in.</h2>
            <p className="lead">
              It relies on things your app gives it, and a chat has none of them. to-mcp-app brings them along.
            </p>
            <WhyDemo />
          </section>
        </div>

        <section id="setup" className="wrap">
          <h2>Three steps, and the component stays as it is.</h2>
          <SetupDemo />
          <p className="after">
            <a href={LINKS.example}>See a full example app</a>
          </p>
        </section>

        <div className="band">
          <section id="rules" className="wrap">
            <div className="head-row">
              <img className="object" src={signpost} alt="" />
              <div>
                <h2>You decide what it can do.</h2>
                <p className="lead">
                  Everything your component asks for goes through your server first. If it isn't on your list, it stops
                  there. Flip a switch and see.
                </p>
              </div>
            </div>
            <RulesDemo />
          </section>
        </div>

        <section id="privacy" className="dusk">
          <img className="dusk-sky" src={twilight} alt="" loading="lazy" />
          <div className="dusk-body">
            <div className="head">
              <img className="object" src={key} alt="" />
              <h2>The AI only knows what you tell it.</h2>
              <p className="lead">
                Seats load straight into your component. The AI hears that a request worked, plus any text you choose to
                send.
              </p>
              <a href={LINKS.security}>Read the security notes</a>
            </div>
            <KnowsDemo />
          </div>
        </section>

        <section id="works" className="wrap">
          <h2>Will your component work?</h2>
          <p className="lead">Tick what it uses. You get the answer, and the setup that goes with it.</p>
          <FitDemo />
        </section>

        <div className="band">
          <section id="questions" className="wrap narrow">
            <h2>Questions</h2>
            <Questions />
          </section>
        </div>
      </main>

      {/* The page fades into the painting, and ends there. */}
      <div className="end">
        <div className="end-scene" aria-hidden="true">
          <img src={dark ? twilight : alps} alt="" loading="lazy" />
        </div>
        <section id="start">
          <img className="object" src={traveller} alt="" />
          <h2>Make your first MCP App.</h2>
          <p>Free and open source. In beta.</p>
          <Install />
        </section>
        <footer>
          <div className="foot">
            <div className="foot-brand">
              <b>to-mcp-app</b>
              <p>Your components, live inside the chat.</p>
            </div>
            {FOOTER.map(({ title, links }) => (
              <div key={title}>
                <h3>{title}</h3>
                <ul>
                  {links.map(({ name, href }) => (
                    <li key={name}>
                      <a href={href}>{name}</a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="credits">
            Paintings:{" "}
            {PAINTINGS.map((painting, index) => (
              <span key={painting.href}>
                {index > 0 && "; "}
                {painting.by}, <a href={painting.href}>{painting.title}</a>, {painting.year}
              </span>
            ))}
            . The Cleveland Museum of Art, CC0. Concert photo: <a href={PHOTO.href}>{PHOTO.by}, Unsplash</a>.
          </p>
        </footer>
      </div>
    </div>
  );
}
