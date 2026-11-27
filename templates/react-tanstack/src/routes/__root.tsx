import { Link, Outlet } from "@tanstack/react-router";

const linkClass = "nav-link";

export default function RootLayout() {
  return (
    <div className="app">
      <header>
        <h1>__PROJECT_TITLE__</h1>
        <nav>
          <Link to="/" className={linkClass} activeProps={{ className: "nav-link active" }}>
            Home
          </Link>
          <Link to="/about" className={linkClass} activeProps={{ className: "nav-link active" }}>
            About
          </Link>
        </nav>
      </header>

      <hr />

      <Outlet />
    </div>
  );
}
