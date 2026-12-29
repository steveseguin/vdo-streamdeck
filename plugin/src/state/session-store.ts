import type { JsonObject } from "@elgato/utils";
import type { ConnectionStateName, GuestListEntry, StreamChoice, StreamState, StudioState, VdoCallback, VdoUpdate } from "../api/types.js";

type Listener = () => void;
type DetailsMode = "replace" | "merge";

export class SessionStore {
	private connectionState: ConnectionStateName = "missing-key";
	private details = new Map<string, StreamState>();
	private guestList = new Map<string, GuestListEntry>();
	private localStreamId: string | null = null;
	private lastError: string | null = null;
	private lastCommandResult: unknown = null;
	private listeners = new Set<Listener>();

	subscribe(listener: Listener): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	setConnectionState(state: ConnectionStateName): void {
		this.connectionState = state;
		const local = this.getLocalStream();
		if (state !== "connected" && local?.studio) delete local.studio;
		this.emit();
	}

	getConnectionState(): ConnectionStateName {
		return this.connectionState;
	}

	getLastError(): string | null {
		return this.lastError;
	}

	getStreamCount(): number {
		return this.details.size;
	}

	getLocalStream(): StreamState | undefined {
		return this.localStreamId ? this.details.get(this.localStreamId) : undefined;
	}

	getStudio(): StudioState | undefined {
		const studio = this.getLocalStream()?.studio;
		if (this.connectionState !== "connected" || !studio || !Array.isArray(studio.scenes)) return;
		if (!Number.isInteger(studio.active) || studio.active < 1 || studio.active > studio.scenes.length) return;
		if (typeof studio.auto !== "boolean" || !studio.scenes.every(name => typeof name === "string" && name.trim())) return;
		if (studio.layouts !== undefined && (!Array.isArray(studio.layouts) || !studio.layouts.every(item =>
			item && typeof item.id === "string" && item.id.startsWith("layout_") && typeof item.name === "string" && item.name.trim()
		))) {
			return { ...studio, layouts: undefined, activeLayout: undefined };
		}
		return studio;
	}

	getLocalBoolean(field: keyof StreamState): boolean | undefined {
		const local = this.getLocalStream();
		const value = local?.[field];
		return typeof value === "boolean" ? value : undefined;
	}

	getGuestList(): Map<string, GuestListEntry> {
		return new Map(this.guestList);
	}

	getStream(streamId: string): StreamState | undefined {
		return this.details.get(streamId);
	}

	getStreamChoices(options: { includeLocal?: boolean; requirePosition?: boolean } = {}): StreamChoice[] {
		const positions = new Map<string, number>();
		for (const [position, entry] of this.guestList) {
			const parsed = parseInt(position, 10);
			if (!Number.isNaN(parsed)) {
				positions.set(entry.streamID, parsed);
			}
		}

		const choices = Array.from(this.details.values())
			.filter(stream => options.includeLocal || !(stream.localStream || stream.localstream))
			.map(stream => {
				const choice: StreamChoice = {
					streamID: stream.streamID,
					label: stream.label || stream.streamID,
					position: typeof stream.position === "number" ? stream.position : positions.get(stream.streamID),
					slot: stream.slot,
					localStream: !!(stream.localStream || stream.localstream),
					director: stream.director === true,
					held: isTruthyMapValue(stream.others?.["remove-queue"]),
					handRaised: isTruthyMapValue(stream.others?.["hand-raised"]),
					scenes: stream.scenes
				};
				if (typeof stream.UUID === "string") {
					choice.UUID = stream.UUID;
				}
				return choice;
			})
			// Roster displays can require a real API position before guest numbers
			// are normalized. Existing controls retain their fallback choices.
			.filter(choice => !options.requirePosition || typeof choice.position === "number");

		choices.sort((left, right) => {
			if (typeof left.position === "number" && typeof right.position === "number") {
				return left.position - right.position;
			}
			if (typeof left.position === "number") {
				return -1;
			}
			if (typeof right.position === "number") {
				return 1;
			}
			return left.label.localeCompare(right.label);
		});

		// VDO's detailed `position` and getGuestList keys are DOM positions and
		// can include the local director. Numeric guest API targets, however, are
		// zero-based over remote guest controls after VDO subtracts one from the
		// user-facing G1/G2 value. Normalize the displayed/selected position to
		// that remote-guest order so a director in the first DOM slot does not
		// turn the first guest into an unreachable G2.
		let guestPosition = 0;
		return choices.map(choice => {
			if (choice.director) {
				return { ...choice, position: undefined };
			}
			guestPosition += 1;
			return { ...choice, position: guestPosition };
		});
	}

	applyCallback(callback: VdoCallback): void {
		this.lastCommandResult = callback.result;
		this.lastError = callback.error ? callback.message || "Command failed" : null;

		if (callback.action === "getDetails" && callback.result && typeof callback.result === "object") {
			this.applyDetails(callback.result as JsonObject, callback.value ? "merge" : "replace");
			return;
		}

		if (callback.action === "getGuestList" && callback.result && typeof callback.result === "object") {
			this.applyGuestList(callback.result as JsonObject);
			return;
		}

		this.emit();
	}

	applyUpdate(update: VdoUpdate): void {
		if (update.action === "details" && update.value && typeof update.value === "object") {
			this.applyDetails(update.value as JsonObject, "merge");
			return;
		}

		if (update.action === "studio" && (!update.streamID || update.streamID === this.localStreamId)) {
			const studio = update.value as StudioState;
			if (isOlderStudioState(studio, this.getStudio())) return;
			this.patchLocal({ studio });
		} else if (update.action === "muted") {
			this.patchLocal({ muted: toBoolean(update.value) });
		} else if (update.action === "videoMuted") {
			this.patchLocal({ videoMuted: toBoolean(update.value) });
		} else if (update.action === "speakerMuted") {
			this.patchLocal({ speakerMuted: toBoolean(update.value) });
		} else if (update.action === "screenShareActive" && typeof update.value === "boolean" && (!update.streamID || update.streamID === this.localStreamId)) {
			this.patchLocal({ screenShareActive: update.value });
		} else if (update.action === "seeding") {
			this.patchLocal({ seeding: toBoolean(update.value) });
		} else if (update.action === "director") {
			const director = toBoolean(update.value);
			this.patchLocal(director ? { director } : { director, codirector: false });
		} else if (update.action === "codirector") {
			const codirector = toBoolean(update.value);
			this.patchLocal({ director: codirector, codirector });
		} else if (update.action === "remoteMuted" && update.streamID) {
			this.patchStream(update.streamID, { muted: toBoolean(update.value) });
		} else if (update.action === "remoteVideoMuted" && update.streamID) {
			this.patchStream(update.streamID, { videoMuted: toBoolean(update.value) });
		} else if (update.action === "directorMuted" && update.streamID) {
			this.patchStream(update.streamID, { directorMuted: toBoolean(update.value) });
		} else if (update.action === "directorVideoHide" && update.streamID) {
			this.patchStream(update.streamID, { directorVideoHide: toBoolean(update.value) });
		} else if (update.action === "positionChange" && update.value && typeof update.value === "object" && !Array.isArray(update.value)) {
			this.patchPositions(update.value as JsonObject);
		} else if (update.action === "endViewConnection") {
			if (typeof update.value === "string") {
				this.removeStream(update.value);
			} else {
				this.emit();
			}
		} else if (update.action === "hangup") {
			this.details.clear();
			this.guestList.clear();
			this.localStreamId = null;
			this.emit();
		} else {
			this.emit();
		}
	}

	private applyDetails(raw: JsonObject, mode: DetailsMode): void {
		const previousDetails = mode === "replace" ? new Map(this.details) : this.details;
		if (mode === "replace") {
			this.details.clear();
			this.localStreamId = null;
		}

		for (const [streamId, value] of Object.entries(raw)) {
			if (!value || typeof value !== "object" || Array.isArray(value)) {
				continue;
			}
			const stream = normalizeDirectorState(unwrapDetailsEntry(streamId, value as JsonObject));
			const resolvedStreamId = typeof stream.streamID === "string" ? stream.streamID : streamId;
			const current = mode === "merge" ? this.details.get(resolvedStreamId) || {} : preserveUpdateOnlyState(previousDetails.get(resolvedStreamId), stream);
			const normalized: StreamState = {
				...current,
				...stream,
				streamID: resolvedStreamId
			};
			if (normalized.studio && (normalized.localStream || normalized.localstream)) {
				const previous = previousDetails.get(resolvedStreamId)?.studio;
				if (isOlderStudioState(normalized.studio, previous)) normalized.studio = previous;
			}
			this.details.set(normalized.streamID, normalized);
			if (normalized.localStream || normalized.localstream) {
				// A separate screen tally is also marked local. Its publisher owns the controls.
				if (normalized.streamID.endsWith(":s") && this.details.get(normalized.streamID.slice(0, -2))?.localStream) {
					continue;
				}
				this.localStreamId = normalized.streamID;
			}
		}

		this.emit();
	}

	private applyGuestList(raw: JsonObject): void {
		this.guestList.clear();
		for (const [position, value] of Object.entries(raw)) {
			if (!value || typeof value !== "object" || Array.isArray(value)) {
				continue;
			}
			const entry = value as GuestListEntry;
			if (typeof entry.streamID === "string") {
				this.guestList.set(position, {
					streamID: entry.streamID,
					label: typeof entry.label === "string" ? entry.label : ""
				});
			}
		}
		this.emit();
	}

	private patchLocal(patch: Partial<StreamState>): void {
		if (!this.localStreamId) {
			this.emit();
			return;
		}
		this.patchStream(this.localStreamId, patch);
	}

	private patchStream(streamId: string, patch: Partial<StreamState>): void {
		const target = this.details.get(streamId);
		if (target) {
			this.details.set(streamId, { ...target, ...patch });
		} else if (streamId) {
			this.details.set(streamId, { streamID: streamId, ...patch });
		}
		this.emit();
	}

	private patchPositions(raw: JsonObject): void {
		for (const [streamId, position] of Object.entries(raw)) {
			const parsed = typeof position === "number" ? position : parseInt(String(position), 10);
			if (!Number.isNaN(parsed)) {
				this.patchStreamWithoutEmit(streamId, { position: parsed });
			}
		}
		this.emit();
	}

	private patchStreamWithoutEmit(streamId: string, patch: Partial<StreamState>): void {
		const target = this.details.get(streamId);
		if (target) {
			this.details.set(streamId, { ...target, ...patch });
		} else if (streamId) {
			this.details.set(streamId, { streamID: streamId, ...patch });
		}
	}

	private removeStream(streamId: string): void {
		this.details.delete(streamId);
		if (this.localStreamId === streamId) {
			this.localStreamId = null;
		}
		for (const [position, entry] of this.guestList) {
			if (entry.streamID === streamId) {
				this.guestList.delete(position);
			}
		}
		this.emit();
	}

	private emit(): void {
		for (const listener of this.listeners) {
			listener();
		}
	}
}

function preserveUpdateOnlyState(previous: StreamState | undefined, incoming: StreamState): Partial<StreamState> {
	if (!previous) {
		return {};
	}
	const preserved: Partial<StreamState> = {};
	for (const field of ["directorMuted", "directorVideoHide"] as const) {
		if (typeof incoming[field] === "undefined" && typeof previous[field] === "boolean") {
			preserved[field] = previous[field];
		}
	}
	return preserved;
}

function isOlderStudioState(next?: StudioState, previous?: StudioState): boolean {
	return typeof next?.revision === "number" && typeof previous?.revision === "number" && next.revision < previous.revision;
}

function normalizeDirectorState(stream: StreamState): StreamState {
	const others = stream.others;
	if (!others) {
		return stream;
	}
	const normalized = { ...stream };
	if (typeof normalized.directorMuted === "undefined" && typeof others["mute-guest"] !== "undefined") {
		normalized.directorMuted = toBoolean(others["mute-guest"]);
	}
	// The guest camera command drives the director's "Video off" control; "Hide" is the older fallback.
	const videoOff = typeof others["mute-video-guest"] !== "undefined" ? others["mute-video-guest"] : others["hide-guest"];
	if (typeof normalized.directorVideoHide === "undefined" && typeof videoOff !== "undefined") {
		normalized.directorVideoHide = toBoolean(videoOff);
	}
	return normalized;
}

function toBoolean(value: unknown): boolean {
	if (value === true || value === "true" || value === 1 || value === "1") {
		return true;
	}
	return false;
}

function isTruthyMapValue(value: unknown): boolean {
	return value === true || value === "true" || value === 1 || value === "1";
}

function unwrapDetailsEntry(streamId: string, value: JsonObject): StreamState {
	if (typeof value.streamID === "string") {
		return value as StreamState;
	}

	const directNested = value[streamId];
	if (directNested && typeof directNested === "object" && !Array.isArray(directNested)) {
		return directNested as StreamState;
	}

	const nestedValues = Object.values(value).filter(
		entry => entry && typeof entry === "object" && !Array.isArray(entry) && typeof (entry as StreamState).streamID === "string"
	);
	if (nestedValues.length === 1) {
		return nestedValues[0] as StreamState;
	}

	return value as StreamState;
}
