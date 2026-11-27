import { createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import RootLayout from "./routes/__root.tsx";
import About from "./routes/about.tsx";
import Home from "./routes/index.tsx";
import NotFound from "./routes/not-found.tsx";

const rootRoute = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFound,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: Home,
});

const aboutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/about",
  component: About,
});

const routeTree = rootRoute.addChildren([indexRoute, aboutRoute]);

export const router = createRouter({
  routeTree,
  defaultPreload: "intent",
});

// Registers the router types so <Link to="..." /> is checked.
declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
