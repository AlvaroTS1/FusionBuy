"use client";

/**
 * Acessibilidade compartilhada para diálogos modais (Compare/Passport/Camera).
 * Sem libs novas: foco inicial no diálogo, Tab/Shift+Tab presos dentro dele
 * (nunca escapa para o conteúdo atrás do overlay), Escape fecha, e o foco
 * volta pro elemento que abriu o modal quando ele fecha — os 3 requisitos
 * básicos de um diálogo acessível por teclado/leitor de tela.
 */
import { useEffect, useRef } from "react";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function useDialogA11y(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const container = ref.current;
    const firstFocusable = container?.querySelector<HTMLElement>(FOCUSABLE);
    (firstFocusable ?? container)?.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Tab" || !container) return;
      const focusables = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previouslyFocused?.focus({ preventScroll: true });
    };
  }, [onClose]);

  return ref;
}
