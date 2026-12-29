export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'offline');
  }
  if (!response.ok) {
    const error = (await response.json().catch(() => null)) as { code?: string } | null;
    throw new ApiError(response.status, error?.code ?? 'server_error');
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

const messages: Record<string, string> = {
  offline: 'Il server non risponde. Controlla di essere collegato alla rete di casa.',
  set_not_found: 'Questo set non c’è.',
  catalog_empty: 'Il catalogo dei set non è ancora stato scaricato.',
  invalid_number: 'Il numero può contenere solo lettere, cifre, punti e trattini.',
  slot_taken: 'Questo pezzo è già completo: qualcun altro lo ha appena contato. Ho aggiornato i numeri.',
  already_moved: 'Non si può: questi pezzi sono già stati tolti o contati di nuovo. Ho aggiornato i numeri.',
  already_undone: 'Questa azione è già stata annullata.',
  set_built: 'Il set risulta montato, quindi non riceve pezzi.',
  import_running: 'Il catalogo si sta già aggiornando.',
};

export function errorMessage(error: unknown): string {
  const code = error instanceof ApiError ? error.code : '';
  return messages[code] ?? 'Qualcosa non ha funzionato. Riprova.';
}
