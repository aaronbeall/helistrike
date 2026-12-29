import Phaser from "phaser";
import { MISSIONS } from "../catalog/missions";
import type { TestMap } from "../catalog/testMaps";
import { inspect, paintLayers, paintLegend, SIZE, type Layers, type MapPreview } from "./previewLayers";

const KEY = "test-map-preview";
const bases = ["Terrain", "Topo", "Source"] as const;
type Base = typeof bases[number];
const keys: (keyof Layers)[] = ["Tactical", "Mission", "Threat", "Navigation"];
const LEGEND_KEY = KEY + "-legend";

/** Menu-only chart compositor. No frame callback or in-flight textures. */
export class TestMapPreview {
  private texture: Phaser.Textures.CanvasTexture;
  private image: Phaser.GameObjects.Image;
  private title: Phaser.GameObjects.Text;
  private caption: Phaser.GameObjects.Text;
  private legend: Phaser.Textures.CanvasTexture;
  private notes: Phaser.GameObjects.Text;
  private buttons = new Map<string, Phaser.GameObjects.Text>();
  private preferred: Base = "Terrain";
  private layers: Layers = { Tactical: true, Mission: true, Threat: false, Navigation: false };
  private active?: TestMap;
  private request?: AbortController;
  private data?: MapPreview;
  private images = new Map<string, Promise<HTMLImageElement>>();
  private revision = 0;
  private dimensions = "";
  private baking?: AbortController;
  private readonly versions = new Map<string, number>();

  constructor(scene: Phaser.Scene, root: Phaser.GameObjects.Container) {
    const text = (x: number, y: number, size: number, color: string) => {
      const t = scene.add.text(x, y, "", { fontFamily: "Share Tech Mono, monospace", fontSize: size, color });
      root.add(t);
      return t;
    };
    const button = (name: string, x: number, y: number, width: number, run: () => void) => {
      const t = text(x, y, 14, "#e6e1cf").setText(name).setFixedSize(width, 26).setAlign("center")
        .setPadding(0, 5).setInteractive({ useHandCursor: true });
      t.on("pointerdown", run);
      this.buttons.set(name, t);
      return t;
    };
    bases.forEach((name, i) => button(name, 608 + 84 * i, 12, 80, () => {
      this.preferred = name;
      void this.render();
    }));
    text(863, 17, 13, "#b2aa96").setText("← →");
    if (import.meta.env.DEV) {
      button("Rebuild preview", 900, 12, 142, () => void this.rebuild());
    }
    button("Event log", 1047, 12, 93, () => this.notes.setVisible(!this.notes.visible));
    keys.forEach((key, i) => {
      button(key, 608 + 134 * i, 45, 130, () => {
        this.layers[key] = !this.layers[key];
        this.drawLegend();
        void this.render();
      });
    });
    this.title = text(608, 619, 13, "#e9c583").setWordWrapWidth(SIZE).setMaxLines(2);
    this.caption = text(608, 649, 13, "#e1d9c2").setWordWrapWidth(SIZE).setMaxLines(2);
    this.legend = scene.textures.createCanvas(LEGEND_KEY, 550, 146)!;
    root.add(scene.add.image(18, 491, LEGEND_KEY).setOrigin(0));
    this.drawLegend();
    this.texture = scene.textures.createCanvas(KEY, SIZE, SIZE)!;
    this.image = scene.add.image(608, 81, KEY).setOrigin(0).setInteractive();
    root.add(this.image);
    this.image.on("pointermove", (_: Phaser.Input.Pointer, x: number, y: number) => {
      if (this.data) this.caption.setText(inspect(this.data, this.layers, x, y));
    });
    this.image.on("pointerout", () => this.summary());
    this.notes = text(608, 81, 14, "#f5e2be").setFixedSize(SIZE, SIZE).setPadding(18)
      .setBackgroundColor("#111612").setLineSpacing(3).setWordWrapWidth(SIZE - 36).setVisible(false)
      .setInteractive({ useHandCursor: true }).on("pointerdown", () => this.notes.setVisible(false));
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.clear();
      scene.textures.remove(KEY);
      scene.textures.remove(LEGEND_KEY);
    });
  }

  private drawLegend() {
    paintLegend(this.legend.context, this.layers);
    this.legend.refresh();
  }

  clear() {
    this.baking?.abort();
    this.baking = undefined;
    this.resetMap();
  }

  private resetMap() {
    this.revision++;
    this.request?.abort();
    this.images.clear();
    this.active = undefined;
    this.data = undefined;
  }

  private get source() {
    const m = this.active;
    return m && (m.profile?.shapeImage ?? MISSIONS[m.mission].profile.shapeImage);
  }

  private get base() {
    return this.preferred === "Source" && !this.source ? "Terrain" : this.preferred;
  }

  cycle(dir: number) {
    const count = this.source ? 3 : 2;
    this.preferred = bases[(bases.indexOf(this.base) + dir + count) % count]!;
    void this.render();
  }

  private async rebuild() {
    const map = this.active;
    if (!map || this.baking) return;
    const button = this.buttons.get("Rebuild preview")!;
    const job = this.baking = new AbortController();
    button.setText("Baking…").setAlpha(0.6);
    try {
      const response = await fetch("/__preview/rebuild?id=" + encodeURIComponent(map.id), {
        method: "POST", headers: { "X-Preview-Bake": "1" }, signal: job.signal,
      });
      if (!response.ok) throw Error(await response.text());
      if (job.signal.aborted) return;
      this.versions.set(map.id, Date.now());
      if (this.active === map) {
        this.resetMap();
        await this.show(map);
      }
      if (!job.signal.aborted) button.setText(this.active === map ? "✓ Rebuilt" : "Rebuild preview");
    } catch (error) {
      if (!job.signal.aborted) {
        button.setText(this.active === map ? "Retry rebuild" : "Rebuild preview");
        this.caption.setText(map.id + " · " + (error instanceof Error ? error.message : "Bake failed"));
      }
    } finally {
      if (this.baking === job) {
        this.baking = undefined;
        button.setAlpha(1);
      }
    }
  }

  private asset(path: string) {
    const version = this.active && this.versions.get(this.active.id);
    return "/" + path + (version ? "?v=" + version : "");
  }

  async show(map: TestMap) {
    if (map === this.active) return;
    this.resetMap();
    if (!this.baking) this.buttons.get("Rebuild preview")?.setText("Rebuild preview").setAlpha(1);
    this.active = map;
    const { signal } = this.request = new AbortController();
    this.image.setVisible(false);
    this.notes.setVisible(false);
    this.buttons.get("Event log")!.setVisible(false);
    this.title.setText(map.craft.toUpperCase() + " · SEED " + map.seed + "    " + map.label);
    this.caption.setText("Loading chart…");
    this.controls();
    try {
      const response = await fetch(this.asset("test-maps/" + map.id + ".json"), { signal });
      const data: MapPreview = await response.json();
      if (signal.aborted) return;
      this.data = data;
      this.notes.setText([...(data.objectives.length ? ["OBJECTIVES", ...data.objectives.map(o => o.label), ""] : []), "EVENTS",
        ...data.events, "", "Click to return"].join("\n"));
      void this.render();
    } catch {
      if (!signal.aborted) this.caption.setText("Preview unavailable · run npm run maps:previews");
    }
  }

  private controls() {
    this.buttons.get("Source")!.setVisible(!!this.source);
    this.buttons.get("Event log")!.setVisible(this.layers.Mission && !!this.data?.events.length);
    for (const [name, btn] of this.buttons) {
      const on = name === this.base || this.layers[name as keyof Layers];
      btn.setBackgroundColor(on ? "#eac563" : "#30332c").setColor(on ? "#1a1b12" : "#e8e2d1");
      if (name in this.layers) btn.setText((on ? "✓ " : "+ ") + name);
    }
  }

  private load(url: string) {
    let promise = this.images.get(url);
    if (!promise) {
      const img = new Image();
      img.src = this.asset(url);
      promise = img.decode().then(() => img);
      this.images.set(url, promise);
    }
    return promise;
  }

  private async render() {
    this.controls();
    this.notes.setVisible(false);
    if (!this.active || !this.data) return;
    const revision = ++this.revision;
    const path = "test-maps/" + this.active.id;
    const url = this.base === "Source" ? this.source!.url : this.base === "Topo" ? this.data.topo : path + "-terrain.webp";
    try {
      const [base, nav] = await Promise.all([this.load(url), this.layers.Navigation ? this.load(path + "-nav.png") : undefined]);
      if (revision !== this.revision) return;
      this.dimensions = base.naturalWidth + " × " + base.naturalHeight;
      paintLayers(this.texture.context, base, nav, this.data, this.layers);
      this.texture.refresh();
      this.image.setVisible(true);
      this.summary();
    } catch {
      if (revision === this.revision) {
        this.image.setVisible(false);
        this.caption.setText("Image unavailable · run npm run maps:previews");
      }
    }
  }

  private summary() {
    if (!this.data) return;
    const source = this.source;
    const info = this.base === "Source" && source
      ? (source.mode === "height" ? "Heightmap" : "Color map") + " · " + source.url + " · " + this.dimensions
      : this.data.markers.length + " placements · " + this.data.objectives.length + " objectives";
    this.caption.setText(info + "    /    Hover to inspect");
  }
}
