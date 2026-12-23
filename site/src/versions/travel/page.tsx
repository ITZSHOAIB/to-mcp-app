import { useState } from "react";
import alps from "../../assets/alps.webp";
import bubble from "../../assets/bubble.webp";
import key from "../../assets/key.webp";
import signpost from "../../assets/signpost.webp";
import suitcase from "../../assets/suitcase.webp";
import twilight from "../../assets/twilight.webp";
import { AUTHORS, LEAD, LINKS, PAINTINGS } from "../../content.js";
import { Install } from "../../parts/code.js";
import {
  ActionDemo,
  BridgeDemo,
  BuildDemo,
  CompatDemo,
  ConfigDemo,
  Questions,
  SecurityDemo,
} from "../../parts/explain.js";
import { AppWindow, ChatWindow, PlaceControl, useStage } from "../../parts/stage.js";
import "./travel.css";

export function TravelPage() {
  const [dark, setDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  // The chat is dark here, so the component also shows how it follows its host's theme.
  const stage = useStage((place) => place === "chat");
  return (
    <div className="travel" data-dark={dark || undefined}>
      <main>
        <section id="top" className="hero" data-place={stage.place}>
          <div className="scenery" aria-hidden="true">
            <img src={alps} alt="" />
            <img src={twilight} alt="" />
          </div>
          <header className="nav">
            <a className="brand" href="#top">
              to-mcp-app
            </a>
            <nav aria-label="Main">
              <a href="#config">How it works</a>
              <a href="#works">What works</a>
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
              Your React components, <span>running in Claude and ChatGPT.</span>
            </h1>
            <p>{LEAD}</p>
            <Install />
          </div>
          <div className="demo">
            <PlaceControl stage={stage} />
            <div className="stage" ref={stage.ref}>
              <AppWindow stage={stage} />
              <ChatWindow stage={stage} />
              {stage.frame}
            </div>
            <img className="traveller" src={suitcase} alt="" />
          </div>
        </section>
        <p className="note">
          Refund an order, then change the place: it is one running copy. This is a simulation with sample data, using
          the real component from our example app.
        </p>

        <section id="config" className="wrap centred">
          <h2>Pack one config file.</h2>
          <p className="lead">This is the whole config for the component above. Pick a part to see what it does.</p>
          <ConfigDemo />
        </section>

        <section id="bridge" className="wrap split">
          <div className="head">
            <img className="object" src={signpost} alt="" />
            <h2>Your fetch calls find their way.</h2>
            <p className="lead">Send a request. The library's own route rules decide if it reaches your API.</p>
          </div>
          <BridgeDemo />
        </section>

        <section id="actions" className="wrap split split-flip">
          <ActionDemo />
          <div className="head">
            <img className="object" src={bubble} alt="" />
            <h2>A click can start a message.</h2>
            <p className="lead">Connect a callback prop, and your component can speak to the model.</p>
          </div>
        </section>

        <section id="works" className="wrap">
          <h2>What does your component use?</h2>
          <CompatDemo />
        </section>

        <section id="build" className="wrap split">
          <div className="head">
            <h2>Build it, then serve it.</h2>
            <p className="lead">Two short files, both taken from the example in our repo.</p>
            <a href={LINKS.example}>See the full example</a>
          </div>
          <BuildDemo />
        </section>

        <section id="security" className="dusk">
          <img className="dusk-sky" src={twilight} alt="" loading="lazy" />
          <div className="dusk-body">
            <div className="head">
              <img className="object" src={key} alt="" />
              <h2>Your server keeps the keys.</h2>
              <p className="lead">
                Responses go to the component. The model gets a status line, plus what you tell it.
              </p>
              <a href={LINKS.security}>Read the threat model</a>
            </div>
            <SecurityDemo />
          </div>
        </section>

        <section id="questions" className="wrap narrow">
          <h2>Questions</h2>
          <Questions />
        </section>

        <section id="start" className="close">
          <img className="close-sky" src={alps} alt="" loading="lazy" />
          <img className="object" src={suitcase} alt="" />
          <h2>Send your first component somewhere new.</h2>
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
