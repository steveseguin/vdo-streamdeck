import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocalControlAction } from "../src/actions/local-control.js";
import { GuestCommandAction } from "../src/actions/guest-command.js";
import { MixerControlAction } from "../src/actions/mixer-control.js";
import { sessionStore, vdoClient } from "../src/services.js";

describe("dangerous-action confirmation lifecycle", () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.restoreAllMocks(); });
	for (const [name, Action, settings] of [
		["local", LocalControlAction, { command: "hangup" }],
		["guest", GuestCommandAction, { command: "hangup", target: "1" }],
		["mixer", MixerControlAction, { command: "transferAllGuests", transferRoom: "test-room" }]
	] as const) {
		const prompt = name === "guest" ? "Test Guest\nPress again" : "Press\nagain";
		it(`${name} consumes a confirmation before waiting for the command`, async () => {
			vi.spyOn(sessionStore, "getStreamChoices").mockReturnValue([{ streamID: "test-guest", label: "Test Guest", position: 1 }]);
			let finish!: () => void;
			const pending = new Promise<{ result: boolean }>(resolve => { finish = () => resolve({ result: true }); });
			const send = vi.spyOn(vdoClient, "sendCommand").mockReturnValue(pending);
			const handler = new Action();
			const action = { id: "slow", isKey: () => true, setImage: vi.fn(), setTitle: vi.fn(), setState: vi.fn(), showOk: vi.fn(), showAlert: vi.fn() };
			const event = { action, payload: { settings } } as never;
			await handler.onKeyDown(event);
			const confirmed = handler.onKeyDown(event);
			const third = handler.onKeyDown(event);
			finish();
			await Promise.all([confirmed, third]);
			expect(send).toHaveBeenCalledOnce();
			expect(action.setTitle).toHaveBeenLastCalledWith(prompt);
			await handler.onKeyDown(event);
			expect(send).toHaveBeenCalledTimes(2);
		});

		it(`${name} expiration cannot repaint an edited key`, async () => {
			const handler = new Action();
			const action = { id: "edited", isKey: () => true, setImage: vi.fn(), setTitle: vi.fn(), setState: vi.fn() };
			await handler.onKeyDown({ action, payload: { settings } } as never);
			await handler.onDidReceiveSettings({ action, payload: { settings: { ...settings, title: "Changed" } } } as never);
			expect(action.setTitle).toHaveBeenLastCalledWith("Changed");
			await vi.advanceTimersByTimeAsync(3000);
			expect(action.setTitle).toHaveBeenLastCalledWith("Changed");
		});

		it(`${name} keeps the confirmation window when identical settings arrive in a different order`, async () => {
			vi.spyOn(sessionStore, "getStreamChoices").mockReturnValue([{ streamID: "test-guest", label: "Test Guest", position: 1 }]);
			const send = vi.spyOn(vdoClient, "sendCommand").mockResolvedValue({ result: true });
			const handler = new Action();
			const action = { id: "timed", isKey: () => true, setImage: vi.fn(), setTitle: vi.fn(), setState: vi.fn(), showOk: vi.fn() };
			const first = { action, payload: { settings: { ...settings, title: "Original" } } } as never;
			const reordered = { action, payload: { settings: { title: "Original", ...settings } } } as never;
			await handler.onKeyDown(first);
			await handler.onDidReceiveSettings(reordered);
			await vi.advanceTimersByTimeAsync(name === "mixer" ? 2499 : 1999);
			await handler.onKeyDown(reordered);
			expect(send).toHaveBeenCalledOnce();
			await handler.onKeyDown(first);
			await vi.advanceTimersByTimeAsync(3000);
			expect(action.setTitle).toHaveBeenLastCalledWith("Original");
			await handler.onKeyDown(first);
			expect(send).toHaveBeenCalledOnce();
		});

		for (const transition of ["unchanged", "echo", "settings", "disappear"]) {
			it(`${name} confirmation handles ${transition}`, async () => {
				const send = vi.spyOn(vdoClient, "sendCommand").mockResolvedValue({ result: true });
				vi.spyOn(sessionStore, "getStreamChoices").mockReturnValue([{ streamID: "test-guest", UUID: "guest-uuid", label: "Test Guest", position: 1 }]);
				const handler = new Action();
				const action = { id: "confirmation-test", isKey: () => true, setImage: vi.fn(), setTitle: vi.fn(), setState: vi.fn(), showOk: vi.fn(), showAlert: vi.fn() };
				const event = { action, payload: { settings } } as never;
				await handler.onKeyDown(event);
				expect(send).not.toHaveBeenCalled();
				expect(action.setTitle).toHaveBeenLastCalledWith(prompt);
				// A state poll redraws the key while it is armed.
				await (handler as unknown as { render(a: unknown, s: unknown): Promise<void> }).render(action, settings);
				expect(action.setTitle).toHaveBeenLastCalledWith(prompt);
				if (transition === "echo") {
					// Each state poll's getSettings reply arrives as didReceiveSettings.
					await handler.onDidReceiveSettings({ action, payload: { settings } } as never);
				} else if (transition === "settings") {
					await handler.onDidReceiveSettings({ action, payload: { settings: { ...settings, title: "Updated action" } } } as never);
				} else if (transition === "disappear") {
					await handler.onWillDisappear?.(event);
					await handler.onWillAppear(event);
				}
				await handler.onKeyDown(event);
				if (transition === "unchanged" || transition === "echo") {
					expect(action.showOk).toHaveBeenCalledOnce();
				} else {
					expect(send).not.toHaveBeenCalled();
					expect(action.showOk).not.toHaveBeenCalled();
					expect(action.setTitle).toHaveBeenLastCalledWith(prompt);
				}
			});
		}
	}
});
