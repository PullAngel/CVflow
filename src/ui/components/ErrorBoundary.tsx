import { Component, type ErrorInfo, type ReactNode } from "react";

/**
 * Catches render-time crashes so a single broken view never blanks the whole
 * app. Wrapped around each page individually rather than the shell: if the
 * history view throws, the user can still switch tabs and keep working.
 *
 * Nothing is reported anywhere — no telemetry, by design. The message is
 * shown locally so the user can copy it into a GitHub issue if they choose.
 */
interface Props { children: ReactNode; label: string }
interface State { error: Error | null }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Kept to the local console only; useful when a user reproduces a bug
    // with devtools open and pastes the trace into an issue.
    console.error(`[CVFlow] Error en ${this.props.label}:`, error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="card" role="alert">
        <h2>Algo falló en esta pantalla</h2>
        <p className="muted small">
          El resto de la aplicación sigue funcionando y tus datos están intactos: todo se guarda
          en tu dispositivo. Puedes reintentar o cambiar de pestaña.
        </p>
        <pre className="small" style={{ whiteSpace: "pre-wrap", overflowX: "auto", opacity: 0.7 }}>
          {error.message}
        </pre>
        <div className="row">
          <button className="btn" onClick={() => this.setState({ error: null })}>Reintentar</button>
          <button
            className="btn ghost"
            onClick={() => void navigator.clipboard?.writeText(`${this.props.label}: ${error.message}\n${error.stack ?? ""}`)}
          >
            Copiar detalle
          </button>
        </div>
      </div>
    );
  }
}
