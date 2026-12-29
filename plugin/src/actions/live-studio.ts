import { action, type DidReceiveSettingsEvent, type KeyAction, type KeyDownEvent, SingletonAction, type WillAppearEvent } from "@elgato/streamdeck";
import { buildStudioPayload, STUDIO_PRESETS } from "../api/command-registry.js";
import { normalizeStudioSettings } from "../api/settings.js";
import type { StudioSettings } from "../api/types.js";
import { sessionStore, vdoClient } from "../services.js";
import { clearActionError, showActionAlert } from "./action-feedback.js";
import { setCommandIcon } from "./command-icon.js";
import { fitKeyLabel } from "./guest-label.js";
import { applyTemplateTokens } from "./guest-targeting.js";

@action({ UUID: "ninja.vdo.streamdeck.live-studio" })
export class LiveStudioAction extends SingletonAction<StudioSettings> {
	private readonly keySettings = new WeakMap<object, StudioSettings>();

	constructor() {
		super();
		let lastStudio: string | undefined;
		sessionStore.subscribe(() => {
			// Guest activity and unchanged polls don't need to redraw every scene key.
			const studio = JSON.stringify(sessionStore.getStudio());
			if (studio === lastStudio) return;
			lastStudio = studio;
			for (const key of this.actions) {
				const settings = this.keySettings.get(key);
				if (key.isKey() && settings) void this.render(key, settings);
			}
		});
	}

	override async onWillAppear(ev: WillAppearEvent<StudioSettings>): Promise<void> {
		if (ev.action.isKey()) await this.render(ev.action, ev.payload.settings);
	}

	override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<StudioSettings>): Promise<void> {
		if (ev.action.isKey()) await this.render(ev.action, ev.payload.settings);
	}

	override async onKeyDown(ev: KeyDownEvent<StudioSettings>): Promise<void> {
		const settings = normalizeStudioSettings(ev.payload.settings);
		try {
			const studio = sessionStore.getStudio();
			const payload = buildStudioPayload(settings, studio);
			if (!studio) throw new Error("Studio unavailable");
			if (typeof payload.value === "number" && payload.value > studio.scenes.length) throw new Error("Invalid Studio scene");

			const callback = await vdoClient.sendCommand(payload);
			// WebSocket-only sends have no acknowledgement. The page reports the active scene.
			if (callback.error || (callback.result !== undefined && callback.result !== true)) throw new Error("Studio command rejected");
			clearActionError(ev.action);
			if (callback.result === true) await ev.action.showOk();
		} catch (error) {
			await showActionAlert(ev.action, "command", error);
		}
	}

	private async render(key: KeyAction<StudioSettings>, raw: StudioSettings): Promise<void> {
		this.keySettings.set(key, raw);
		const settings = normalizeStudioSettings(raw);
		const studio = sessionStore.getStudio();
		const command = settings.command;
		const preset = settings.preset && Object.hasOwn(STUDIO_PRESETS, settings.preset) ? STUDIO_PRESETS[settings.preset] : undefined;
		const custom = command === "preset" && settings.preset?.startsWith("layout_");
		const layout = custom ? studio?.layouts?.find(item => item.id === settings.preset) : undefined;
		let scene = settings.scene || "";
		let heading = "Studio";
		let icon = "keyframe";
		let active = false;
		if (command === "preset") {
			heading = "Layout";
			icon = preset?.icon || "layout";
			scene = studio ? String(studio.active) : "";
			if (custom) {
				heading = studio && !layout ? "Missing" : "Custom";
				active = !!layout && settings.preset === studio?.activeLayout;
			} else {
				active = !!preset && (settings.preset === "auto" ? studio?.auto === true : settings.preset === studio?.preset);
			}
		} else if (command === "next" || command === "previous") {
			heading = command === "next" ? "Next" : "Previous";
			icon = command === "next" ? "pan-right" : "pan-left";
			scene = "";
			if (studio) {
				const count = studio.scenes.length;
				scene = String((studio.active - 1 + (command === "next" ? 1 : -1) + count) % count + 1);
			}
		} else if (command === "update") {
			heading = "Update";
			icon = "reload";
			scene = studio ? String(studio.active) : "";
		} else {
			active = !!studio && String(studio.active) === scene;
		}
		const name = /^[1-9]\d*$/.test(scene) ? studio?.scenes[Number(scene) - 1] : undefined;
		const number = scene ? "Scene " + scene : "Scene";
		let label = name || number;
		if (command === "preset") {
			label = custom ? layout?.name || "Layout" : preset?.label || "Choose";
		} else if (command === "scene" && studio) {
			if (!name) heading = "Missing";
			else if (name !== number) heading = number;
		}
		const title = settings.title
			? applyTemplateTokens(settings.title, { scene, label, state: active ? "On" : "Off" })
			: fitKeyLabel(heading) + "\n" + (command === "preset" && !custom ? label : fitKeyLabel(label));
		await setCommandIcon(key, icon, true);
		await key.setState(active ? 1 : 0);
		await key.setTitle(title);
	}
}
