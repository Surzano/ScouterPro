/** A mounted screen. `destroy` releases listeners, timers and video resources. */
export interface Screen {
  el: HTMLElement;
  destroy(): void;
}
