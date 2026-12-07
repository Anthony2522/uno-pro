import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient } from "@tanstack/react-query";
import { RouterProvider, createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import "./styles.css";

const queryClient = new QueryClient();

const router = createRouter({
  routeTree,
  context: { queryClient },
  scrollRestoration: true,
  defaultPreloadStaleTime: 0,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

// Cache the SPA and its lazy-loaded routes so a solo bot match survives a full offline reload.
if(import.meta.env.PROD&&"serviceWorker" in navigator){
  const sw=navigator.serviceWorker;
  // When a new shell takes control, refresh only the idle game picker, never an active match.
  let hadController=!!sw.controller;
  let refreshing=false;
  sw.addEventListener("controllerchange",()=>{
    if(hadController&&!refreshing&&location.pathname==="/"&&!document.querySelector('[role="dialog"]')){
      refreshing=true;
      location.reload();
    }
    hadController=!!sw.controller;
  });
  void sw.register("/sw.js",{updateViaCache:"none"}).then(reg=>{
    if(navigator.onLine)void reg.update().catch(()=>{});
  }).catch(error=>console.warn("Offline shell unavailable",error));
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);