import type { JsonValue } from "@elgato/utils";
import type {
	GuestCommandSettings,
	GuestSceneSettings,
	LocalControlSettings,
	MixerControlSettings,
	PtzDialSettings,
	PtzKeySettings,
	StreamChoice,
	StudioSettings,
	StudioState,
	ValueDialSettings,
	VdoCommandPayload
} from "./types.js";

export type LocalControlStateField = "muted" | "videoMuted" | "speakerMuted" | "seeding" | "screenShareActive";
export type LocalControlTrackField = "audioTrack" | "videoTrack";

export type LocalControlDefinition = {
	icon: string;
	id: string;
	label: string;
	action: string;
	stateField?: LocalControlStateField;
	invertState?: boolean;
	dangerous?: boolean;
	pressOnly?: boolean;
	toggleValue?: JsonValue;
};

export type GuestCommandValueKind = "toggle" | "none" | "text" | "number";

export type GuestCommandDefinition = {
	icon: string;
	id: string;
	label: string;
	keyLabel?: string;
	action: string;
	valueKind: GuestCommandValueKind;
	defaultValue?: JsonValue;
	dangerous?: boolean;
	pressOnly?: boolean;
	stateField?: "muted" | "videoMuted" | "speakerMuted" | "directorMuted" | "directorVideoHide" | "studioStage" | "studioSpotlight";
	invertState?: boolean;
	awaitCallback?: boolean;
	falseMeansFailure?: boolean;
};

export const LOCAL_CONTROLS: Record<string, LocalControlDefinition> = {
	mic: {
		id: "mic",
		icon: "mic",
		label: "Mic",
		action: "mic",
		stateField: "muted",
		invertState: true
	},
	camera: {
		id: "camera",
		icon: "camera",
		label: "Camera",
		action: "camera",
		stateField: "videoMuted",
		invertState: true
	},
	speaker: {
		id: "speaker",
		icon: "speaker",
		label: "Speaker",
		action: "speaker",
		stateField: "speakerMuted",
		invertState: true
	},
	record: {
		id: "record",
		icon: "record",
		label: "Record",
		action: "record",
		pressOnly: false,
		toggleValue: true
	},
	screenshare: {
		id: "screenshare",
		icon: "share",
		label: "Share",
		action: "togglescreenshare",
		stateField: "screenShareActive",
		pressOnly: true
	},
	hand: {
		id: "hand",
		icon: "hand",
		label: "Hand",
		action: "togglehand",
		pressOnly: true
	},
	keyframe: {
		id: "keyframe",
		icon: "keyframe",
		label: "Keyframe",
		action: "forceKeyframe",
		pressOnly: true
	},
	reload: {
		id: "reload",
		icon: "reload",
		label: "Reload",
		action: "reload",
		dangerous: true,
		pressOnly: true
	},
	hangup: {
		id: "hangup",
		icon: "hangup",
		label: "Hang Up",
		action: "hangup",
		dangerous: true,
		pressOnly: true
	}
};

export const GUEST_COMMANDS: Record<string, GuestCommandDefinition> = {
	mic: {
		id: "mic",
		icon: "mic",
		label: "Guest Mic",
		action: "mic",
		valueKind: "toggle",
		stateField: "directorMuted",
		invertState: true
	},
	camera: {
		id: "camera",
		icon: "camera",
		label: "Guest Cam",
		action: "camera",
		valueKind: "toggle",
		stateField: "directorVideoHide",
		invertState: true
	},
	speaker: {
		id: "speaker",
		icon: "speaker",
		label: "Guest Speaker",
		action: "speaker",
		valueKind: "toggle",
		stateField: "speakerMuted",
		invertState: true
	},
	display: {
		id: "display",
		icon: "display",
		label: "Guest Display",
		action: "display",
		valueKind: "toggle"
	},
	volume: {
		id: "volume",
		icon: "volume",
		label: "Guest Volume",
		action: "volume",
		valueKind: "number",
		defaultValue: 100
	},
	group: {
		id: "group",
		icon: "group",
		label: "Guest Group",
		action: "group",
		valueKind: "text",
		defaultValue: "1"
	},
	forward: {
		id: "forward",
		icon: "transfer",
		label: "Transfer",
		action: "forward",
		valueKind: "text",
		dangerous: true,
		falseMeansFailure: true
	},
	activateQueuedGuest: {
		id: "activateQueuedGuest",
		icon: "activate",
		label: "Activate Guest",
		keyLabel: "Activate",
		action: "activateQueuedGuest",
		valueKind: "none",
		pressOnly: true,
		falseMeansFailure: true
	},
	studioStage: {
		id: "studioStage",
		icon: "layout",
		label: "Studio Stage",
		keyLabel: "Stage",
		action: "studioStage",
		valueKind: "toggle",
		stateField: "studioStage",
		falseMeansFailure: true
	},
	studioSpotlight: {
		id: "studioSpotlight",
		icon: "studio-spotlight",
		label: "Studio Spotlight",
		keyLabel: "Spotlight",
		action: "studioSpotlight",
		valueKind: "none",
		stateField: "studioSpotlight",
		falseMeansFailure: true
	},
	hangup: {
		id: "hangup",
		icon: "hangup",
		label: "Hang Up Guest",
		keyLabel: "Hang Up",
		action: "hangup",
		valueKind: "none",
		dangerous: true,
		pressOnly: true,
		falseMeansFailure: true
	},
	soloVideo: {
		id: "soloVideo",
		icon: "solo",
		label: "Solo Video",
		action: "soloVideo",
		valueKind: "toggle"
	},
	soloChat: {
		id: "soloChat",
		icon: "talk",
		label: "Solo Talk",
		action: "soloChat",
		valueKind: "toggle"
	},
	soloChatBidirectional: {
		id: "soloChatBidirectional",
		icon: "talk",
		label: "Two-way Talk",
		keyLabel: "Two-way",
		action: "soloChatBidirectional",
		valueKind: "toggle"
	},
	sendDirectorChat: {
		id: "sendDirectorChat",
		icon: "overlay",
		label: "Overlay",
		action: "sendDirectorChat",
		valueKind: "text",
		falseMeansFailure: true
	},
	sendPinnedDirectorChat: {
		id: "sendPinnedDirectorChat",
		icon: "pin",
		label: "Pinned Overlay",
		keyLabel: "Pin Overlay",
		action: "sendPinnedDirectorChat",
		valueKind: "text",
		falseMeansFailure: true
	},
	forceKeyframe: {
		id: "forceKeyframe",
		icon: "keyframe",
		label: "Guest Keyframe",
		action: "forceKeyframe",
		valueKind: "none",
		pressOnly: true,
		awaitCallback: false
	},
	refreshVideo: {
		id: "refreshVideo",
		icon: "reload",
		label: "Refresh Video",
		keyLabel: "Refresh Vid",
		action: "refreshVideo",
		valueKind: "none",
		pressOnly: true,
		falseMeansFailure: true
	},
	refreshConnection: {
		id: "refreshConnection",
		icon: "reload",
		label: "Refresh Conn",
		keyLabel: "Reconnect",
		action: "refreshConnection",
		valueKind: "none",
		pressOnly: true,
		falseMeansFailure: true
	},
	recoverStream: {
		id: "recoverStream",
		icon: "reload",
		label: "Recover",
		action: "recoverStream",
		valueKind: "none",
		dangerous: true,
		pressOnly: true,
		falseMeansFailure: true
	}
};

export function getLocalControlDefinition(command: string | undefined): LocalControlDefinition {
	if (command && LOCAL_CONTROLS[command]) {
		return LOCAL_CONTROLS[command];
	}
	return LOCAL_CONTROLS.mic;
}

export function getLocalControlTrackField(command: string | undefined): LocalControlTrackField | undefined {
	if (command === "mic") {
		return "audioTrack";
	}
	if (command === "camera") {
		return "videoTrack";
	}
	return undefined;
}

export function getGuestCommandDefinition(command: string | undefined): GuestCommandDefinition {
	if (command && GUEST_COMMANDS[command]) {
		return GUEST_COMMANDS[command];
	}
	return GUEST_COMMANDS.mic;
}

export function buildLocalControlPayload(settings: LocalControlSettings): VdoCommandPayload {
	if (isMomentaryLocalBehavior(settings.behavior)) {
		throw new Error("Momentary local control requires a key phase");
	}
	const definition = getLocalControlDefinition(settings.command);
	// Saved screen-share keys without a mode use the original command, including on older pages.
	if (definition.id === "screenshare" && settings.screenShareMode !== undefined) {
		return { action: "screenshare", value: settings.screenShareMode };
	}
	const payload: VdoCommandPayload = { action: definition.action };
	const value = behaviorToValue(settings.behavior || "toggle", definition);

	if (typeof value !== "undefined") {
		payload.value = value;
	}

	return payload;
}

export function buildLocalMomentaryPayload(settings: LocalControlSettings, phase: "down" | "up"): VdoCommandPayload {
	const definition = getLocalControlDefinition(settings.command);
	if (definition.id !== "mic") {
		throw new Error("Momentary local control currently supports mic only");
	}
	if (settings.behavior === "pushToTalk") {
		return {
			action: "mic",
			value: phase === "down"
		};
	}
	if (settings.behavior === "pushToMute") {
		return {
			action: "mic",
			value: phase === "up"
		};
	}
	throw new Error("Local momentary payload requires push-to-talk or push-to-mute behavior");
}

export function isMomentaryLocalBehavior(behavior: LocalControlSettings["behavior"]): boolean {
	return behavior === "pushToTalk" || behavior === "pushToMute";
}

export function buildGuestCommandPayload(settings: GuestCommandSettings, target: JsonValue): VdoCommandPayload {
	const definition = getGuestCommandDefinition(settings.command);
	const payload: VdoCommandPayload = {
		action: definition.action,
		target
	};
	const value = guestValueToPayload(settings, definition);
	if (typeof value !== "undefined") {
		payload.value = value;
	}
	return payload;
}

export function buildGuestScenePayload(
	settings: GuestSceneSettings,
	target: JsonValue,
	currentState?: boolean
): VdoCommandPayload | null {
	const scene = typeof settings.scene === "string" && settings.scene.trim() ? settings.scene.trim() : "1";
	if (settings.mode !== "on" && settings.mode !== "off") {
		return {
			action: "addScene",
			target,
			value: scene
		};
	}

	const desiredState = settings.mode === "on";
	const fixedScene = integerSceneBetweenOneAndEight(scene);
	if (fixedScene !== null) {
		return {
			action: fixedScene === 1 ? "addScene" : `addScene${fixedScene}`,
			target,
			// Legacy VDO.Ninja scene commands set the button's current value and then
			// toggle it, so the input must be the inverse of the desired end state.
			value: !desiredState
		};
	}

	if (typeof currentState !== "boolean") {
		throw new Error("Named scene on/off requires live scene state; use Toggle when state is unavailable");
	}
	if (currentState === desiredState) {
		return null;
	}
	return {
		action: "addScene",
		target,
		value: scene
	};
}

export function buildPtzKeyPayloads(settings: PtzKeySettings, target?: JsonValue): VdoCommandPayload[] {
	const control = settings.control || "zoom";
	const scope = settings.scope || "local";

	if (scope === "guest") {
		if (typeof target === "undefined" || target === "") {
			throw new Error("Guest PTZ requires a target");
		}
		if (control === "exposure") {
			throw new Error("Guest-targeted exposure is not supported by VDO.Ninja");
		}
		if (control === "autofocus") {
			return [{ action: "ptzAutofocus", target, value: autofocusValue(settings.value) }];
		}

		const payloads: VdoCommandPayload[] = [];
		if (control === "focus" && settings.disableAutofocus) {
			payloads.push({ action: "ptzAutofocus", target, value: false });
		}
		payloads.push(buildPtzMovementPayload(guestPtzAction(control), settings, target));
		return payloads;
	}

	if (control === "autofocus") {
		throw new Error("Local autofocus is not exposed by the current VDO.Ninja API command path");
	}
	return [buildPtzMovementPayload(control, settings)];
}

export function buildPtzDialPayloads(settings: PtzDialSettings, ticks: number, target?: JsonValue): VdoCommandPayload[] {
	if (!Number.isFinite(ticks) || ticks === 0) {
		return [];
	}

	const step = positivePtzDialStep(settings.step);
	const magnitude = roundPtzDialValue(Math.min(1, Math.abs(ticks) * step * dialAccelerationFactor(settings, ticks)));
	const signed = (ticks < 0 ? -magnitude : magnitude) * (settings.invert ? -1 : 1);
	const keySettings: PtzKeySettings = {
		scope: settings.scope,
		targetMode: settings.targetMode,
		target: settings.target,
		control: settings.control || "zoom",
		mode: "relative",
		direction: signed < 0 ? "negative" : "positive",
		value: String(Math.abs(signed)),
		disableAutofocus: settings.disableAutofocus
	};

	return buildPtzKeyPayloads(keySettings, target);
}

export function buildPtzDialPushPayloads(settings: PtzDialSettings, target?: JsonValue): VdoCommandPayload[] {
	if (settings.pushAction === "autofocusOn" || settings.pushAction === "autofocusOff") {
		if (settings.scope !== "guest") {
			throw new Error("Dial autofocus push action requires a guest target");
		}
		return buildPtzKeyPayloads(
			{
				scope: "guest",
				targetMode: settings.targetMode,
				target: settings.target,
				control: "autofocus",
				value: settings.pushAction === "autofocusOn" ? "true" : "false"
			},
			target
		);
	}
	return [];
}

export const STUDIO_PRESETS: Record<string, { label: string; icon: string }> = {
	auto: { label: "Auto", icon: "studio-auto" },
	solo: { label: "Solo", icon: "solo" },
	duo: { label: "Side by Side", icon: "studio-duo" },
	pip: { label: "Picture", icon: "studio-pip" },
	screen: { label: "Screen", icon: "display" },
	spotlight: { label: "Spotlight", icon: "studio-spotlight" },
	grid: { label: "Grid", icon: "layout" },
	nine: { label: "9 Grid", icon: "studio-nine" },
	rows: { label: "Rows", icon: "studio-rows" },
	vertical: { label: "Vertical", icon: "studio-vertical" }
};

export function buildStudioPayload(settings: StudioSettings, studio?: StudioState): VdoCommandPayload {
	if (settings.command === "preset") {
		if (settings.preset?.startsWith("layout_")) {
			if (!studio?.layouts?.some(layout => layout.id === settings.preset)) throw new Error("Studio layout unavailable");
		} else if (!settings.preset || !Object.hasOwn(STUDIO_PRESETS, settings.preset)) {
			throw new Error("Choose a Studio preset");
		}
		return { action: "studioPreset", value: settings.preset };
	}
	if (settings.command === "next" || settings.command === "previous" || settings.command === "update") {
		return { action: "studioScene", value: settings.command };
	}
	const scene = settings.scene ?? "1";
	if (!/^[1-9]\d*$/.test(scene) || !Number.isSafeInteger(Number(scene))) {
		throw new Error("Invalid Studio scene");
	}
	return { action: "studioScene", value: Number(scene) };
}

export function buildMixerControlPayloads(
	settings: MixerControlSettings,
	options: { target?: JsonValue; streams?: StreamChoice[]; allGuestsMuted?: boolean } = {}
): VdoCommandPayload[] {
	const command = settings.command || "layout";

	if (command === "setGuestSlot") {
		if (typeof options.target === "undefined" || options.target === "") {
			throw new Error("Slot assignment requires a guest target");
		}
		return [
			{
				action: "setslot",
				target: options.target,
				value: mixerSlotValue(settings.slot)
			}
		];
	}

	if (command === "muteAllGuests") {
		const streams = options.streams || [];
		if (!streams.length) {
			throw new Error("Mute all requires at least one guest");
		}
		const shouldMute = mixerShouldMute(settings.muteBehavior, options.allGuestsMuted === true);
		return streams.map(stream => ({
			action: "mic",
			target: stream.UUID || stream.streamID,
			value: !shouldMute
		}));
	}

	if (command === "transferAllGuests") {
		const room = typeof settings.transferRoom === "string" ? settings.transferRoom.trim() : "";
		if (!room) {
			throw new Error("Transfer all requires a destination room");
		}
		const streams = options.streams || [];
		if (!streams.length) {
			throw new Error("Transfer all requires at least one guest");
		}
		return streams.map(stream => ({
			action: "forward",
			target: stream.UUID || stream.streamID,
			value: room
		}));
	}

	return [
		{
			action: "layout",
			value: mixerLayoutValue(settings.layout)
		}
	];
}

export function buildValueDialPayload(settings: ValueDialSettings, value: number, target?: JsonValue): VdoCommandPayload {
	const control = settings.control || "volume";
	const scope = settings.scope || "local";
	const clamped = clampValueDialNumber(value, settings);

	if (scope === "guest") {
		if (control !== "volume") {
			throw new Error("Guest value dials currently support volume only");
		}
		if (typeof target === "undefined" || target === "") {
			throw new Error("Guest value dial requires a target");
		}
		return {
			action: "volume",
			target,
			value: clamped
		};
	}

	if (control === "panning") {
		return {
			action: "panning",
			value: clamped
		};
	}
	if (control === "bitrate") {
		return {
			action: "bitrate",
			value: clamped
		};
	}
	if (control === "bufferDelay") {
		const payload: VdoCommandPayload = {
			action: "setBufferDelay",
			value: clamped
		};
		if (settings.bufferApply !== "default") {
			payload.value2 = "*";
		}
		return payload;
	}
	return {
		action: "volume",
		value: clamped
	};
}

export function nextValueDialValue(settings: ValueDialSettings, currentValue: number, ticks: number): number {
	if (!Number.isFinite(ticks) || ticks === 0) {
		return clampValueDialNumber(currentValue, settings);
	}
	const step = positiveValueDialStep(settings.step);
	const direction = (ticks < 0 ? -1 : 1) * (settings.invert ? -1 : 1);
	const delta = Math.abs(ticks) * step * valueDialAccelerationFactor(settings, ticks) * direction;
	return clampValueDialNumber(currentValue + delta, settings);
}

export function clampValueDialNumber(value: number, settings: ValueDialSettings): number {
	if (settings.control === "bitrate" && value === -1) {
		return -1;
	}
	const control = settings.control || "volume";
	const defaults = valueDialNumericDefaults(control, settings.scope);
	const min = finiteNumber(settings.min, defaults.min);
	const max = finiteNumber(settings.max, defaults.max);
	let low = Math.min(min, max);
	let high = Math.max(min, max);
	if (control === "volume" && settings.scope !== "guest") {
		// Local volume sets videoElement.volume, which browsers reject above 1.0,
		// so the page silently ignores anything past 100 percent.
		high = Math.min(high, 100);
		low = Math.min(low, high);
	}
	const rounded = roundValueDialNumber(value, settings.control);
	return clamp(rounded, low, high);
}

function behaviorToValue(behavior: LocalControlSettings["behavior"], definition: LocalControlDefinition): JsonValue | undefined {
	if (definition.pressOnly || behavior === "press") {
		return undefined;
	}
	if (behavior === "on") {
		return true;
	}
	if (behavior === "off") {
		return false;
	}
	if (typeof definition.toggleValue !== "undefined") {
		return definition.toggleValue;
	}
	return "toggle";
}

function guestValueToPayload(settings: GuestCommandSettings, definition: GuestCommandDefinition): JsonValue | undefined {
	if (definition.pressOnly || definition.valueKind === "none") {
		return undefined;
	}
	if (definition.valueKind === "toggle") {
		// "press" can linger in saved settings after switching commands; it only
		// applies to toggle commands, so value commands must keep their value.
		if (settings.behavior === "press") {
			return undefined;
		}
		return behaviorToToggleValue(settings.behavior || "toggle");
	}

	const rawValue = typeof settings.value === "string" && settings.value.trim() ? settings.value.trim() : definition.defaultValue;
	if (typeof rawValue === "undefined") {
		return undefined;
	}
	if (definition.valueKind === "number") {
		const parsed = typeof rawValue === "number" ? rawValue : Number(rawValue);
		return Number.isFinite(parsed) ? parsed : definition.defaultValue;
	}
	return rawValue;
}

function behaviorToToggleValue(behavior: GuestCommandSettings["behavior"]): JsonValue {
	if (behavior === "on") {
		return true;
	}
	if (behavior === "off") {
		return false;
	}
	return "toggle";
}

function buildPtzMovementPayload(action: string, settings: PtzKeySettings, target?: JsonValue): VdoCommandPayload {
	const value = ptzNumericValue(settings);
	const payload: VdoCommandPayload = { action, value };
	if (typeof target !== "undefined") {
		payload.target = target;
	}
	if (settings.mode === "absolute") {
		payload.value2 = "abs";
	}
	return payload;
}

function guestPtzAction(control: PtzKeySettings["control"]): string {
	if (control === "pan") {
		return "ptzPan";
	}
	if (control === "tilt") {
		return "ptzTilt";
	}
	if (control === "focus") {
		return "ptzFocus";
	}
	return "ptzZoom";
}

function ptzNumericValue(settings: PtzKeySettings): number {
	const control = settings.control || "zoom";
	const mode = settings.mode || "relative";
	const raw = typeof settings.value === "string" && settings.value.trim() ? Number(settings.value) : 0.1;
	const parsed = Number.isFinite(raw) ? raw : 0.1;
	const signed = mode === "relative" && settings.direction === "negative" ? -Math.abs(parsed) : parsed;

	if (mode === "absolute") {
		if (control === "pan" || control === "tilt") {
			return clamp(signed, -1, 1);
		}
		return clamp(signed, 0, 1);
	}
	return clamp(signed, -1, 1);
}

function positivePtzDialStep(value: unknown): number {
	const raw = typeof value === "string" && value.trim() ? Number(value) : 0.05;
	const parsed = Number.isFinite(raw) && raw > 0 ? raw : 0.05;
	return Math.min(parsed, 1);
}

function dialAccelerationFactor(settings: PtzDialSettings, ticks: number): number {
	if (!settings.acceleration) {
		return 1;
	}
	return Math.min(4, 1 + Math.floor(Math.max(0, Math.abs(ticks) - 1) / 3));
}

function roundPtzDialValue(value: number): number {
	return Math.round(value * 1000000) / 1000000;
}

function positiveValueDialStep(value: unknown): number {
	const raw = typeof value === "string" && value.trim() ? Number(value) : 1;
	const parsed = Number.isFinite(raw) && raw > 0 ? raw : 1;
	return parsed;
}

function mixerLayoutValue(value: unknown): number {
	const parsed = integerFromUnknown(value, 0);
	return Math.max(0, parsed);
}

function mixerSlotValue(value: unknown): number {
	const parsed = integerFromUnknown(value, 1);
	return Math.max(0, parsed);
}

function mixerShouldMute(value: MixerControlSettings["muteBehavior"], allGuestsMuted: boolean): boolean {
	if (value === "on") {
		return true;
	}
	if (value === "off") {
		return false;
	}
	return !allGuestsMuted;
}

function integerSceneBetweenOneAndEight(value: string): number | null {
	if (!/^[1-8]$/.test(value)) {
		return null;
	}
	return Number(value);
}

function integerFromUnknown(value: unknown, fallback: number): number {
	const parsed = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
	return Number.isFinite(parsed) ? Math.trunc(parsed) : fallback;
}

function valueDialAccelerationFactor(settings: ValueDialSettings, ticks: number): number {
	if (!settings.acceleration) {
		return 1;
	}
	return Math.min(5, 1 + Math.floor(Math.max(0, Math.abs(ticks) - 1) / 3));
}

function roundValueDialNumber(value: number, control: ValueDialSettings["control"]): number {
	if (control === "volume" || control === "panning" || control === "bitrate" || control === "bufferDelay") {
		return Math.round(value);
	}
	return Math.round(value * 1000000) / 1000000;
}

function finiteNumber(value: unknown, fallback: number): number {
	const parsed = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
	return Number.isFinite(parsed) ? parsed : fallback;
}

function valueDialNumericDefaults(control: ValueDialSettings["control"], scope: ValueDialSettings["scope"]): { min: number; max: number } {
	if (control === "panning") {
		return { min: 0, max: 180 };
	}
	if (control === "bitrate") {
		return { min: 0, max: 6000 };
	}
	if (control === "bufferDelay") {
		return { min: 0, max: 5000 };
	}
	return { min: 0, max: scope === "guest" ? 200 : 100 };
}

function autofocusValue(value: unknown): boolean {
	if (typeof value === "string") {
		const normalized = value.trim().toLowerCase();
		return !(normalized === "0" || normalized === "false" || normalized === "off" || normalized === "manual" || normalized === "disable" || normalized === "disabled");
	}
	if (typeof value === "boolean") {
		return value;
	}
	return true;
}

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}
