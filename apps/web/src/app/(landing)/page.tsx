import Link from "next/link";
import { Stage } from "./_components/Stage";
import { CLOSING, FAQ, FOOTER, HERO, LEGEND, STEPS, type Cta } from "./_lib/data";
import "./landing.css";

function Wordmark() {
  return (
    <span className="lp-mark">
      <svg viewBox="0 0 20 22" width="18" height="20" aria-hidden="true">
        <path d="M10 1 19 6 10 11 1 6Z" fill="#E9E5DC" />
        <path d="M1 6 10 11V21L1 16Z" fill="#A5A199" />
        <path d="M19 6 10 11V21L19 16Z" fill="#6B6862" />
      </svg>
      {FOOTER.brand}
    </span>
  );
}

function Actions({ primary, secondary }: { primary: Cta; secondary: Cta }) {
  return (
    <div className="lp-actions">
      <Link className="lp-cta" href={primary.href} prefetch={false}>
        {primary.label}
        <span aria-hidden="true">→</span>
      </Link>
      <Link className="lp-link" href={secondary.href} prefetch={false}>
        {secondary.label}
      </Link>
    </div>
  );
}

export default function LandingPage() {
  return (
    <div className="lp">
      <Stage />

      <main className="lp-main">
        <section className="lp-hero" data-tl>
          <header className="lp-top">
            <Wordmark />
            <nav aria-label="Accesos">
              <Link href={HERO.secondaryCta.href} prefetch={false}>
                Verificar certificado
              </Link>
              <Link href={HERO.primaryCta.href} prefetch={false}>
                Ingresar
              </Link>
            </nav>
          </header>

          <div className="lp-hero-grid" data-hero-fade>
            <div className="lp-hero-copy">
              <h1>
                {HERO.titleLines.map((line) => (
                  <span key={line}>{line} </span>
                ))}
              </h1>
              <p>{HERO.subtitle}</p>
              <Actions primary={HERO.primaryCta} secondary={HERO.secondaryCta} />
            </div>
            <aside className="lp-hero-meta">
              <p>{HERO.caption}</p>
              <ul>
                {LEGEND.map((item) => (
                  <li key={item.id} data-k={item.id}>
                    <i aria-hidden="true" />
                    {item.label}
                  </li>
                ))}
              </ul>
            </aside>
          </div>
        </section>

        {STEPS.map((step) => (
          <section key={step.id} className="lp-step" data-tl data-step={step.id} aria-labelledby={`paso-${step.id}`}>
            <div className="lp-step-text" data-step-text>
              <p className="lp-step-label">
                <span>{step.number}</span>
                {step.label}
              </p>
              <h2 id={`paso-${step.id}`}>{step.title}</h2>
              <p className="lp-step-body">{step.body}</p>
              <p className="lp-stat">
                <strong>{step.stat.value}</strong>
                <span>{step.stat.label}</span>
              </p>
            </div>
          </section>
        ))}

        <section className="lp-close" data-tl>
          <div className="lp-close-head">
            <h2>{CLOSING.title}</h2>
            <Actions primary={CLOSING.primaryCta} secondary={CLOSING.secondaryCta} />
          </div>

          <div className="lp-faq">
            <h2>Preguntas</h2>
            <dl>
              {FAQ.map((item) => (
                <div key={item.q}>
                  <dt>{item.q}</dt>
                  <dd>{item.a}</dd>
                </div>
              ))}
            </dl>
          </div>

          <footer className="lp-footer">
            <Wordmark />
            <p className="lp-footer-stack">{FOOTER.stack}</p>
            <p>{FOOTER.note}</p>
          </footer>
        </section>
      </main>
    </div>
  );
}
