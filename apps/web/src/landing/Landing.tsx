import { useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import boxes from '../assets/landing/boxes.svg?url';
import hero from '../assets/landing/hero.svg?url';
import heroStill from '../assets/landing/hero-still.svg?url';
import round from '../assets/landing/round.svg?url';
import tray from '../assets/landing/tray.svg?url';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSiteLinks } from '../contact.js';
import { Footer } from '../Footer.js';
import { COLUMN, DemoBanner, Masthead, Title, Wordmark } from '../shell.js';
import './landing.css';

// The landing page at `/` for anyone signed out (S-171, D-235; ux/redesign/flourish/c/landing.html): a marigold hero with
// the sign-in form and the postie waving a letter, then one band of coloured card for each thing Postman does. The email
// goes to /login, which sends the code there with all its checks and errors (J13), so sign-in has one flow. The art and
// the two sample letters are decoration.

export default function Landing() {
  const { guideUrl, contactUrl, demo } = useSiteLinks();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = email.trim();
    if (!value) return (setError('Enter your email address.'), field.current?.focus());
    navigate('/login', { state: { email: value } });
  };
  return (
    <div className="lp" data-field="marigold">
      <Title>Postman · Email citizens, safely and at scale</Title>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      <DemoBanner />
      <Masthead />
      <header className="lp__bar">
        <div className={COLUMN}>
          <Wordmark to="/" className="logo" />
          <nav aria-label="Main">
            {guideUrl && <a href={guideUrl}>Guide</a>}
            {contactUrl && <a href={contactUrl}>Contact us</a>}
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        <section className="stock lp__hero" aria-labelledby="lp-h">
          <div className={COLUMN}>
            <div className="lp__say">
              <h1 id="lp-h">Email citizens, safely and at scale.</h1>
              <p>For Singapore public officers.</p>
              <form className="lp__go" noValidate aria-label="Sign in" onSubmit={submit}>
                <label htmlFor="lp-email">Sign in with your .gov.sg email</label>
                {error && (
                  <p id="lp-error" className="lp__err" role="alert">
                    {error}
                  </p>
                )}
                <div className="lp__row">
                  <Input
                    ref={field}
                    id="lp-email"
                    type="email"
                    autoComplete="email"
                    placeholder={demo ? 'name@example.gov.sg' : 'name@agency.gov.sg'} // the demo signs in at example.gov.sg (UX-75 §2)
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? 'lp-error' : undefined}
                  />
                  <Button type="submit" size="lg">
                    Get code
                  </Button>
                </div>
              </form>
            </div>
          </div>
          {/* He waves twice, then stands still. Chromium animates an SVG <img> even under reduced motion, so the still twin
              comes through <picture> (FE-142). */}
          <picture>
            <source srcSet={hero} media="(prefers-reduced-motion: no-preference)" />
            <img className="lp__postie" src={heroStill} alt="" width={184} height={164} />
          </picture>
        </section>
        <section className="stock lp__band lp__band--write" data-field="sky" aria-labelledby="lp-write">
          <div className={COLUMN}>
            <div className="lp__say">
              <h2 id="lp-write">Write once. Each person gets their own.</h2>
              <p>Add a field, and Postman fills it in from your recipients file.</p>
            </div>
            <div className="lp__letters" aria-hidden="true">
              <div className="lp__letter lp__letter--back">
                <p>Dear Tan Ah Kow,</p>
                <p>Your appointment is at Bukit Batok Polyclinic on 24 Oct 2026, 10:00 am.</p>
              </div>
              <div className="lp__letter">
                <p>
                  Dear <b>{'{{name}}'}</b>,
                </p>
                <p>
                  Your appointment is at <b>{'{{clinic}}'}</b> on <b>{'{{date}}'}</b>.
                </p>
              </div>
            </div>
          </div>
        </section>
        <section className="stock lp__band lp__band--check" data-field="leaf" aria-labelledby="lp-check">
          <div className={COLUMN}>
            <img src={tray} alt="" width={426} height={254} loading="lazy" />
            <div className="lp__say">
              <h2 id="lp-check">Bad addresses are caught first.</h2>
              <p>Invalid, repeated and unsubscribed rows are set aside before you send.</p>
            </div>
          </div>
        </section>
        <section className="stock lp__band lp__band--send" data-field="coral" aria-labelledby="lp-send">
          <div className={COLUMN}>
            <div className="lp__say">
              <h2 id="lp-send">Send now, or pick a time.</h2>
              <p>Stop a send and resume it when you need to.</p>
            </div>
          </div>
          <img src={round} alt="" width={420} height={204} loading="lazy" />
        </section>
        <section className="stock lp__band lp__band--track" data-field="green" aria-labelledby="lp-track">
          <div className={COLUMN}>
            <img src={boxes} alt="" width={410} height={230} loading="lazy" />
            <div className="lp__say">
              <h2 id="lp-track">See which emails arrived.</h2>
              <p>Delivered, bounced and reported as spam, with a report to download.</p>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
