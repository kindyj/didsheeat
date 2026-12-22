/** What the app asks of the device it runs on, apart from the network and the storage. */
export interface Device {
  nowMs(): number;
  /** Minutes ahead of UTC at an instant: -300 in New York in winter. */
  utcOffsetMinsAt(at_ms: number): number;
  /** Calls `tick` again and again until the function it returns is called. */
  every(period_ms: number, tick: () => void): () => void;
  /** An id for something made here. */
  makeId(): string;
}
