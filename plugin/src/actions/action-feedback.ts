import { isDeepStrictEqual } from "node:util";
import streamDeck, { type KeyDownEvent } from "@elgato/streamdeck";
import type { JsonObject } from "@elgato/utils";

type FeedbackAction = { id: string; showAlert(): Promise<void> };
type FailureReason = "command" | "target" | "selection" | "media" | "ptz";

// SDK events and the inspector share the same action object. Keeping errors
// against that object lets them expire when the action leaves the deck.
const lastErrors = new WeakMap<object, string>();

export class KeyConfirmations {
	private readonly pending = new Map<string, { until: number; settings: JsonObject; guest?: string; title: string }>();

	constructor(private readonly durationMs: number) {}

	getTitle(id: string): string | undefined {
		const prompt = this.pending.get(id);
		return prompt && prompt.until > Date.now() ? prompt.title : undefined;
	}

	cancel(id: string): void {
		this.pending.delete(id);
	}

	clear(): void {
		this.pending.clear();
	}

	// State polls echo settings back to the action. Only edits cancel the prompt.
	cancelIfChanged(id: string, settings: JsonObject): void {
		const prompt = this.pending.get(id);
		if (prompt && !isDeepStrictEqual(prompt.settings, settings)) this.cancel(id);
	}

	consume(ev: KeyDownEvent, guest?: string): boolean {
		const prompt = this.pending.get(ev.action.id);
		if (!prompt) return false;
		// A third press must start a fresh pair even while the command is in flight.
		this.cancel(ev.action.id);
		return prompt.until > Date.now() && prompt.guest === guest && isDeepStrictEqual(prompt.settings, ev.payload.settings);
	}

	async arm(ev: KeyDownEvent, onExpire: () => Promise<void>, guest?: string, title = "Press\nagain"): Promise<void> {
		const id = ev.action.id;
		const prompt = { until: Date.now() + this.durationMs, settings: ev.payload.settings, guest, title };
		this.pending.set(id, prompt);
		setTimeout(() => {
			if (this.pending.get(id) !== prompt) return;
			this.cancel(id);
			void onExpire();
		}, this.durationMs + 100);
		await ev.action.setState(0);
		if (this.pending.get(id) === prompt) await ev.action.setTitle(title);
	}
}

export async function showActionAlert(action: FeedbackAction, reason: FailureReason = "command", error?: unknown): Promise<void> {
	lastErrors.set(action, errorMessage(reason, error));
	void sendActionError(action);
	await action.showAlert();
}

export function clearActionError(action: { id: string }): void {
	if (lastErrors.delete(action)) {
		void sendActionError(action);
	}
}

export async function sendActionError(action: { id: string } | undefined): Promise<void> {
	if (!action || streamDeck.ui.action !== action) return;
	try {
		await streamDeck.ui.sendToPropertyInspector({
			type: "actionError",
			context: action.id,
			message: lastErrors.get(action) || ""
		});
	} catch {
		// Closing the inspector must not affect a button or dial command.
	}
}

function errorMessage(reason: FailureReason, error: unknown): string {
	if (reason === "target") return "No guest available for this target. Check the guest position or stream ID. For Selected guest, press a Select Guest key first.";
	if (reason === "selection") return "No matching guest is available. Check this key's selection settings and confirm the guest has joined the connected page.";
	if (reason === "media") return "This media source is inactive. Enable it on the connected VDO.Ninja page first.";

	// Do not display raw errors: custom commands and transport errors can
	// contain private URLs, keys, or command values.
	const message = error instanceof Error ? error.message : "";
	if (message.startsWith("OBS: ")) return message;
	if (message === "Missing VDO.Ninja API key") return "Set up the connection key under Connect VDO.Ninja, then test the connection.";
	if (message === "No VDO.Ninja page is joined to this API key") return "Open the VDO.Ninja page with the same API key, then test the connection.";
	if (message.startsWith("Timed out waiting for ")) return "No reply arrived. Check the VDO.Ninja page before trying again; the command may already have run.";
	if (message === "VDO.Ninja API WebSocket is not connected" || message === "VDO.Ninja API connection changed during request") {
		return "The connection is unavailable. Open the VDO.Ninja page and test the connection before trying again.";
	}
	if (message.startsWith("Named scene on/off requires live scene state")) return "Scene state is unavailable. Choose Toggle, or use a page that reports live scene membership.";
	if (message === "Studio unavailable") return "Open Live Studio with this connection key and test the connection.";
	if (message === "Invalid Studio scene") return "Choose a scene from the current Live Studio scene list.";
	if (message === "Choose a Studio preset") return "Choose a layout preset for this key.";
	if (message === "Studio layout unavailable") return "This saved layout is unavailable. Open its Studio show or choose another layout.";
	if (message === "Studio command rejected") return "Live Studio could not apply this change. Check the scene and its sources.";
	if (message === "Slot assignment requires a guest target") return "No guest available for this target. Check the guest position or select a guest first.";
	if (message === "Mute all requires at least one guest" || message === "Transfer all requires at least one guest") return "No guests are available. Wait for a guest to join the connected director page.";
	if (message === "Transfer all requires a destination room") return "Enter a destination room in this action's settings.";
	if (message === "Guest-targeted exposure is not supported by VDO.Ninja") return "Guest exposure control is unavailable. Choose another PTZ control.";
	if (message === "Local autofocus is not exposed by the current VDO.Ninja API command path" || message === "Dial autofocus push action requires a guest target") return "Autofocus requires a guest camera. Change the scope to Guest and choose a target.";
	if (message === "Guest value dials currently support volume only") return "Guest Value Dials support volume. Use Local scope for the other controls.";
	if (message === "Momentary local control currently supports mic only") return "Push to talk and push to mute work with the microphone. Choose Mic or change the button behavior.";
	if (reason === "ptz") return "PTZ did not complete. Enable &ptz on the camera page, allow camera control in the browser, and check that the camera supports this control.";
	return "The command did not complete. Check the target and command settings, then test the connection. Check the VDO.Ninja page before trying again.";
}
