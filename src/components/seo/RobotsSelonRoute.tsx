import { useEffect } from "react";
import { useLocation } from "react-router";
import { cheminIndexable } from "@/lib/seo";

/**
 * « noindex » sur les pages privées (espace pro, compte, messages, widget…), à chaque changement de page.
 * Les pages publiques gèrent elles-mêmes leur balise robots via useSeo.
 */
export function RobotsSelonRoute() {
  const { pathname } = useLocation();

  useEffect(() => {
    if (cheminIndexable(pathname)) return;
    let el = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (!el) {
      el = document.createElement("meta");
      el.name = "robots";
      el.setAttribute("data-seo", "");
      document.head.appendChild(el);
    }
    el.content = "noindex";
  }, [pathname]);

  return null;
}
