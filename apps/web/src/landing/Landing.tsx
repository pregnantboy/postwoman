import { useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import arrive from '../assets/postie/arrive.svg?url';
import arriveStill from '../assets/postie/arrive-still.svg?url';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSiteLinks } from '../contact.js';
import { Footer } from '../Footer.js';
import { COLUMN, DemoBanner, Masthead, Title, Wordmark } from '../shell.js';
import './landing.css';

// The landing page at `/` for anyone signed out (S-100, F-90; UX-69 round 5 direction A). Short: the headline, sign-in,
// and the guide and contact links (the counter is optional and left out). The email goes to /login, which sends the code
// there with all its checks and errors (J13), so sign-in has one flow. The street and the postie are decoration.

const BLOCKS = [
  { x: 4, w: 18, h: 62, d: 80, edge: 'var(--kraft-edge)' },
  { x: 24, w: 22, h: 78, d: 128, edge: '#8c7d63' },
  { x: 60, w: 20, h: 70, d: 176, edge: 'var(--kraft-edge)' },
  { x: 80, w: 16, h: 54, d: 224, edge: '#8c7d63' },
];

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
    <div className="lp">
      <Title>Postman · Email citizens, safely and at scale</Title>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      <DemoBanner />
      <Masthead />
      <header className={COLUMN}>
        <div className="lp__bar">
          <Wordmark to="/" height={32} />
          <nav aria-label="Main">
            {guideUrl && <a href={guideUrl}>Guide</a>}
            {contactUrl && <a href={contactUrl}>Contact us</a>}
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="lp__main">
        <div className={COLUMN}>
          <section className="lp__book" aria-labelledby="lp-h">
            <div className="lp__l">
              <h1 id="lp-h">Email citizens, safely and at scale.</h1>
              <p className="lp__sub">For Singapore public officers.</p>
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
            <div className="lp__r" aria-hidden="true">
              {BLOCKS.map((b) => (
                <div key={b.x} className="lp__blk pop up" style={{ '--x': `${b.x}%`, '--w': `${b.w}%`, '--h': `${b.h}%`, '--d': b.d, '--edge': b.edge } as CSSProperties}>
                  <i />
                </div>
              ))}
              <div className="lp__bank pop up" style={{ '--d': 280, '--edge': 'var(--navy-edge)' } as CSSProperties}>
                {Array.from({ length: 12 }, (_, i) => (
                  <span key={i} />
                ))}
              </div>
              <div className="lp__road pop up" style={{ '--d': 328 } as CSSProperties} />
              {/* One file holds the whole arrival (3.65 s, then still). Chromium animates an SVG <img> even under reduced
                  motion, so the still twin comes through <picture> (FE-142). */}
              <div className="lp__arrive">
                <picture>
                  <source srcSet={arrive} media="(prefers-reduced-motion: no-preference)" />
                  <img src={arriveStill} alt="" width={380} height={214} />
                </picture>
              </div>
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
