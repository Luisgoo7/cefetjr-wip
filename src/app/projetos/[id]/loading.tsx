"use client";

import { ViewTransition } from "react";
import { useParams } from "next/navigation";
import { Esqueleto } from "@/components/Esqueleto";

/** O quadro da logo tem o mesmo nome de transição do card do painel: a logo "voa" até aqui enquanto o projeto carrega. */
export default function Carregando() {
  const { id } = useParams<{ id: string }>();
  return (
    <Esqueleto forma="listas" logo={
      <ViewTransition name={`logo-${id}`} share="morph" default="none">
        <div className="bg-linha shrink-0 w-16 h-16 sm:w-28 sm:h-28 rounded-[14px] sm:rounded-[20px]" />
      </ViewTransition>
    } />
  );
}
