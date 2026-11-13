"use client";

import { useEffect, useRef } from "react";

/** Dentro de una fila con scroll horizontal: trae a la vista el link activo. */
export function ScrollActiveIntoView({ activeKey }: { activeKey: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    ref.current?.parentElement
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [activeKey]);

  return <span ref={ref} hidden />;
}
