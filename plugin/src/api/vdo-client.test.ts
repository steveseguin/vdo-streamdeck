import { afterEach, describe, expect, it, vi } from "vitest";
import type { GlobalSettings, VdoCallback, VdoCommandPayload } from "./types.js";
import { VdoClient } from "./vdo-client.js";
import { SessionStore } from "../state/session-store.js";

type VdoClientHarness = VdoClient & {
	settings: GlobalSettings;
	socket: { readyState: number; send: ReturnType<typeof vi.fn>; bufferedAmount?: number } | null;
	sendHttp(payload: VdoCommandPayload): Promise<VdoCallback>;
	buildEndpoint(protocol: "ws" | "wss" | "http" | "https", defaultPort?: string): string;
	buildHttpUrl(protocol: "http" | "https", payload: VdoCommandPayload): string;
	closeSocket(): void;
	handleMessage(raw: string): void;
};

describe("VdoClient", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it("expires a silent WebSocket page after a full poll and timeout, then accepts a fresh reply", () => {
		const now = vi.spyOn(Date, "now").mockReturnValue(1000);
		const client = new VdoClient() as VdoClientHarness;
		client.settings = { httpFallback: false, requestTimeoutMs: 1500, detailsPollMs: 4000 };
		const details = JSON.stringify({ callback: { action: "getDetails", result: {} } });
		client.handleMessage(details);
		now.mockReturnValue(5000);
		client.handleMessage(JSON.stringify({ update: { action: "studio", streamID: "local" } }));
		now.mockReturnValue(10500);
		client.checkWebSocketPageTimeout();
		expect(client.connectionState).toBe("connected");
		now.mockReturnValue(10501);
		client.checkWebSocketPageTimeout();
		expect(client.connectionState).toBe("timeout");
		client.handleMessage(details);
		expect(client.connectionState).toBe("connected");
		client.settings.httpFallback = true;
		now.mockReturnValue(25000);
		client.checkWebSocketPageTimeout();
		expect(client.connectionState).toBe("connected");
	});

	it("treats HTTP relay failed responses as no-page errors", async () => {
		const client = new VdoClient() as VdoClientHarness;
		client.settings = { apiKey: "key", apiHost: "api.example", useTls: true };
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("failed", { status: 200 })));

		await expect(client.sendHttp({ action: "getDetails", get: "request-1" })).rejects.toThrow("No VDO.Ninja page");
		expect(client.connectionState).toBe("no-page");
	});

	it("treats HTTP relay timeout responses as timeout errors", async () => {
		const client = new VdoClient() as VdoClientHarness;
		client.settings = { apiKey: "key", apiHost: "api.example", useTls: true };
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("timeout", { status: 200 })));

		await expect(client.sendHttp({ action: "mic", get: "request-1" })).rejects.toThrow("Timed out");
		expect(client.connectionState).toBe("timeout");
	});

	it.each([
		["getDetails", "timeout", "timeout"],
		["getGuestList", "timeout", "timeout"],
		["getDetails", "failed", "no-page"],
		["getGuestList", "failed", "no-page"],
		["getDetails", "unavailable", "error"]
	])("keeps fresh Studio keys when an older %s poll returns %s during reload", async (action, reply, state) => {
		const store = new SessionStore();
		const client = new VdoClient(() => store.getStudio()) as VdoClientHarness;
		client.settings = { apiKey: "key", apiHost: "api.example" };
		client.onState(state => store.setConnectionState(state));
		client.onCallback(reply => store.applyCallback(reply));
		const studio = { active: 1, scenes: ["Intro"], auto: true };
		const details = JSON.stringify({ callback: { action: "getDetails", result: { local: { localStream: true, studio } } } });
		client.handleMessage(details);
		vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => new Response(reply, { status: state === "error" ? 503 : 200 })));
		const oldPoll = client.sendCommand({ action });
		client.handleMessage(details);
		await expect(oldPoll).rejects.toThrow();
		expect(store.getStudio()).toEqual(studio);
		expect(client.connectionState).toBe("connected");
		await expect(client.sendCommand({ action })).rejects.toThrow();
		expect(client.connectionState).toBe(state);
		expect(store.getStudio()).toBeUndefined();
	});

	it("still reports timeouts for commands and non-Studio pages with concurrent replies", async () => {
		vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => new Response("timeout")));
		for (const action of ["studioScene", "getDetails"]) {
			const store = new SessionStore();
			const client = new VdoClient(() => store.getStudio()) as VdoClientHarness;
			client.settings = { apiKey: "key", apiHost: "api.example" };
			client.onState(state => store.setConnectionState(state));
			client.onCallback(reply => store.applyCallback(reply));
			const pending = client.sendCommand({ action });
			const studio = action === "studioScene" ? { active: 1, scenes: ["Intro"], auto: true } : undefined;
			client.handleMessage(JSON.stringify({ callback: { action: "getDetails", result: { local: { localStream: true, studio } } } }));
			await expect(pending).rejects.toThrow("Timed out");
			expect(client.connectionState).toBe("timeout");
		}
	});

	it("uses HTTP fallback for no-wait commands when WebSocket is closed", async () => {
		const client = new VdoClient() as VdoClientHarness;
		client.settings = { apiKey: "key", apiHost: "api.example", useTls: true, httpFallback: true };
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("true", { status: 200 })));

		await expect(client.sendCommand({ action: "mic" }, { awaitCallback: false })).resolves.toMatchObject({
			action: "mic",
			result: true
		});
	});

	it("prefers HTTP fallback for no-wait commands even when WebSocket is open", async () => {
		const client = new VdoClient() as VdoClientHarness;
		const send = vi.fn();
		client.settings = { apiKey: "key", apiHost: "api.example", useTls: true, httpFallback: true };
		client.socket = { readyState: 1, send };
		const fetchMock = vi.fn().mockResolvedValue(new Response("160", { status: 200 }));
		vi.stubGlobal("fetch", fetchMock);

		await expect(
			client.sendCommand({ action: "volume", target: 1, value: 160 }, { awaitCallback: false })
		).resolves.toMatchObject({
			action: "volume",
			target: 1,
			value: 160,
			result: 160
		});
		expect(fetchMock).toHaveBeenCalledWith(
			"https://api.example/key/volume/1/160",
			expect.objectContaining({ signal: expect.any(AbortSignal) })
		);
		expect(send).not.toHaveBeenCalled();
	});

	it("encodes simple commands with the existing HTTP GET route shape", async () => {
		const client = new VdoClient() as VdoClientHarness;
		client.settings = { apiKey: "key value", apiHost: "api.example", useTls: true, httpFallback: true };

		expect(client.buildHttpUrl("https", { action: "mic", value: "toggle" })).toBe("https://api.example/key%20value/mic/toggle");
		expect(client.buildHttpUrl("https", { action: "addScene", target: "guest/1", value: "Scene A" })).toBe(
			"https://api.example/key%20value/addScene/guest%2F1/Scene%20A"
		);
	});

	it("uses the HTTP GET route for awaited commands by default", async () => {
		const client = new VdoClient() as VdoClientHarness;
		client.settings = { apiKey: "key", apiHost: "api.example", useTls: true };
		const fetchMock = vi.fn().mockResolvedValue(new Response("false", { status: 200 }));
		vi.stubGlobal("fetch", fetchMock);

		await expect(client.sendCommand({ action: "camera", value: "toggle" })).resolves.toMatchObject({
			action: "camera",
			value: "toggle",
			result: false
		});
		expect(fetchMock).toHaveBeenCalledWith(
			"https://api.example/key/camera/toggle",
			expect.objectContaining({ signal: expect.any(AbortSignal) })
		);
	});

	it("times out an HTTP request that never answers", async () => {
		const client = new VdoClient() as VdoClientHarness;
		client.settings = {
			apiKey: "key",
			apiHost: "api.example",
			useTls: true,
			requestTimeoutMs: 20
		};
		vi.stubGlobal(
			"fetch",
			vi.fn((_url: string, options?: RequestInit) => {
				return new Promise<Response>((_resolve, reject) => {
					options?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
				});
			})
		);

		await expect(client.sendHttp({ action: "getDetails" })).rejects.toThrow(
			"Timed out waiting for getDetails HTTP response"
		);
		expect(client.connectionState).toBe("timeout");
	});

	it("keeps the HTTP timeout active while reading the response body", async () => {
		const client = new VdoClient() as VdoClientHarness;
		client.settings = {
			apiKey: "key",
			apiHost: "api.example",
			useTls: true,
			requestTimeoutMs: 20
		};
		vi.stubGlobal(
			"fetch",
			vi.fn((_url: string, options?: RequestInit) => {
				const body = new ReadableStream({
					start(controller) {
						options?.signal?.addEventListener("abort", () => {
							controller.error(new DOMException("Aborted", "AbortError"));
						});
					}
				});
				return Promise.resolve(new Response(body, { status: 200 }));
			})
		);

		await expect(client.sendHttp({ action: "getDetails" })).rejects.toThrow(
			"Timed out waiting for getDetails HTTP response"
		);
		expect(client.connectionState).toBe("timeout");
	});

	it("reports non-timeout fetch failures as connection errors", async () => {
		const client = new VdoClient() as VdoClientHarness;
		client.settings = { apiKey: "key", apiHost: "api.example", useTls: true };
		vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Network unavailable")));

		await expect(client.sendHttp({ action: "getDetails" })).rejects.toThrow("Network unavailable");
		expect(client.connectionState).toBe("error");
	});

	it("sends awaited commands without a callback ID in WebSocket-only mode", async () => {
		const client = new VdoClient() as VdoClientHarness;
		const send = vi.fn();
		client.settings = { apiKey: "key", apiHost: "api.example", useTls: true, httpFallback: false };
		client.socket = { readyState: 1, send };

		await expect(client.sendCommand({ action: "camera", value: "toggle" })).resolves.toMatchObject({
			action: "camera",
			value: "toggle"
		});
		expect(JSON.parse(send.mock.calls[0][0])).toEqual({
			action: "camera",
			value: "toggle"
		});
		expect(client.connectionState).not.toBe("connected");
	});

	it("keeps value2 commands on the raw WebSocket path without request IDs", async () => {
		const client = new VdoClient() as VdoClientHarness;
		const send = vi.fn();
		client.settings = { apiKey: "key", apiHost: "api.example", useTls: true, httpFallback: false };
		client.socket = { readyState: 1, send };

		await expect(client.sendCommand({ action: "zoom", value: 0.5, value2: "abs" })).resolves.toMatchObject({
			action: "zoom",
			value: 0.5,
			value2: "abs"
		});
		expect(JSON.parse(send.mock.calls[0][0])).toEqual({
			action: "zoom",
			value: 0.5,
			value2: "abs"
		});
	});

	it("skips overloaded no-wait realtime commands without dropping discrete commands", async () => {
		const client = new VdoClient() as VdoClientHarness;
		const send = vi.fn();
		client.settings = { apiKey: "key", apiHost: "api.example", useTls: true, httpFallback: false };
		client.socket = { readyState: 1, bufferedAmount: 262145, send };

		await expect(client.sendCommand({ action: "ptzZoom", target: "guest1", value: 0.1 }, { awaitCallback: false })).resolves.toMatchObject({
			action: "ptzZoom",
			target: "guest1",
			value: 0.1
		});
		expect(send).not.toHaveBeenCalled();
		expect(client.getTransportStats()).toMatchObject({
			skippedRealtimeCommands: 1
		});

		await client.sendCommand({ action: "setslot", target: "guest1", value: 2 }, { awaitCallback: false });
		expect(JSON.parse(send.mock.calls[0][0])).toEqual({
			action: "setslot",
			target: "guest1",
			value: 2
		});
	});

	it("terminates connecting sockets without emitting unhandled close errors", () => {
		const client = new VdoClient() as VdoClientHarness;
		const socket = {
			readyState: 0,
			removeAllListeners: vi.fn(),
			on: vi.fn(),
			terminate: vi.fn(),
			close: vi.fn()
		};
		client.socket = socket as unknown as VdoClientHarness["socket"];

		expect(() => client.closeSocket()).not.toThrow();

		expect(socket.removeAllListeners).toHaveBeenCalled();
		expect(socket.on).toHaveBeenCalledWith("error", expect.any(Function));
		expect(socket.terminate).toHaveBeenCalled();
		expect(socket.close).not.toHaveBeenCalled();
		expect(client.socket).toBeNull();
	});

	it("emits HTTP fallback callbacks through the normal callback path", async () => {
		const client = new VdoClient() as VdoClientHarness;
		client.settings = { apiKey: "key", apiHost: "api.example", useTls: true, httpFallback: true };
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(
				new Response(JSON.stringify({ local123: { streamID: "local123", localStream: true } }), { status: 200 })
			)
		);
		const callbacks: VdoCallback[] = [];
		client.onCallback(callback => callbacks.push(callback));

		await client.sendCommand({ action: "getDetails" });

		expect(callbacks).toHaveLength(1);
		expect(callbacks[0]).toMatchObject({
			action: "getDetails",
			result: { local123: { streamID: "local123", localStream: true } }
		});
		expect(client.connectionState).toBe("connected");
	});

	it("builds API endpoints without double-appending ports or protocols", () => {
		const client = new VdoClient() as VdoClientHarness;
		client.settings = { apiKey: "key", apiHost: "localhost:8080", useTls: false };
		expect(client.buildEndpoint("ws", "80")).toBe("ws://localhost:8080");

		client.settings = { apiKey: "key", apiHost: "https://api.vdo.ninja/", useTls: true };
		expect(client.buildEndpoint("wss", "443")).toBe("wss://api.vdo.ninja:443");
		expect(client.buildEndpoint("https")).toBe("https://api.vdo.ninja");
	});
});
