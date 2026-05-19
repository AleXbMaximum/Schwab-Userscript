// Variable-height windowed list for news cards.
//
// Inspired by AmexOfferMax's VirtualTable, but news cards have free-form
// heights (title wraps, summary present/absent, badge row wraps), so we
// can't rely on a fixed rowHeight. Instead we measure each rendered card,
// cache its height keyed by item id (so values survive sort/filter
// re-renders), and recompute prefix sums when measurements change. A
// ResizeObserver keeps cached heights in sync if a card later changes
// size (e.g., NEW badge gets removed on hover-to-mark-read).

const DEFAULT_ESTIMATED_HEIGHT = 120;
const DEFAULT_BUFFER_PX = 240;
const DEFAULT_GAP = 8;

export interface VirtualNewsListOptions<T> {
  scrollContainer: HTMLElement;
  renderItem: (item: T, index: number) => HTMLElement;
  getItemKey: (item: T) => string;
  estimatedHeight?: number;
  bufferPx?: number;
  gap?: number;
}

export class VirtualNewsList<T> {
  private readonly scrollContainer: HTMLElement;
  private readonly renderItem: (item: T, index: number) => HTMLElement;
  private readonly getItemKey: (item: T) => string;
  private readonly estimatedHeight: number;
  private readonly bufferPx: number;
  private readonly gap: number;

  private readonly viewport: HTMLElement;
  private readonly spacer: HTMLElement;

  private items: T[] = [];
  private keys: string[] = [];
  private heightByKey: Map<string, number> = new Map();
  private offsets: number[] = [0];
  private rendered: Map<string, HTMLElement> = new Map();
  private elToKey: WeakMap<Element, string> = new WeakMap();

  private resizeObserver: ResizeObserver | null = null;
  private rafScheduled = false;
  private destroyed = false;

  private readonly scrollHandler: () => void;
  private readonly windowResizeHandler: () => void;

  constructor(opts: VirtualNewsListOptions<T>) {
    this.scrollContainer = opts.scrollContainer;
    this.renderItem = opts.renderItem;
    this.getItemKey = opts.getItemKey;
    this.estimatedHeight = opts.estimatedHeight ?? DEFAULT_ESTIMATED_HEIGHT;
    this.bufferPx = opts.bufferPx ?? DEFAULT_BUFFER_PX;
    this.gap = opts.gap ?? DEFAULT_GAP;

    this.viewport = document.createElement("div");
    this.viewport.style.cssText = "position: relative; width: 100%;";

    this.spacer = document.createElement("div");
    this.spacer.style.cssText = "width: 100%; height: 0px; pointer-events: none;";
    this.viewport.appendChild(this.spacer);

    this.scrollHandler = () => this.schedule();
    this.windowResizeHandler = () => this.schedule();
    this.scrollContainer.addEventListener("scroll", this.scrollHandler, {
      passive: true,
    });
    window.addEventListener("resize", this.windowResizeHandler, {
      passive: true,
    });

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver((entries) =>
        this.handleResize(entries),
      );
      // Observe the scroll container so that show/hide (display:none on a
      // collapsible parent) or layout reflows re-trigger a window
      // recomputation; pure scroll/resize listeners miss those.
      this.resizeObserver.observe(this.scrollContainer);
    }
  }

  getElement(): HTMLElement {
    return this.viewport;
  }

  setItems(items: T[], opts?: { preserveScroll?: boolean }): void {
    // Anchor-based scroll preservation. When the data layer pushes a fresh
    // list (new news arrived), we don't want the user to be yanked back to
    // the top. Snapshot the topmost visible rendered card and the scroll
    // state *before* we mutate keys/offsets, so we can re-pin that same
    // card to its old screen position after the recompute.
    let anchor: {
      key: string;
      oldOffset: number;
      oldScrollTop: number;
    } | null = null;

    if (
      opts?.preserveScroll &&
      this.scrollContainer.clientHeight > 0 &&
      this.scrollContainer.scrollTop > 5 &&
      this.keys.length > 0 &&
      this.rendered.size > 0
    ) {
      const containerRect = this.scrollContainer.getBoundingClientRect();
      let bestKey: string | null = null;
      let bestScore = Number.POSITIVE_INFINITY;
      for (const [key, el] of this.rendered) {
        const delta = el.getBoundingClientRect().top - containerRect.top;
        // Prefer the topmost card that is still visible (smallest positive
        // delta); fall back to the closest above the fold if everything's
        // scrolled above.
        const score = delta >= 0 ? delta : -delta + 1e6;
        if (score < bestScore) {
          bestScore = score;
          bestKey = key;
        }
      }
      if (bestKey !== null) {
        const oldIndex = this.keys.indexOf(bestKey);
        if (oldIndex >= 0) {
          anchor = {
            key: bestKey,
            oldOffset: this.offsets[oldIndex],
            oldScrollTop: this.scrollContainer.scrollTop,
          };
        }
      }
    }

    this.items = items;
    this.keys = items.map((it) => this.getItemKey(it));

    // Drop height entries for items no longer present so the map doesn't
    // grow unbounded across days of news churn.
    const keySet = new Set(this.keys);
    for (const k of Array.from(this.heightByKey.keys())) {
      if (!keySet.has(k)) this.heightByKey.delete(k);
    }

    // Unmount cards that fell out of the new list (e.g., filter changed).
    for (const [k, el] of Array.from(this.rendered.entries())) {
      if (!keySet.has(k)) {
        this.resizeObserver?.unobserve(el);
        el.remove();
        this.rendered.delete(k);
      }
    }

    this.recomputeOffsets();

    if (!opts?.preserveScroll) {
      // Match the prior `innerHTML = ""` behavior, which collapsed scroll
      // height and effectively jumped to top.
      this.scrollContainer.scrollTop = 0;
    } else if (anchor !== null) {
      const newIndex = this.keys.indexOf(anchor.key);
      if (newIndex >= 0) {
        const newOffset = this.offsets[newIndex];
        this.scrollContainer.scrollTop = Math.max(
          0,
          anchor.oldScrollTop + (newOffset - anchor.oldOffset),
        );
      }
    }
    // else (preserveScroll true, no anchor): user was at the top or the
    // list was empty — leave scrollTop alone so prepended items naturally
    // come into view.

    this.update();
  }

  destroy(): void {
    this.destroyed = true;
    this.scrollContainer.removeEventListener("scroll", this.scrollHandler);
    window.removeEventListener("resize", this.windowResizeHandler);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    for (const el of this.rendered.values()) el.remove();
    this.rendered.clear();
    this.viewport.remove();
  }

  private schedule(): void {
    if (this.rafScheduled || this.destroyed) return;
    this.rafScheduled = true;
    requestAnimationFrame(() => {
      this.rafScheduled = false;
      if (!this.destroyed) this.update();
    });
  }

  private recomputeOffsets(): void {
    const n = this.keys.length;
    const offsets = new Array<number>(n + 1);
    offsets[0] = 0;
    for (let i = 0; i < n; i++) {
      const h = this.heightByKey.get(this.keys[i]) ?? this.estimatedHeight;
      offsets[i + 1] = offsets[i] + h + this.gap;
    }
    this.offsets = offsets;
    // Trim the trailing gap from total height so we don't reserve dead
    // space below the last card.
    const total = n > 0 ? offsets[n] - this.gap : 0;
    this.spacer.style.height = `${Math.max(0, total)}px`;
  }

  private update(): void {
    if (this.destroyed) return;

    if (this.keys.length === 0) {
      for (const [k, el] of Array.from(this.rendered.entries())) {
        this.resizeObserver?.unobserve(el);
        el.remove();
        this.rendered.delete(k);
      }
      return;
    }

    // Use bounding rects so we don't depend on the scroll container being
    // an `offsetParent` (most of our scroll containers aren't positioned,
    // which made the prior `offsetTop` math drift by hundreds of pixels).
    const containerRect = this.scrollContainer.getBoundingClientRect();
    const viewportRect = this.viewport.getBoundingClientRect();

    const visibleTopInViewport = containerRect.top - viewportRect.top;
    const visibleBottomInViewport = containerRect.bottom - viewportRect.top;

    const total = this.offsets[this.offsets.length - 1] ?? 0;
    const visibleTop = Math.max(
      0,
      Math.min(total, visibleTopInViewport - this.bufferPx),
    );
    const visibleBottom = Math.max(
      0,
      Math.min(total, visibleBottomInViewport + this.bufferPx),
    );

    const start = this.findIndexAt(visibleTop);
    const end = Math.min(
      this.keys.length,
      this.findIndexAt(visibleBottom) + 1,
    );

    const visibleKeys = new Set<string>();
    for (let i = start; i < end; i++) visibleKeys.add(this.keys[i]);

    for (const [k, el] of Array.from(this.rendered.entries())) {
      if (!visibleKeys.has(k)) {
        this.resizeObserver?.unobserve(el);
        el.remove();
        this.rendered.delete(k);
      }
    }

    for (let i = start; i < end; i++) {
      const key = this.keys[i];
      let el = this.rendered.get(key);
      if (!el) {
        el = this.renderItem(this.items[i], i);
        el.style.position = "absolute";
        el.style.left = "0";
        el.style.right = "0";
        this.rendered.set(key, el);
        this.elToKey.set(el, key);
        this.viewport.appendChild(el);
        this.resizeObserver?.observe(el);
      }
      el.style.top = `${this.offsets[i]}px`;
    }

    // After mounting, take a measurement pass. Estimated heights are
    // almost always wrong on the first paint of a new item; updating now
    // (instead of waiting for the ResizeObserver tick) keeps the spacer
    // close to truthful and avoids end-of-list "phantom" scrollbar
    // travel.
    this.measureRendered();
  }

  private measureRendered(): void {
    let dirty = false;
    for (const [key, el] of this.rendered) {
      const measured = el.offsetHeight;
      if (measured <= 0) continue;
      const prev = this.heightByKey.get(key);
      if (prev !== measured) {
        this.heightByKey.set(key, measured);
        dirty = true;
      }
    }
    if (dirty) {
      this.recomputeOffsets();
      this.repositionRendered();
      // Heights changed → visible window may have shifted. Schedule one
      // more pass so newly-uncovered items get mounted next frame.
      this.schedule();
    }
  }

  private repositionRendered(): void {
    const keyToIndex = new Map<string, number>();
    for (let i = 0; i < this.keys.length; i++) keyToIndex.set(this.keys[i], i);
    for (const [key, el] of this.rendered) {
      const i = keyToIndex.get(key);
      if (i === undefined) continue;
      el.style.top = `${this.offsets[i]}px`;
    }
  }

  private findIndexAt(offset: number): number {
    const n = this.keys.length;
    if (n === 0) return 0;
    let lo = 0;
    let hi = n;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.offsets[mid + 1] <= offset) lo = mid + 1;
      else hi = mid;
    }
    return Math.max(0, Math.min(n - 1, lo));
  }

  private handleResize(entries: ResizeObserverEntry[]): void {
    if (this.destroyed) return;
    let cardsDirty = false;
    let containerResized = false;
    for (const entry of entries) {
      if (entry.target === this.scrollContainer) {
        containerResized = true;
        continue;
      }
      const key = this.elToKey.get(entry.target);
      if (!key) continue;
      // Use offsetHeight (not contentRect) so border/padding land in the
      // measurement, matching how we lay out cards in the viewport.
      const measured = (entry.target as HTMLElement).offsetHeight;
      if (measured <= 0) continue;
      const prev = this.heightByKey.get(key);
      if (prev !== measured) {
        this.heightByKey.set(key, measured);
        cardsDirty = true;
      }
    }
    if (cardsDirty) {
      this.recomputeOffsets();
      this.repositionRendered();
    }
    if (cardsDirty || containerResized) this.schedule();
  }
}
