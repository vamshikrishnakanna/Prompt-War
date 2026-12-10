import type { Response } from 'express';
import type { IncidentMessage } from '../../shared/domain.js';

interface ClientStream {
  id: string;
  sandboxId: string;
  res: Response;
}

export class SandboxEventBus {
  private readonly clients = new Map<string, ClientStream>();
  private onCountChange?: (total: number) => void;

  setListenerCountHandler(handler: (total: number) => void): void {
    this.onCountChange = handler;
  }

  getTotalListeners(): number {
    return this.clients.size;
  }

  subscribe(clientId: string, sandboxId: string, res: Response): () => void {
    this.clients.set(clientId, { id: clientId, sandboxId, res });
    this.onCountChange?.(this.clients.size);

    return () => {
      if (this.clients.delete(clientId)) {
        this.onCountChange?.(this.clients.size);
      }
    };
  }

  emitUpdate(sandboxId: string, message?: IncidentMessage): void {
    const eventName = message ? 'decision' : 'state';
    const payload = JSON.stringify(message ?? { sandboxId, ts: Date.now() });
    for (const client of this.clients.values()) {
      if (client.sandboxId === sandboxId) {
        client.res.write(`event: ${eventName}\ndata: ${payload}\n\n`);
      }
    }
  }
}
