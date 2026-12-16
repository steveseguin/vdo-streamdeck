import { clearActionError, KeyConfirmations, showActionAlert } from "./action-feedback.js";
import { setCommandIcon } from "./command-icon.js";
import { action, type KeyAction, type KeyDownEvent, SingletonAction, type DidReceiveSettingsEvent, type WillAppearEvent, type WillDisappearEvent } from "@elgato/streamdeck";
import { buildGuestCommandPayload, getGuestCommandDefinition } from "../api/command-registry.js";
import { normalizeGuestCommandSettings } from "../api/settings.js";
import type { GuestCommandSettings, StreamChoice, StreamState } from "../api/types.js";
import { selectedTargetStore, sessionStore, vdoClient } from "../services.js";
import { renderGuestTitle, resolveGuestTargetChoice, resolveGuestTargetValue } from "./guest-targeting.js";
import { fitKeyLabel } from "./guest-label.js";

@action({ UUID: "ninja.vdo.streamdeck.guest-command" })
export class GuestCommandAction extends SingletonAction<GuestCommandSettings> {
	private readonly confirmations = new KeyConfirmations(2000);

	constructor() {
		super();
		sessionStore.subscribe(() => {
			void this.refreshVisible();
		});
		selectedTargetStore.subscribe(() => {
			this.confirmations.clear();
			void this.refreshVisible();
		});
	}

	override async onWillAppear(ev: WillAppearEvent<GuestCommandSettings>): Promise<void> {
		if (ev.action.isKey()) {
			await this.render(ev.action, ev.payload.settings);
		}
	}

	override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<GuestCommandSettings>): Promise<void> {
		this.confirmations.cancelIfChanged(ev.action.id, ev.payload.settings);
		if (ev.action.isKey()) {
			await this.render(ev.action, ev.payload.settings);
		}
	}

	override async onWillDisappear(ev: WillDisappearEvent<GuestCommandSettings>): Promise<void> {
		this.confirmations.cancel(ev.action.id);
	}

	override async onKeyDown(ev: KeyDownEvent<GuestCommandSettings>): Promise<void> {
		const settings = normalizeGuestCommandSettings(ev.payload.settings);
		const definition = getGuestCommandDefinition(settings.command);
		const target = resolveGuestTargetValue(settings);
		const choice = resolveGuestTargetChoice(settings);
		const guest = choice?.UUID || choice?.streamID;

		if (definition.dangerous && settings.dangerousConfirm !== false && !this.confirmations.consume(ev, guest)) {
			const title = definition.id === "hangup" || definition.id === "forward" ? guestConfirmationTitle(choice) : undefined;
			await this.confirmations.arm(ev, () => this.render(ev.action, settings), guest, title);
			return;
		}

		if (typeof target === "undefined" || target === "") {
			await showActionAlert(ev.action, "target");
			await this.render(ev.action, settings);
			return;
		}

		try {
			const studioCommand = definition.id === "studioStage" || definition.id === "studioSpotlight";
			let destination = target;
			if (studioCommand) {
				if (!Array.isArray(sessionStore.getStudio()?.stage)) throw new Error("Studio unavailable");
				// Address the guest shown on the key even if guest positions change in transit.
				if (!choice?.UUID || choice.held) throw new Error("Studio command rejected");
				destination = choice.UUID;
			}
			const payload = buildGuestCommandPayload(settings, destination);
			const callback = await vdoClient.sendCommand(payload, { awaitCallback: definition.awaitCallback !== false });
			if (studioCommand && (callback.error || callback.result === false)) throw new Error("Studio command rejected");
			if (definition.falseMeansFailure && callback.result === false) {
				throw new Error(`${definition.label} was rejected by VDO.Ninja`);
			}
			clearActionError(ev.action);
			await ev.action.showOk();
		} catch (error) {
			await showActionAlert(ev.action, "command", error);
		}

		await this.render(ev.action, settings);
	}

	private async refreshVisible(): Promise<void> {
		for (const visible of this.actions) {
			if (visible.isKey()) {
				const settings = await visible.getSettings<GuestCommandSettings>();
				await this.render(visible, settings);
			}
		}
	}

	private async render(actionContext: KeyAction<GuestCommandSettings>, rawSettings?: GuestCommandSettings): Promise<void> {
		// State polls redraw visible keys; keep the confirmation prompt while armed.
		const prompt = this.confirmations.getTitle(actionContext.id);
		if (prompt) {
			await actionContext.setTitle(prompt);
			return;
		}
		const settings = normalizeGuestCommandSettings(rawSettings || (await actionContext.getSettings<GuestCommandSettings>()));
		const definition = getGuestCommandDefinition(settings.command);
		await setCommandIcon(actionContext, definition.icon, !definition.stateField);
		const choice = resolveGuestTargetChoice(settings);
		const stream = choice ? sessionStore.getStream(choice.streamID) : undefined;
		const active = this.resolveActive(definition.id, stream);
		const title = renderGuestTitle(settings.title, definition.keyLabel || definition.label.replace(/^Guest /, ""), choice, {
			command: definition.label,
			state: active === true ? "On" : active === false ? "Off" : ""
		});

		if (active === true) {
			await actionContext.setState(1);
		} else {
			await actionContext.setState(0);
		}
		await actionContext.setTitle(title);
	}

	private resolveActive(commandId: string, stream: StreamState | undefined): boolean | undefined {
		if (!stream) {
			return undefined;
		}
		if (commandId === "mic") {
			const muted = firstBoolean(stream.directorMuted, stream.muted);
			return typeof muted === "boolean" ? !muted : undefined;
		}
		if (commandId === "camera") {
			const hidden = firstBoolean(stream.directorVideoHide, stream.videoMuted);
			return typeof hidden === "boolean" ? !hidden : undefined;
		}
		if (commandId === "speaker") {
			return typeof stream.speakerMuted === "boolean" ? !stream.speakerMuted : undefined;
		}
		if (commandId === "activateQueuedGuest") {
			return isTruthyMapValue(stream.others?.["remove-queue"]);
		}
		if (commandId === "studioStage" || commandId === "studioSpotlight") {
			const studio = sessionStore.getStudio();
			if (!studio || !Array.isArray(studio.stage)) return undefined;
			if (commandId === "studioStage") return studio.stage.includes(stream.streamID);
			return studio.preset === "spotlight" && studio.stage[0] === stream.streamID;
		}
		return undefined;
	}
}

function guestConfirmationTitle(choice: StreamChoice | undefined): string | undefined {
	if (!choice || choice.label === "Missing target") return undefined;
	const name = fitKeyLabel(choice.label, 10);
	if (!name) return undefined;
	return `${name}\nPress again`;
}

function firstBoolean(...values: unknown[]): boolean | undefined {
	for (const value of values) {
		if (typeof value === "boolean") {
			return value;
		}
	}
	return undefined;
}

function isTruthyMapValue(value: unknown): boolean {
	return value === true || value === "true" || value === 1 || value === "1";
}
