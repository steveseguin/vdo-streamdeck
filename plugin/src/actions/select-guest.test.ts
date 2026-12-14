import { describe, expect, it, vi } from "vitest";
import type { StreamChoice } from "../api/types.js";
import { normalizeSelectGuestSettings } from "../api/settings.js";
import { cycleGuestSelection, renderSelectTitle, SelectGuestAction } from "./select-guest.js";
import { selectedTargetStore, sessionStore } from "../services.js";

const choices: StreamChoice[] = [
	{ streamID: "guest-a", label: "Guest A", position: 1 },
	{ streamID: "co-director", label: "Co-director", position: 2, director: true },
	{ streamID: "guest-b", label: "Guest B", position: 3 }
];

describe("guest selection cycling", () => {
	it("skips co-directors when moving in either direction", () => {
		expect(cycleGuestSelection(choices, "next", "guest-a")).toBe("guest-b");
		expect(cycleGuestSelection(choices, "previous", "guest-b")).toBe("guest-a");
	});

	it("wraps among guests when the current target is missing or at an edge", () => {
		expect(cycleGuestSelection(choices, "next", "missing")).toBe("guest-a");
		expect(cycleGuestSelection(choices, "next", "guest-b")).toBe("guest-a");
		expect(cycleGuestSelection(choices, "previous", "guest-a")).toBe("guest-b");
	});

	it("keeps a manual UUID selected and cycles from its actual guest", async () => {
		const roster = [{ ...choices[0], UUID: "uuid-a" }, choices[1], { ...choices[2], UUID: "uuid-b" }];
		sessionStore.applyCallback({ action: "getDetails", result: { a: roster[0], b: roster[2] } });
		const action = { id: "fixed", setTitle: vi.fn(), setState: vi.fn(), showOk: vi.fn() };
		const settings = { mode: "fixed", targetMode: "streamId", target: "uuid-a", title: "{label} {state}" };
		await new SelectGuestAction().onKeyDown({ action, payload: { settings } } as never);
		expect(selectedTargetStore.getSelectedStreamID()).toBe("uuid-a");
		expect(action.setTitle).toHaveBeenLastCalledWith("Guest A Selected");
		expect(cycleGuestSelection(roster, "next", "uuid-a")).toBe("guest-b");
		expect(cycleGuestSelection(roster, "previous", "uuid-b")).toBe("guest-a");
		selectedTargetStore.clear();
	});

	it("keeps internal newlines in custom titles through token replacement", () => {
		const settings = normalizeSelectGuestSettings({ mode: "fixed", title: "{slot}\n{label}" });
		expect(renderSelectTitle(settings, choices[0], "guest-a", true)).toBe("1\nGuest A");
	});

	it("supports three-line custom titles", () => {
		const settings = normalizeSelectGuestSettings({ mode: "fixed", title: "{slot}\n{label}\n{state}" });
		expect(renderSelectTitle(settings, choices[0], "guest-a", true)).toBe("1\nGuest A\nSelected");
	});
});
