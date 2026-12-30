export class ApiError extends Error {
  /** `body` is the whole answer: some refusals say what to do instead. */
  constructor(readonly status: number, readonly code: string, readonly body: unknown = null) {
    super(code);
  }
}

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  const photo = body instanceof Blob ? body : null;
  const text = body === undefined || photo ? undefined : JSON.stringify(body);
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': photo?.type ?? 'application/json' },
      body: photo ?? text,
      // A change made while closing the page must still arrive. Browsers allow it only for small requests.
      keepalive: text !== undefined && text.length < 10_000,
      // When the Wi-Fi drops, a request can stay open for minutes.
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new ApiError(0, 'offline');
  }
  if (!response.ok) {
    const error = (await response.json().catch(() => null)) as { code?: string } | null;
    throw new ApiError(response.status, error?.code ?? 'server_error', error);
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
  not_yours: 'Puoi annullare solo le tue azioni.',
  operation_not_found: 'Non c’è niente da annullare.',
  person_not_found: 'Il tuo nome non c’è più. Sceglilo di nuovo.',
  piece_taken: 'Questo pezzo lo sta già cercando qualcun altro.',
  already_undone: 'Questa azione è già stata annullata.',
  set_built: 'Il set risulta montato, quindi non riceve pezzi.',
  invalid_photo: 'Questa foto non si può leggere. Scattane un’altra.',
  import_running: 'Il catalogo si sta già aggiornando.',
};

/** The server did not answer: the same request can be sent again. */
export const isOffline = (error: unknown) => error instanceof ApiError && (error.status === 0 || (error.status >= 502 && error.status <= 504));

export function errorMessage(error: unknown): string {
  const code = error instanceof ApiError ? error.code : '';
  return messages[code] ?? 'Qualcosa non ha funzionato. Riprova.';
}
