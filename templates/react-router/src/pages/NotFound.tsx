import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <section>
      <h2>404</h2>
      <p className="muted">That page does not exist.</p>
      <Link to="/">Back home</Link>
    </section>
  );
}
