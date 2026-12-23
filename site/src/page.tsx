import { useState } from "react";
import alps from "./assets/alps.webp";
import key from "./assets/key.webp";
import signpost from "./assets/signpost.webp";
import suitcase from "./assets/suitcase.webp";
import twilight from "./assets/twilight.webp";
import { AUTHORS, LEAD, LINKS, PAINTINGS } from "./content.js";
import { Install } from "./parts/code.js";
import { CompatDemo, KnowsDemo, Questions, RulesDemo, SetupDemo, WhatDemo, WhyDemo } from "./parts/explain.js";
import { HeroDemo } from "./parts/hero-demo.js";
import type { Place } from "./parts/tour.js";
import "./page.css";

export function Page() {
  const [dark, setDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  const [place, setPlace] = useState<Place>("app");
  return (
    <div className="page" data-dark={dark || undefined}>
      <main>
        <section id="top" className="hero" data-place={place}>
          <div className="scenery" aria-hidden="true">
            <img src={alps} alt="" />
            <img src={twilight} alt="" />
          </div>
          <header className="nav">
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
            </nav>
          </header>
          <div className="hero-words">
            <h1>
              Turn your React components <span>into MCP Apps.</span>
            </h1>
            <p>{LEAD}</p>
            <Install />
          </div>
          <div className="demo">
            <HeroDemo onPlace={setPlace} />
            <img className="traveller" src={suitcase} alt="" />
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

        <section id="why" className="wrap centred">
          <img className="object" src={suitcase} alt="" />
          <h2>Your component can't just move in.</h2>
          <p className="lead">
            It relies on things your app gives it, and a chat has none of them. to-mcp-app packs them for the trip.
          </p>
          <WhyDemo />
        </section>

        <section id="setup" className="wrap">
          <h2>Three steps, and the component stays as it is.</h2>
          <SetupDemo />
          <p className="after">
            <a href={LINKS.example}>See the full example</a>
          </p>
        </section>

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

        <section id="privacy" className="dusk">
          <img className="dusk-sky" src={twilight} alt="" loading="lazy" />
          <div className="dusk-body">
            <div className="head">
              <img className="object" src={key} alt="" />
              <h2>The AI only knows what you tell it.</h2>
              <p className="lead">
                Orders load straight into your component. The AI hears that a request worked, plus any text you choose
                to send.
              </p>
              <a href={LINKS.security}>Read the security notes</a>
            </div>
            <KnowsDemo />
          </div>
        </section>

        <section id="works" className="wrap">
          <h2>Will your component work?</h2>
          <p className="lead">Pick something it uses.</p>
          <CompatDemo />
        </section>

        <section id="questions" className="wrap narrow">
          <h2>Questions</h2>
          <Questions />
        </section>

        <section id="start" className="close">
          <img className="close-sky" src={alps} alt="" loading="lazy" />
          <img className="object" src={suitcase} alt="" />
          <h2>Make your first MCP App.</h2>
          <p>Free and open source. In beta.</p>
          <Install />
        </section>
      </main>

      <footer>
        <ul>
          {AUTHORS.map((author) => (
            <li key={author.name}>
              <a href={author.site}>{author.name}</a>
              <span>
                wrote <a href={author.href}>{author.post}</a>
              </span>
            </li>
          ))}
        </ul>
        <p>
          <a href={LINKS.npm}>npm</a> <a href={LINKS.github}>GitHub</a> <a href={LINKS.license}>MIT licence</a>
        </p>
        <p className="credits">
          Paintings:{" "}
          {PAINTINGS.map((painting, index) => (
            <span key={painting.href}>
              {index > 0 && "; "}
              {painting.by}, <a href={painting.href}>{painting.title}</a>, {painting.year}
            </span>
          ))}
          . The Cleveland Museum of Art, CC0.
        </p>
      </footer>
    </div>
  );
}
