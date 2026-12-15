/**
 * Confirmations inside the page.
 *
 * The browser's own `confirm()` is ignored when the app runs inside a Claude
 * artifact, which would make every "Eliminar" silently do nothing. This one is
 * drawn by the app, so it behaves the same everywhere.
 */
import { useEffect, useState } from "react";
import { Modal } from "./components/shared";

interface Pending { message: string; resolve: (yes: boolean) => void }
let show: ((p: Pending) => void) | null = null;

export function ask(message: string): Promise<boolean> {
  // Before the host has mounted nothing is on screen to answer.
  if (!show) return Promise.resolve(false);
  return new Promise((resolve) => show?.({ message, resolve }));
}

export function DialogHost() {
  const [pending, setPending] = useState<Pending | null>(null);
  useEffect(() => {
    show = setPending;
    return () => { show = null; };
  }, []);
  if (!pending) return null;
  const answer = (yes: boolean) => { pending.resolve(yes); setPending(null); };
  return (
    <Modal title="Confirmar" onClose={() => answer(false)}>
      <p>{pending.message}</p>
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <button className="btn" onClick={() => answer(false)}>Cancelar</button>
        <button className="btn primary" autoFocus onClick={() => answer(true)}>Continuar</button>
      </div>
    </Modal>
  );
}
