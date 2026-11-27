export default function Home() {
  return (
    <main className="landing">
      <section className="landing-hero">
        <div className="landing-container">
          <p className="landing-eyebrow">Now in public beta</p>
          <h1>Ship your next idea in minutes, not weeks.</h1>
          <p className="landing-lede">
            A fast, typed React starter with sensible defaults. Keep the boring parts and change
            what matters.
          </p>
          <div className="landing-actions">
            <a
              className="button button-primary"
              href="https://github.com/Nafisarkar/bolt"
              target="_blank"
              rel="noreferrer"
            >
              Start building
            </a>
            <a
              className="button"
              href="https://github.com/Nafisarkar/bolt#add-ons-feature-packs"
              target="_blank"
              rel="noreferrer"
            >
              Explore features
            </a>
          </div>
          <dl className="landing-stats">
            <div>
              <dt>Setup</dt>
              <dd>&lt; 60s</dd>
            </div>
            <div>
              <dt>Type safety</dt>
              <dd>Strict</dd>
            </div>
            <div>
              <dt>Config</dt>
              <dd>Zero</dd>
            </div>
          </dl>
        </div>
      </section>
    </main>
  );
}
