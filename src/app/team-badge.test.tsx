import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import TeamBadge, { teamBadgeInitials } from "./team-badge";

describe("escudos de clubes", () => {
  it("gera iniciais distintas para nomes de uma palavra e siglas para nomes compostos", () => {
    expect(teamBadgeInitials("Palmeiras")).toBe("PAL");
    expect(teamBadgeInitials("Portuguesa")).toBe("POR");
    expect(teamBadgeInitials("Red Bull Bragantino")).toBe("RBB");
    expect(teamBadgeInitials(" ")).toBe("V90");
  });

  it("mantém espaço fixo, cor do clube e fallback enquanto o escudo carrega", () => {
    const markup = renderToStaticMarkup(<TeamBadge name="Palmeiras" src="/generic-club.svg" color="#155a38" size={42} />);
    expect(markup).toContain('aria-label="Palmeiras"');
    expect(markup).toContain("width:42px");
    expect(markup).toContain("height:42px");
    expect(markup).toContain("background:#155a38");
    expect(markup).toContain(">PAL</span>");
    expect(markup).toContain('src="/api/team-badge?kind=club&amp;name=Palmeiras"');
    expect(markup).not.toContain("/_next/image?url=");
    expect(markup).not.toContain("/generic-club.svg");
  });

  it("não cria URL candidata Transfermarkt sem um ID positivo da base", () => {
    const markup = renderToStaticMarkup(<TeamBadge name="Clube sem cadastro" size={32} />);
    expect(markup).not.toContain("tmssl.akamaized.net");
    expect(markup).toContain('src="/api/team-badge?kind=club&amp;name=Clube%20sem%20cadastro"');
    expect(markup).not.toContain("/_next/image?url=");
  });

  it("usa só o padrão de escudo conhecido quando recebe um ID Transfermarkt positivo", () => {
    const markup = renderToStaticMarkup(<TeamBadge name="Palmeiras" src="/generic-club.svg" transfermarktId={1023} size={32} />);
    expect(markup).toContain('src="https://tmssl.akamaized.net/images/wappen/head/1023.png"');
    expect(markup).not.toContain("/_next/image?url=");
  });

  it("mantém o ID do Santos direto no src do navegador", () => {
    const markup = renderToStaticMarkup(<TeamBadge name="Santos" transfermarktId={221} size={32} />);
    expect(markup).toContain('src="https://tmssl.akamaized.net/images/wappen/head/221.png"');
    expect(markup).not.toContain("/_next/image?url=");
  });

  it("faz o navegador pedir a rota local direto, sem passar pelo otimizador", () => {
    const markup = renderToStaticMarkup(<TeamBadge name="Palmeiras" src="/api/team-badge?name=Palmeiras" size={32} />);
    expect(markup).toContain('src="/api/team-badge?name=Palmeiras"');
    expect(markup).not.toContain("/_next/image?url=");
  });
});
