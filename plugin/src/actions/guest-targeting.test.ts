import { describe, expect, it } from "vitest";
import { selectedTargetStore, sessionStore } from "../services.js";
import { resolveGuestTargetChoice, resolveGuestTargetValue } from "./guest-targeting.js";

describe("guest targeting", () => {
	it("resolves selected guest targets by UUID when available", () => {
		sessionStore.applyCallback({
			action: "getDetails",
			result: {
				guestA: { streamID: "guestA", label: "First" },
				guestB: { streamID: "guestB", UUID: "uuidB", label: "Second" }
			}
		});
		selectedTargetStore.setSelectedStreamID("guestB");

		expect(resolveGuestTargetValue({ targetMode: "selected" })).toBe("uuidB");
		expect(resolveGuestTargetChoice({ targetMode: "selected" })).toEqual(expect.objectContaining({ streamID: "guestB", UUID: "uuidB", label: "Second" }));

		selectedTargetStore.clear();
	});

	it("falls back to stream ID when UUID is absent", () => {
		sessionStore.applyCallback({
			action: "getDetails",
			result: {
				guestA: { streamID: "guestA", label: "First" }
			}
		});
		selectedTargetStore.setSelectedStreamID("guestA");

		expect(resolveGuestTargetValue({ targetMode: "selected" })).toBe("guestA");

		selectedTargetStore.clear();
	});

	it("keeps manual stream ID targets literal even when UUID is known", () => {
		sessionStore.applyCallback({
			action: "getDetails",
			result: {
				guestA: { streamID: "guestA", UUID: "uuidA", label: "First" }
			}
		});

		expect(resolveGuestTargetValue({ targetMode: "streamId", target: "guestA" })).toBe("guestA");
	});

	it("reads a manual UUID's stream state without following the stream ID after a reconnect", () => {
		const target = { targetMode: "streamId", target: "uuidA" } as const;
		const guest = { streamID: "guestA", UUID: "uuidA", label: "First", scenes: { main: true } };
		sessionStore.applyCallback({ action: "getDetails", result: { guestA: guest } });
		expect(resolveGuestTargetChoice(target)).toMatchObject(guest);
		expect(resolveGuestTargetValue(target)).toBe("uuidA");
		selectedTargetStore.setSelectedStreamID("uuidA");
		expect(resolveGuestTargetChoice({ targetMode: "selected" })).toMatchObject(guest);
		sessionStore.applyCallback({ action: "getDetails", result: { guestA: { ...guest, UUID: "uuidB" } } });
		expect(resolveGuestTargetChoice(target)?.label).toBe("Missing target");
		expect(resolveGuestTargetValue({ targetMode: "selected" })).toBe("uuidA");
		selectedTargetStore.clear();
	});

	it("prefers an exact stream ID over another guest's UUID", () => {
		sessionStore.applyCallback({ action: "getDetails", result: {
			first: { streamID: "first", UUID: "second", label: "A" },
			second: { streamID: "second", UUID: "other", label: "B" }
		} });
		expect(resolveGuestTargetChoice({ targetMode: "streamId", target: "second" })?.label).toBe("B");
	});

	it("treats an empty slot on a director page as a missing target", () => {
		sessionStore.applyCallback({
			action: "getDetails",
			result: {
				director: { streamID: "director", localStream: true, director: true },
				guestA: { streamID: "guestA", label: "First", position: 1 }
			}
		});

		expect(resolveGuestTargetValue({ targetMode: "slot", target: "1" })).toBe("1");
		expect(resolveGuestTargetValue({ targetMode: "slot", target: "9" })).toBeUndefined();

		sessionStore.applyCallback({ action: "getDetails", result: { viewer: { streamID: "viewer", localStream: true, director: false } } });
		expect(resolveGuestTargetValue({ targetMode: "slot", target: "9" })).toBe("9");
	});

	it("keeps a fallback selected target when the stream is stale", () => {
		sessionStore.applyCallback({ action: "getDetails", result: {} });
		selectedTargetStore.setSelectedStreamID("missing-stream");

		expect(resolveGuestTargetValue({ targetMode: "selected" })).toBe("missing-stream");
		expect(resolveGuestTargetChoice({ targetMode: "selected" })).toEqual({
			streamID: "missing-stream",
			label: "Missing target"
		});

		selectedTargetStore.clear();
	});
});
