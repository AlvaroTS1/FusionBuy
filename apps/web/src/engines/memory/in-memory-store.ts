/**
 * Fusion Memory Engine · InMemoryStore
 * Implementação da porta MemoryStore para testes e execução server-side.
 * (O adapter de localStorage vive no lado cliente — src/lib/memory-client.ts.)
 */
import { emptySnapshot, type MemorySnapshot, type MemoryStore } from "./types";

export class InMemoryStore implements MemoryStore {
  private snapshot: MemorySnapshot;

  constructor(initial?: MemorySnapshot) {
    this.snapshot = initial ?? emptySnapshot();
  }

  load(): MemorySnapshot {
    // Cópia rasa defensiva das listas de topo.
    return {
      history: [...this.snapshot.history],
      favorites: [...this.snapshot.favorites],
      collections: [...this.snapshot.collections],
      preferences: this.snapshot.preferences,
      viewed: [...this.snapshot.viewed],
      comparisons: [...this.snapshot.comparisons],
    };
  }

  save(snapshot: MemorySnapshot): void {
    this.snapshot = snapshot;
  }
}
