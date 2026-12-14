import { afterEach, describe, expect, it, vi } from "vitest";
import { GuestCommandAction } from "../src/actions/guest-command.js";
import { selectedTargetStore, sessionStore, vdoClient } from "../src/services.js";

describe("guest confirmation and selection", () => {
	afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.restoreAllMocks(); selectedTargetStore.clear(); });
	it.each([false, true])("requires confirmation for changed selection=%s", async changed => {
		vi.useFakeTimers();
		vi.spyOn(sessionStore, "getStreamChoices").mockReturnValue([
			{ streamID: "guest-a", UUID: "uuid-a", label: "A" },
			{ streamID: "guest-b", UUID: "uuid-b", label: "B" }
		]);
		const send = vi.spyOn(vdoClient, "sendCommand").mockResolvedValue({ result: true });
		selectedTargetStore.setSelectedStreamID("guest-a");
		const handler = new GuestCommandAction();
		const action = { id: "selection-confirmation", isKey: () => true, setImage: vi.fn(), setTitle: vi.fn(), setState: vi.fn(), showOk: vi.fn(), showAlert: vi.fn() };
		const event = { action, payload: { settings: { command: "hangup", targetMode: "selected" } } } as never;
		await handler.onKeyDown(event);
		expect(send).not.toHaveBeenCalled();
		expect(action.setTitle).toHaveBeenLastCalledWith("A\nPress again");
		if (changed) selectedTargetStore.setSelectedStreamID("guest-b");
		await handler.onKeyDown(event);
		if (changed) {
			expect(send).not.toHaveBeenCalled();
			expect(action.setTitle).toHaveBeenLastCalledWith("B\nPress again");
			await handler.onKeyDown(event);
		}
		expect(send).toHaveBeenCalledOnce();
		expect(send.mock.calls[0][0]).toEqual({ action: "hangup", target: changed ? "uuid-b" : "uuid-a" });
	});

	it.each([
		["forward", "streamId", "guest-a", "Alice\nPress again"],
		["forward", "streamId", "uuid-a", "Alice\nPress again"],
		["hangup", "firstHeld", "", "Alice\nPress again"],
		["hangup", "slot", "2", "Alex John…\nPress again"],
		["hangup", "slot", "3", "🎧🎧🎧…\nPress again"],
		["hangup", "streamId", "unknown", "Press\nagain"],
		["recoverStream", "slot", "1", "Press\nagain"]
	])("keeps the correct %s prompt for %s %s through polls", async (command, targetMode, target, title) => {
		vi.useFakeTimers();
		vi.spyOn(sessionStore, "getStreamChoices").mockReturnValue([
			{ streamID: "guest-a", UUID: "uuid-a", label: "Alice", position: 1, held: true },
			{ streamID: "guest-b", label: " Alex\nJohnson ", position: 2 },
			{ streamID: "guest-c", label: "🎧🎧🎧🎧🎧", position: 3 }
		]);
		const send = vi.spyOn(vdoClient, "sendCommand").mockResolvedValue({ result: true });
		const handler = new GuestCommandAction();
		const action = { id: "guest", isKey: () => true, setImage: vi.fn(), setTitle: vi.fn(), setState: vi.fn(), showOk: vi.fn() };
		const settings = { command, targetMode, target, value: "room", title: "My key" };
		const event = { action, payload: { settings } } as never;
		await handler.onKeyDown(event);
		expect(action.setTitle).toHaveBeenLastCalledWith(title);
		await handler.onDidReceiveSettings(event);
		expect(action.setTitle).toHaveBeenLastCalledWith(title);
		expect(send).not.toHaveBeenCalled();
		if (command === "forward") {
			await handler.onKeyDown(event);
			expect(send).toHaveBeenCalledOnce();
			expect(send.mock.calls[0][0]).toMatchObject({ action: "forward", target, value: "room" });
		}
		await vi.advanceTimersByTimeAsync(2200);
		expect(action.setTitle).toHaveBeenLastCalledWith("My key");
	});
});
