// Cliente mínimo del Chrome DevTools Protocol (paso 49; compartido desde el paso 51): maneja un Chrome o Edge sin ventana
// con el WebSocket de Node, sin dependencias. Lo usan scripts/record-demo.ts y la prueba e2e de «Check your backtest»
// (test/demo/check-page.test.ts).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Espera a que el navegador escriba el puerto de depuración en su perfil, hasta 30 s. En los runners de GitHub, Chrome
 * tarda entre 3 y 15 s en arrancar según la carga; con 10 s, Pages fallaba a veces sin que nada estuviera roto.
 */
export async function devToolsPort(profile: string): Promise<number> {
  const file = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 300; i++) {
    if (existsSync(file)) {
      const port = Number(readFileSync(file, 'utf8').split('\n')[0]);
      if (Number.isInteger(port) && port > 0) return port;
    }
    await delay(100);
  }
  throw new Error('el navegador no abrió el puerto de depuración');
}

export type Handler = (params: Record<string, unknown>) => void;

export class Cdp {
  #ws: WebSocket;
  #next = 1;
  #pending = new Map<number, { resolve: (value: Record<string, unknown>) => void; reject: (error: Error) => void }>();
  #handlers = new Map<string, Handler>();

  private constructor(ws: WebSocket) {
    this.#ws = ws;
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data)) as { id?: number; method?: string; params?: Record<string, unknown>; result?: Record<string, unknown>; error?: { message: string } };
      if (msg.id === undefined) {
        if (msg.method !== undefined) this.#handlers.get(msg.method)?.(msg.params ?? {});
        return;
      }
      const waiter = this.#pending.get(msg.id);
      if (waiter === undefined) return;
      this.#pending.delete(msg.id);
      if (msg.error !== undefined) waiter.reject(new Error(msg.error.message));
      else waiter.resolve(msg.result ?? {});
    });
  }

  static async open(url: string): Promise<Cdp> {
    const ws = new WebSocket(url);
    await new Promise<void>((resolve, reject) => {
      ws.addEventListener('open', () => resolve(), { once: true });
      ws.addEventListener('error', () => reject(new Error('no se pudo conectar con el navegador')), { once: true });
    });
    return new Cdp(ws);
  }

  on(method: string, handler: Handler): void {
    this.#handlers.set(method, handler);
  }

  send(method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    const id = this.#next++;
    this.#ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.#pending.set(id, { resolve, reject }));
  }

  close(): void {
    this.#ws.close();
  }
}
