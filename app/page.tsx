import MathField from "./math-field";
import Image from "next/image";
import Link from "next/link";
import AccessGate from "./access-gate";

const rooms = [
  { numeral: "I", title: "The Forum", label: "Conversation", art: "chariot", note: "Arjuna and Krishna in conversation on a chariot", detail: ["Arjuna turns to Krishna with a question.", "Bring yours to the conversation.", "Ask again from a different angle."] },
  { numeral: "II", title: "The Archive", label: "Projects", art: "blessing", note: "A golden figure resting a hand on a bowed head", detail: ["A hand rests on a bowed head.", "Give a new idea that same care.", "Keep its drafts and questions in one project."] },
  { numeral: "III", title: "The Tabularium", label: "Pinned chats", art: "lotus", note: "A pink lotus offered to an outstretched blue hand", detail: ["One hand offers a lotus; another reaches.", "Some exchanges are worth keeping.", "Pin the thread and find it here again."] },
];

export default function Cover() {
  return <AccessGate><main className="atlas" id="top"><MathField/>
    <header className="rail">
      <a className="wordmark" href="#top"><b aria-hidden="true" className="cyber-glitch" data-text="Y">Y</b> YSL AI<span> / STUDIO</span></a>
      <nav aria-label="Main navigation" style={{alignItems:"stretch"}}><a className="launch" href="#index">Index <span>↓</span></a><Link className="launch" href="/desk">Workspace <span>↗</span></Link></nav>
    </header>
    <section className="spread" aria-labelledby="headline">
      <div className="intro">
        <p className="folio"><i/> KIRTAN DEVS &nbsp; / &nbsp; INTERFACE SERIES</p>
        <h1 id="headline">A FORUM<br/>FOR <em className="cyber-glitch" data-text="CURIOUS">CURIOUS</em><br/>MINDS<span>.</span></h1>
        <p className="intro-text">An AI workspace for thinking out loud. Ask a question, collect your threads, and come back to the ideas that stick.</p>
        <div className="actions"><Link className="launch" href="/desk">Open workspace <span>↗</span></Link><a className="index-link" href="#index">Explore the index ↓</a></div>
      </div>
      <figure className="portrait">
        <div className="portrait-image"><Image src="/hero-digital-myth.webp" alt="Blue figure in flowing gold fabric suspended over a grid of digital symbols" fill sizes="(max-width: 760px) 95vw, 45vw" priority/>
          <span className="registration" aria-hidden="true">+</span><span className="plate-id">FIG. 01 / SIGNAL</span></div>
        <figcaption><span>PLATE 01 — DIGITAL MYTH</span><span>COLLAGE STUDY</span></figcaption>
      </figure>
    </section>
    <section id="index" className="collection" aria-labelledby="index-title">
      <div className="section-heading"><div><p className="folio">01 — FIELD INDEX</p><h2 id="index-title">Inside the workspace</h2></div><span className="catalog-count">[ 03 ENTRIES ]</span></div>
      <div className="entries">{rooms.map(room => <article key={room.numeral}>
        <figure><Image src={`/${room.art}.webp`} alt={room.note} width={640} height={400} sizes="(max-width: 760px) 92vw, 32vw"/><span>{room.numeral}</span></figure>
        <small>{room.label}</small><h3>{room.title}</h3><p>{room.detail.map(line => <span className="block" key={line}>{line}</span>)}</p>
      </article>)}</div>
    </section>
    <section className="colophon" aria-labelledby="colophon-title">
      <div><p className="folio">02 — COLOPHON</p><h2 id="colophon-title">Ancient form.<br/>Modern workspace.</h2></div>
      <div><p>Rome had a forum for debate and a tabularium for records. This desk borrows both ideas: a place to talk something through, and a place to keep what matters.</p>
        <a href="https://kirtanx3.vercel.app/">More from Kirtan Devs ↗</a></div>
    </section>
    <footer className="rail"><small>YSL AI &nbsp; / &nbsp; THE ROMAN EDITION</small><a href="#top">Back to top ↑</a></footer>
  </main></AccessGate>;
}
