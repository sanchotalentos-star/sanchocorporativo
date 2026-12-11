import type { MetadataRoute } from "next";

/** Permite "Adicionar à tela inicial" no celular: abre como aplicativo, sem barra do navegador. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sancho Corporativo",
    short_name: "Sancho",
    description: "Gestão comercial da Sancho Gestão de Carreiras",
    start_url: "/hoje",
    display: "standalone",
    background_color: "#141414",
    theme_color: "#141414",
    lang: "pt-BR",
    icons: [{ src: "/icone.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
