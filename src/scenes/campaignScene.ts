import Phaser from "phaser";
import { PAINT_IDS, type Paint } from "../catalog/camo";
import { CHAPTERS, type Difficulty } from "../catalog/campaign";
import { beginCampaign, campaignSave, saved, saveFailed, selectFlight } from "../persist/campaignStore";
import { available, newCampaign, validFlight, type CampaignFlight, type Debrief } from "../sim/campaign";
import type { CraftKind } from "../sim/crafts";

import { drawPaintOptions } from "../ui/paintOptions";
import { bindBriefingHighlights, campaignPage, levels, type CampaignPage } from "../ui/campaignPages";
import { FieldManual } from "../ui/fieldManual";
import css from "../ui/campaign.css?inline";

/** Campaign navigation, aircraft assignment and the transition into a scored flight. */
export class CampaignScene extends Phaser.Scene {
  private page!: CampaignPage;
  private flight!: CampaignFlight;
  private report?: Debrief;
  private panel!: HTMLDivElement;
  private manual?: FieldManual;
  private previous: CampaignPage = "sector";
  private leaving = false;

  constructor() {
    super("campaign");
  }
  preload() {
    if (!this.textures.exists("okafor")) this.load.image("okafor", "artwork/okafor.png");
  }
  create(data: { debrief?: Debrief }) {
    this.leaving = false;
    this.previous = "sector";
    this.report = data?.debrief;
    this.input.setDefaultCursor("default");
    const state = campaignSave();
    this.page = this.report ? "debrief" : state ? "sector" : "new";
    this.restore();
    const host = document.createElement("div");
    host.id = "campaign";
    const root = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = css;
    this.panel = document.createElement("div");
    this.panel.style.height = "100%";
    root.append(style, this.panel);
    document.body.append(host);
    const align = () => {
      const rect = this.game.canvas.getBoundingClientRect();
      host.style.left = rect.left + "px";
      host.style.top = rect.top + "px";
      host.style.transform = "scale(" + rect.width / 1280 + "," + rect.height / 720 + ")";
    };
    align();
    this.scale.on("resize", align);
    const observer = new ResizeObserver(align);
    observer.observe(this.game.canvas);
    this.panel.onclick = (e) => {
      const b = (e.target as Element).closest<HTMLButtonElement>("button[data-action]");
      if (b && !b.disabled) this.act(b.dataset.action!);
    };
    const keys = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      e.stopImmediatePropagation();
      if (this.manual?.isOpen) {
        e.preventDefault();
        if (e.repeat) return;
        if (e.key === "Escape" || e.key.toLowerCase() === "h") this.manual.close();
        else if (e.key === "ArrowUp" || e.key === "ArrowDown") this.manual.nudgeFocus(e.key === "ArrowUp" ? -1 : 1);
        else if (e.key === "ArrowLeft" || e.key === "ArrowRight") this.manual.nudgeTip(e.key === "ArrowLeft" ? -1 : 1);
        else if (e.key === "Enter" || e.key === " ") this.manual.activateFocus();
        return;
      }
      if (e.repeat || e.key === "Tab") return;
      if (e.key === "Escape") {
        e.preventDefault();
        this.act("back");
      }
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        const active = root.activeElement as HTMLButtonElement | null;
        (active ?? this.panel.querySelector<HTMLButtonElement>(".primary"))?.click();
      }
      if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        const list = Array.from(this.panel.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
        const at = list.indexOf(root.activeElement as HTMLButtonElement);
        const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
        list[at === -1 ? 0 : (at + step + list.length) % list.length]?.focus();
      }
    };
    window.addEventListener("keydown", keys, true);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", align);
      observer.disconnect();
      window.removeEventListener("keydown", keys, true);
      this.manual = undefined;
      host.remove();
    });
    this.show(this.page);
  }

  private restore() {
    const state = campaignSave() ?? newCampaign("regular");
    this.flight = { chapter: state.selected, craft: state.craft, paint: state.paint, difficulty: state.difficulty };
  }

  private show(page: CampaignPage) {
    const refresh = page === this.page && !!this.panel.firstElementChild;
    const focused = (this.panel.getRootNode() as ShadowRoot).activeElement as HTMLElement | null;
    this.page = page;
    this.panel.innerHTML = campaignPage(page, campaignSave() ?? newCampaign("regular"), this.flight, this.report);
    if (page === "briefing") bindBriefingHighlights(this.panel);
    if (page === "hangar") drawPaintOptions(this.panel, this.textures, this.flight.craft);
    if (refresh) {
      this.panel.querySelector("main")!.classList.add("refresh");
      if (focused?.dataset.action) this.panel.querySelector<HTMLButtonElement>(`[data-action="${focused.dataset.action}"]`)?.focus();
    }
    const status = this.panel.querySelector<HTMLElement>(".save")!;
    if (campaignSave())
      void saved().then(() => {
        if (!status.isConnected) return;
        status.textContent = saveFailed() ? "SAVE UNAVAILABLE · SESSION ONLY" : "✓ SAVED";
        if (saveFailed()) status.style.color = "#ffac89";
      });
  }

  private choose(chapter: number) {
    if (!available(campaignSave()!, chapter)) return;
    if (this.flight.chapter !== chapter)
      this.flight = { ...this.flight, chapter, craft: CHAPTERS[chapter]!.sortie!.intended };
    selectFlight(this.flight);
  }

  private deploy() {
    if (!validFlight(campaignSave()!, this.flight)) return;
    this.leaving = true;
    selectFlight(this.flight);
    this.scene.start("load", { campaign: this.flight });
  }

  private act(action: string) {
    if (this.leaving) return;
    const [cmd, value] = action.split(":");
    switch (cmd) {
      case "back":
        if (this.page === "sector" || this.page === "new") {
          this.leaving = true;
          this.scene.start("menu", {});
          return;
        }
        this.restore();
        return this.show(this.page === "hangar" ? this.previous : "sector");
      case "level":
        if (levels.includes(value as Difficulty)) this.flight.difficulty = value as Difficulty;
        return this.show(this.page);
      case "accept":
        if (this.page === "new" || this.page === "reset") beginCampaign(this.flight.difficulty);
        else selectFlight(this.flight);
        this.restore();
        return this.show("sector");
      case "reset":
      case "difficulty":
      case "sector":
      case "briefing":
        return this.show(cmd);
      case "hangar":
        this.previous = this.page;
        if (this.page === "debrief") this.choose(this.report!.report.chapter);
        return this.show("hangar");
      case "node":
        this.choose(Number(value));
        return this.show("sector");
      case "inspect": {
        if (this.page !== "hangar" || !value) return;
        const root = this.panel.getRootNode() as ShadowRoot;
        const host = root.host as HTMLElement;
        this.manual ??= new FieldManual(this, {
          onToggle: (open) => {
            host.style.display = open ? "none" : "";
            if (!open) this.panel.querySelector<HTMLButtonElement>("[data-inspected]")?.focus();
          },
        });
        this.panel.querySelector("[data-inspected]")?.removeAttribute("data-inspected");
        this.panel.querySelector(`[data-action="${action}"]`)?.setAttribute("data-inspected", "");
        this.manual.toggle(true, this.flight.craft,
          value === "stats" || value === "preview" || value === "cm" ? { kind: value } : { kind: "weapon", slot: Number(value) }
        );
        return;
      }
      case "craft":
      case "paint": {
        const chosen = { ...this.flight };
        if (cmd === "craft") chosen.craft = value as CraftKind;
        else if (PAINT_IDS.includes(value as Paint)) chosen.paint = value as Paint;
        else return;
        if (validFlight(campaignSave()!, chosen)) {
          this.flight = chosen;
          selectFlight(chosen);
        }
        return this.show("hangar");
      }
      case "next":
        this.choose(this.report!.report.chapter + 1);
        return this.show("briefing");
      case "retry": {
        const { chapter, craft, paint, difficulty } = this.report!.report;
        this.flight = { chapter, craft, paint, difficulty };
        return this.deploy();
      }
      case "deploy":
        return this.deploy();
    }
  }
}
