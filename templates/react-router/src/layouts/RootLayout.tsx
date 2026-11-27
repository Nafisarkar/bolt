import { NavLink, Outlet } from "react-router-dom";

const linkClass = ({ isActive }: { isActive: boolean }) => (isActive ? "nav-link active" : "nav-link");

export default function RootLayout() {
  return (
    <div className="app">
      <header>
        <h1>__PROJECT_TITLE__</h1>
        <nav>
          <NavLink to="/" className={linkClass} end>
            Home
          </NavLink>
          <NavLink to="/about" className={linkClass}>
            About
          </NavLink>
        </nav>
      </header>

      <hr />

      <Outlet />
    </div>
  );
}
