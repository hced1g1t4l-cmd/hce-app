"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CardMidia } from "@/components/site/midia-card";
import type { MidiaCard } from "@/lib/na-midia";

// Carrossel da seção "Na Mídia" (BAC_140).
//
// Rolagem horizontal nativa com scroll-snap: funciona com toque, trackpad e
// teclado sem JS. Os botões e a barra de progresso são um reforço.
//
// Volume de cards:
//  - poucos (cabem na largura): sem setas, cards centralizados, igual ao grid
//    anterior — não sobra card órfão nem controle inútil;
//  - muitos: setas + contador "n de N" + barra de progresso, e o carrossel segue
//    leve porque só o trilho rola (nenhum card é desmontado).
// Em telas estreitas cada card ocupa ~85% da largura, deixando o próximo
// "espiar" na borda para indicar que há mais conteúdo.

export function CarrosselMidia({ itens }: { itens: MidiaCard[] }) {
  const trilho = useRef<HTMLDivElement>(null);
  const [transborda, setTransborda] = useState(false);
  const [noInicio, setNoInicio] = useState(true);
  const [noFim, setNoFim] = useState(true);
  const [progresso, setProgresso] = useState(0);
  const [atual, setAtual] = useState(1);

  const medir = useCallback(() => {
    const el = trilho.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setTransborda(max > 2);
    setNoInicio(el.scrollLeft <= 2);
    setNoFim(el.scrollLeft >= max - 2);
    setProgresso(max > 0 ? Math.min(1, Math.max(0, el.scrollLeft / max)) : 0);

    // Card mais próximo da borda esquerda = "n" do contador.
    const filhos = Array.from(el.children) as HTMLElement[];
    let melhor = 0;
    let menorDist = Infinity;
    filhos.forEach((f, i) => {
      const d = Math.abs(f.offsetLeft - el.offsetLeft - el.scrollLeft);
      if (d < menorDist) {
        menorDist = d;
        melhor = i;
      }
    });
    setAtual(melhor + 1);
  }, []);

  useEffect(() => {
    const el = trilho.current;
    if (!el) return;
    medir();
    el.addEventListener("scroll", medir, { passive: true });
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", medir);
      ro.disconnect();
    };
  }, [medir, itens.length]);

  function mover(dir: -1 | 1) {
    const el = trilho.current;
    if (!el) return;
    const primeiro = el.firstElementChild as HTMLElement | null;
    const passo = primeiro ? primeiro.offsetWidth + 24 : el.clientWidth * 0.8;
    // Avança de 1 em 1 card no mobile e de "página" em telas largas.
    const cards = Math.max(1, Math.floor(el.clientWidth / passo));
    el.scrollBy({ left: dir * passo * cards, behavior: "smooth" });
  }

  return (
    <div
      role="region"
      aria-roledescription="carrossel"
      aria-label="Conteúdos na mídia"
    >
      <div
        ref={trilho}
        tabIndex={0}
        aria-label="Lista de conteúdos, role para os lados para ver mais"
        className={`flex snap-x snap-mandatory gap-6 overflow-x-auto scroll-smooth px-1 pt-2 pb-6 [-ms-overflow-style:none] [scrollbar-width:none] motion-reduce:scroll-auto focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-amber [&::-webkit-scrollbar]:hidden ${
          transborda ? "" : "justify-center"
        }`}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") {
            e.preventDefault();
            mover(1);
          } else if (e.key === "ArrowLeft") {
            e.preventDefault();
            mover(-1);
          }
        }}
      >
        {itens.map((item, i) => (
          <div
            key={item.id}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} de ${itens.length}`}
            className="flex w-[85%] shrink-0 snap-start sm:w-[360px] [&>article]:w-full"
          >
            <CardMidia item={item} semReveal />
          </div>
        ))}
      </div>

      {transborda && (
        <div className="mt-2 flex items-center gap-4">
          <div
            aria-hidden
            className="h-1 flex-1 overflow-hidden rounded-full bg-line"
          >
            <div
              className="h-full rounded-full bg-brand-amber transition-[width] duration-200 motion-reduce:transition-none"
              style={{
                width: `${Math.max(8, 100 / itens.length, progresso * 100)}%`,
              }}
            />
          </div>

          <p className="shrink-0 font-display text-sm text-muted" aria-live="polite">
            <span className="font-semibold text-brand-blue">{atual}</span> de{" "}
            {itens.length}
          </p>

          <div className="flex shrink-0 gap-2">
            <BotaoSeta dir="anterior" desabilitado={noInicio} onClick={() => mover(-1)} />
            <BotaoSeta dir="proximo" desabilitado={noFim} onClick={() => mover(1)} />
          </div>
        </div>
      )}
    </div>
  );
}

function BotaoSeta({
  dir,
  desabilitado,
  onClick,
}: {
  dir: "anterior" | "proximo";
  desabilitado: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={desabilitado}
      aria-label={dir === "anterior" ? "Conteúdo anterior" : "Próximo conteúdo"}
      className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-white text-brand-blue shadow-brand transition-colors hover:border-brand-amber hover:text-brand-amber-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-amber disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-line disabled:hover:text-brand-blue"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
        className={`h-5 w-5 ${dir === "anterior" ? "rotate-180" : ""}`}
      >
        <path d="M5 12h14" />
        <path d="m13 6 6 6-6 6" />
      </svg>
    </button>
  );
}
