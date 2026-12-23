import { AUTHORS, LEAD, LINKS } from "../../content.js";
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
import { BubbleSticker, CardSticker, FileSticker, LockSticker, PlugSticker } from "./stickers.js";
import "./sticker.css";

export function StickerPage() {
  const stage = useStage(() => false);
  return (
    <div className="sticker">
      <header className="nav">
        <a className="brand" href="#top">
          to-mcp-app
        </a>
        <nav aria-label="Main">
          <a href="#config">How it works</a>
          <a href="#works">What works</a>
          <a href={LINKS.readme}>Docs</a>
          <a href={LINKS.github}>GitHub</a>
        </nav>
      </header>

      <main>
        <section id="top" className="hero">
          <div className="hero-words">
            <h1>
              Your React components, <span>running in Claude and ChatGPT.</span>
            </h1>
            <div className="hero-start">
              <p>{LEAD}</p>
              <Install />
            </div>
            <div className="hero-stickers">
              <FileSticker className="hero-file" />
              <CardSticker className="hero-card" />
              <BubbleSticker className="hero-bubble" />
            </div>
          </div>
          <div className="demo">
            <div className="demo-bar">
              <p>Refund an order, then move the component. It is one running copy.</p>
              <PlaceControl stage={stage} />
            </div>
            <div className="stage" ref={stage.ref}>
              <AppWindow stage={stage} />
              <ChatWindow stage={stage} />
              {stage.frame}
            </div>
            <p className="note">A simulation with sample data. The component is the real one from our example app.</p>
          </div>
        </section>

        <section id="config" className="wrap">
          <div className="head">
            <FileSticker />
            <h2>One file connects it.</h2>
            <p>This is the whole config for the component above. Pick a part to see what it does.</p>
          </div>
          <ConfigDemo />
        </section>

        <section id="bridge" className="field">
          <div className="wrap">
            <div className="head">
              <h2>Your fetch calls still work. Only the ones you list.</h2>
              <p>Send a request from the component. The library's own route rules decide.</p>
            </div>
            <BridgeDemo />
            <PlugSticker className="field-plug" />
          </div>
        </section>

        <section id="actions" className="wrap side">
          <div className="head">
            <BubbleSticker />
            <h2>A click can start a message.</h2>
            <p>Connect a callback prop, and your component can speak to the model.</p>
          </div>
          <ActionDemo />
        </section>

        <section id="works" className="answer-field">
          <div className="wrap">
            <h2>What does your component use?</h2>
            <CompatDemo />
          </div>
        </section>

        <section id="build" className="wrap side side-build">
          <div className="head">
            <h2>Build it, then serve it.</h2>
            <p>Two short files, both taken from the example in our repo.</p>
            <a href={LINKS.example}>See the full example</a>
          </div>
          <BuildDemo />
        </section>

        <section id="security" className="wrap side side-flip">
          <SecurityDemo />
          <div className="head">
            <LockSticker />
            <h2>The model never reads your data by accident.</h2>
            <p>Responses go to the component. The model only gets a status line, plus what you choose to tell it.</p>
            <a href={LINKS.security}>Read the threat model</a>
          </div>
        </section>

        <section id="questions" className="wrap side">
          <div className="head">
            <h2>Questions</h2>
          </div>
          <Questions />
        </section>

        <section id="start" className="close">
          <CardSticker />
          <h2>Stick your first component in a chat.</h2>
          <Install />
          <p>Free and open source. In beta.</p>
        </section>
      </main>

      <footer>
        <p>Made by</p>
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
      </footer>
    </div>
  );
}
