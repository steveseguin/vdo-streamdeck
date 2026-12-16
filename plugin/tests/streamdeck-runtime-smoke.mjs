import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";

const __dirname = dirname(fileURLToPath(import.meta.url));
const pluginRoot = resolve(__dirname, "..");
const builtPluginRoot = process.argv[2] ? resolve(process.argv[2]) : join(pluginRoot, "ninja.vdo.streamdeck.sdPlugin");
const builtPluginEntry = join(builtPluginRoot, "bin", "plugin.js");
const apiKey = "runtime-test-key";

if (!existsSync(builtPluginEntry)) {
	throw new Error("Compiled plugin missing. Run `npm run build` before `npm run test:runtime`.");
}

const isolatedRoot = await mkdtemp(join(tmpdir(), "vdo-streamdeck-runtime-"));
const isolatedPluginRoot = join(isolatedRoot, "ninja.vdo.streamdeck.sdPlugin");
await cp(builtPluginRoot, isolatedPluginRoot, { recursive: true });

const apiRequests = [];
const apiSocketMessages = [];
let listGuests = {};
let relayUnavailable = false;
let pageUnavailable = false;
const apiState = {
	localMuted: false,
	guestMuted: false,
	guestVolume: 100,
	studio: undefined,
	guestScene1: false
};

const apiServer = createServer((request, response) => {
	const segments = (request.url || "")
		.split("?")[0]
		.split("/")
		.filter(Boolean)
		.map(decodeURIComponent);
	const [key, action, target, value] = segments;
	apiRequests.push({ key, action, target, value });

	response.writeHead(key === apiKey ? 200 : 404, { "content-type": "application/json" });
	if (key !== apiKey) {
		response.end(JSON.stringify(false));
		return;
	}
	if (pageUnavailable) {
		response.end("failed");
		return;
	}
	if (action === "getDetails") {
		response.end(
			JSON.stringify({
				...listGuests,
				local: {
					streamID: "local",
					label: "Director",
					localStream: true,
					director: true,
					studio: apiState.studio,
					position: 1,
					slot: 2,
					audioTrack: true,
					videoTrack: false,
					muted: apiState.localMuted,
					videoMuted: true,
					ptz: true
				},
				guest: {
					streamID: "guest",
					label: "Runtime Guest",
					position: 2,
					slot: 1,
					audioTrack: true,
					videoTrack: true,
					directorMuted: apiState.guestMuted,
					videoVolume: 1,
					scenes: { 1: apiState.guestScene1 },
					others: { volume: String(apiState.guestVolume), "mute-guest": apiState.guestMuted }
				}
			})
		);
		return;
	}
	if (action === "studioScene") {
		const valid = apiState.studio && target === "2";
		if (valid) apiState.studio.active = 2;
		response.end(JSON.stringify(!!valid));
		return;
	}
	if (action === "getGuestList") {
		response.end(
			JSON.stringify({
				1: { streamID: "local", label: "Director" },
				2: { streamID: "guest", label: "Runtime Guest" }
			})
		);
		return;
	}
	if (action === "volume" && target === "1") {
		apiState.guestVolume = Number(value);
		response.end(JSON.stringify(apiState.guestVolume));
		return;
	}
	if (action === "mic" && target === "1") {
		apiState.guestMuted = value === "toggle" ? !apiState.guestMuted : value === "false";
		response.end(JSON.stringify(!apiState.guestMuted));
		return;
	}
	if (action === "mic" && typeof target !== "undefined") {
		apiState.localMuted = target === "toggle" ? !apiState.localMuted : target === "false";
		response.end(JSON.stringify(!apiState.localMuted));
		return;
	}
	if (action === "addScene" && target === "1") {
		apiState.guestScene1 = !apiState.guestScene1;
		response.end(JSON.stringify(apiState.guestScene1));
		return;
	}
	response.end(JSON.stringify(true));
});
const apiWebSockets = new WebSocketServer({ noServer: true });
apiServer.on("upgrade", (request, socket, head) => {
	if (relayUnavailable) {
		socket.destroy();
		return;
	}
	apiWebSockets.handleUpgrade(request, socket, head, client => apiWebSockets.emit("connection", client, request));
});
apiWebSockets.on("connection", socket => {
	socket.on("message", raw => apiSocketMessages.push(JSON.parse(raw.toString())));
});
await listen(apiServer);
const apiPort = apiServer.address().port;

const streamDeckMessages = [];
const contextSettings = new Map();
let streamDeckSocket;
let holdListSettings = false;
const pendingListSettings = [];
const streamDeckServer = new WebSocketServer({ host: "127.0.0.1", port: 0 });
await onceListening(streamDeckServer);
streamDeckServer.on("connection", socket => {
	streamDeckSocket = socket;
	socket.on("message", raw => {
		const message = JSON.parse(raw.toString());
		streamDeckMessages.push(message);
		if (message.event === "getGlobalSettings") {
			sendToPlugin({
				event: "didReceiveGlobalSettings",
				payload: {
					settings: {
						apiKey,
						apiHost: `127.0.0.1:${apiPort}`,
						useTls: false,
						httpFallback: true,
						requestTimeoutMs: 1000,
						detailsPollMs: 200
					}
				}
			});
		} else if (message.event === "getSettings") {
			if (holdListSettings && message.context === "guests-list") {
				pendingListSettings.push(message);
				return;
			}
			sendToPlugin({
				action: message.action,
				context: message.context,
				event: "didReceiveSettings",
				device: "runtime-device",
				payload: { settings: contextSettings.get(message.context) || {}, coordinates: { column: 0, row: 0 } }
			});
		} else if (message.event === "setSettings") {
			contextSettings.set(message.context, message.payload || {});
		}
	});
});

const streamDeckPort = streamDeckServer.address().port;
const child = spawn(
	process.execPath,
	[
		join(isolatedPluginRoot, "bin", "plugin.js"),
		"-port",
		String(streamDeckPort),
		"-pluginUUID",
		"runtime-plugin",
		"-registerEvent",
		"registerPlugin",
		"-info",
		JSON.stringify({
			application: { language: "en", platform: "windows", platformVersion: "10.0.0", version: "7.5.0" },
			colors: {},
			devicePixelRatio: 2,
			devices: [
				{
					id: "runtime-device",
					name: "Runtime Stream Deck +",
					size: { columns: 8, rows: 4 },
					type: 7
				}
			],
			plugin: { uuid: "ninja.vdo.streamdeck", version: "0.1.13.0" }
		}),
	],
	{
		cwd: isolatedPluginRoot,
		env: process.env,
		stdio: ["ignore", "pipe", "pipe"],
		windowsHide: true
	}
);

let stdout = "";
let stderr = "";
child.stdout.setEncoding("utf8");
child.stderr.setEncoding("utf8");
child.stdout.on("data", chunk => (stdout += chunk));
child.stderr.on("data", chunk => (stderr += chunk));

try {
	await waitFor(
		() => streamDeckMessages.some(message => message.event === "registerPlugin" && message.uuid === "runtime-plugin"),
		"plugin registration"
	);
	await waitFor(
		() => apiRequests.some(request => request.action === "getDetails") && apiRequests.some(request => request.action === "getGuestList"),
		"initial VDO state polling"
	);

	const selectSettings = { mode: "fixed", targetMode: "slot", target: "1", title: "" };
	const guestMicSettings = { command: "mic", targetMode: "slot", target: "1", behavior: "toggle", title: "" };
	const localMicSettings = { command: "mic", behavior: "toggle", title: "" };
	const volumeSettings = {
		scope: "guest",
		targetMode: "slot",
		target: "1",
		control: "volume",
		value: "100",
		min: "0",
		max: "200",
		step: "5",
		resetValue: "100",
		intervalMs: 20,
		pushAction: "reset",
		title: ""
	};
	const ptzSettings = {
		scope: "guest",
		targetMode: "slot",
		target: "1",
		control: "zoom",
		step: "0.05",
		intervalMs: 20,
		pushAction: "none",
		title: ""
	};
	const cameraInactiveSettings = { command: "camera", behavior: "toggle", title: "" };
	const sceneSettings = { targetMode: "slot", target: "1", scene: "1", mode: "toggle", title: "" };
	const mixerSettings = { command: "layout", layout: "1", title: "" };
	const ptzKeySettings = {
		scope: "guest",
		targetMode: "slot",
		target: "1",
		control: "zoom",
		mode: "relative",
		direction: "positive",
		value: "0.1",
		title: ""
	};
	const customSettings = { action: "getDetails", title: "Runtime", awaitCallback: true };

	appear("ninja.vdo.streamdeck.connection", "connection", "Keypad", {}, 0);
	appear("ninja.vdo.streamdeck.select-guest", "select", "Keypad", selectSettings, 0);
	appear("ninja.vdo.streamdeck.guest-command", "guest-mic", "Keypad", guestMicSettings, 1);
	appear("ninja.vdo.streamdeck.local-control", "local-mic", "Keypad", localMicSettings, 2);
	appear("ninja.vdo.streamdeck.local-control", "local-camera-inactive", "Keypad", cameraInactiveSettings, 3);
	appear("ninja.vdo.streamdeck.guest-scene", "guest-scene", "Keypad", sceneSettings, 4);
	appear("ninja.vdo.streamdeck.mixer-control", "mixer", "Keypad", mixerSettings, 5);
	appear("ninja.vdo.streamdeck.ptz-key", "ptz-key", "Keypad", ptzKeySettings, 6);
	appear("ninja.vdo.streamdeck.custom-command", "custom", "Keypad", customSettings, 7);
	appear("ninja.vdo.streamdeck.value-dial", "guest-volume", "Encoder", volumeSettings, 0);
	appear("ninja.vdo.streamdeck.ptz-dial", "guest-ptz", "Encoder", ptzSettings, 1);

	await waitFor(
		() => hasOutput("connection", "setTitle", payload => payload.title === "Director\n2 streams"),
		"connected page identity rendering"
	);
	await waitFor(
		() => hasOutput("select", "setTitle", payload => payload.title === "Select\nG1"),
		"fixed G1 selection rendering"
	);
	await waitFor(
		() => hasOutput("guest-volume", "setFeedback", payload => feedbackValue(payload) === "100"),
		"guest volume readback rendering"
	);

	sendToPlugin({ event: "propertyInspectorDidAppear", action: "ninja.vdo.streamdeck.guest-command", context: "guest-mic", device: "runtime-device" });
	keyDown("ninja.vdo.streamdeck.select-guest", "select", selectSettings, 0);
	await waitFor(() => hasOutput("select", "setState", payload => payload.state === 1), "G1 selected state");
	assert.ok(hasEvent("select", "showOk"), "Select Guest should acknowledge a valid fixed target");
	await waitFor(() => hasOutput("guest-mic", "sendToPropertyInspector", payload => payload.type === "targetChoices" && payload.selectedStreamID === "guest"), "selected guest updates the open inspector");

	// A guest can join, change names or leave while the same inspector stays open.
	const targets = () => streamDeckMessages.filter(message => message.context === "guest-mic" && message.event === "sendToPropertyInspector" && message.payload.type === "targetChoices");
	const currentGuests = () => targets().at(-1).payload.streams;
	sendToPlugin({ event: "sendToPlugin", action: "ninja.vdo.streamdeck.guest-command", context: "guest-mic", payload: { type: "requestTargets" } });
	await waitFor(() => targets().length >= 2, "explicit guest refresh");
	listGuests.extra = { streamID: "extra", label: "Taylor", position: 3 };
	await waitFor(() => currentGuests().some(guest => guest.label === "Taylor"), "open inspector reports a new guest");
	listGuests.extra.label = "Taylor 2";
	await waitFor(() => currentGuests().some(guest => guest.label === "Taylor 2"), "open inspector reports a rename");
	delete listGuests.extra;
	await waitFor(() => currentGuests().length === 1, "open inspector drops departed guests");
	assert.equal(targets().at(-1).payload.selectedStreamID, "guest");
	const afterDeparture = targets().length;

	const initialDetailsRequests = apiRequests.filter(request => request.action === "getDetails").length;
	keyDown("ninja.vdo.streamdeck.connection", "connection", {}, 0);
	await waitFor(
		() => apiRequests.filter(request => request.action === "getDetails").length > initialDetailsRequests,
		"connection status refresh"
	);
	await waitFor(() => hasEvent("connection", "showOk"), "connection status success feedback");
	assert.equal(targets().length, afterDeparture, "unchanged details leave the open dropdown alone");

	keyDown("ninja.vdo.streamdeck.guest-command", "guest-mic", guestMicSettings, 1);
	await waitFor(
		() => apiRequests.some(request => request.action === "mic" && request.target === "1" && request.value === "toggle"),
		"guest mic HTTP command"
	);
	await waitFor(() => hasEvent("guest-mic", "showOk"), "guest mic success feedback");

	keyDown("ninja.vdo.streamdeck.local-control", "local-mic", localMicSettings, 2);
	await waitFor(
		() => apiRequests.some(request => request.action === "mic" && request.target === "toggle"),
		"local mic HTTP command"
	);
	await waitFor(() => hasEvent("local-mic", "showOk"), "local mic success feedback");

	const cameraRequestsBefore = apiRequests.filter(request => request.action === "camera").length;
	keyDown("ninja.vdo.streamdeck.local-control", "local-camera-inactive", cameraInactiveSettings, 3);
	await waitFor(() => hasEvent("local-camera-inactive", "showAlert"), "inactive local camera warning");
	assert.equal(
		apiRequests.filter(request => request.action === "camera").length,
		cameraRequestsBefore,
		"Inactive camera control must not send a command"
	);
	assert.equal(hasOutput("guest-mic", "sendToPropertyInspector", payload => payload.type === "actionError" && !!payload.message), false, "Camera errors must not appear on another key");
	sendToPlugin({ event: "propertyInspectorDidAppear", action: "ninja.vdo.streamdeck.local-control", context: "local-camera-inactive", device: "runtime-device" });
	sendToPlugin({ event: "sendToPlugin", action: "ninja.vdo.streamdeck.local-control", context: "local-camera-inactive", payload: { type: "requestStatus" } });
	await waitFor(() => hasOutput("local-camera-inactive", "sendToPropertyInspector", payload => payload.type === "actionError" && payload.context === "local-camera-inactive" && payload.message.includes("inactive")), "opening the inspector shows the action's previous error");
	sendToPlugin({ event: "propertyInspectorDidDisappear", action: "ninja.vdo.streamdeck.local-control", context: "local-camera-inactive", device: "runtime-device" });

	keyDown("ninja.vdo.streamdeck.guest-scene", "guest-scene", sceneSettings, 4);
	await waitFor(
		() => apiRequests.some(request => request.action === "addScene" && request.target === "1" && request.value === "1"),
		"guest scene command"
	);
	await waitFor(() => hasEvent("guest-scene", "showOk"), "guest scene success feedback");

	keyDown("ninja.vdo.streamdeck.mixer-control", "mixer", mixerSettings, 5);
	await waitFor(
		() => apiRequests.some(request => request.action === "layout" && request.target === "1"),
		"mixer layout command"
	);
	await waitFor(() => hasEvent("mixer", "showOk"), "mixer success feedback");

	const studioAction = "ninja.vdo.streamdeck.live-studio";
	const studioSettings = { command: "scene", scene: "2" };
	appear(studioAction, "studio", "Keypad", studioSettings, 5);
	keyDown(studioAction, "studio", studioSettings, 5);
	await waitFor(() => hasEvent("studio", "showAlert"), "Studio key warns on a regular director");
	assert.equal(apiRequests.some(request => request.action === "studioScene"), false);
	apiState.studio = { active: 1, scenes: ["Intro", "Interview"], auto: false };
	await waitFor(() => latestOutput("studio", "setTitle")?.payload.title === "Scene 2\nInterview", "Studio scene name");
	assert.equal(latestOutput("studio", "setState").payload.state, 0);
	keyDown(studioAction, "studio", studioSettings, 5);
	await waitFor(() => hasEvent("studio", "showOk") && latestOutput("studio", "setState")?.payload.state === 1, "Studio scene changes after key press");
	assert.equal(apiRequests.filter(request => request.action === "studioScene" && request.target === "2").length, 1);
	apiState.studio = { active: 1, scenes: ["Interview", "Intro"], auto: false };
	for (const socket of apiWebSockets.clients) socket.send(JSON.stringify({ update: { action: "studio", streamID: "local", value: apiState.studio } }));
	await waitFor(() => latestOutput("studio", "setTitle")?.payload.title === "Scene 2\nIntro" && latestOutput("studio", "setState")?.payload.state === 0, "Studio scene reorder and manual selection");
	const beforeRejection = streamDeckMessages.length;
	keyDown(studioAction, "studio", { command: "previous" }, 5);
	await waitFor(() => streamDeckMessages.slice(beforeRejection).some(message => message.context === "studio" && message.event === "showAlert"), "Studio rejects a command");
	assert.equal(streamDeckMessages.slice(beforeRejection).some(message => message.context === "studio" && message.event === "showOk"), false);
	apiState.studio = undefined;
	await waitFor(() => latestOutput("studio", "setTitle")?.payload.title === "Studio\nScene 2", "old scene names clear on page change");

	keyDown("ninja.vdo.streamdeck.ptz-key", "ptz-key", ptzKeySettings, 6);
	await waitFor(
		() => apiRequests.some(request => request.action === "ptzZoom" && request.target === "1" && request.value === "0.1"),
		"guest PTZ key command"
	);
	await waitFor(() => hasEvent("ptz-key", "showOk"), "guest PTZ key success feedback");

	const customDetailsRequests = apiRequests.filter(request => request.action === "getDetails").length;
	keyDown("ninja.vdo.streamdeck.custom-command", "custom", customSettings, 7);
	await waitFor(
		() => apiRequests.filter(request => request.action === "getDetails").length > customDetailsRequests,
		"custom command delivery"
	);
	await waitFor(() => hasEvent("custom", "showOk"), "custom command success feedback");

	dialRotate("ninja.vdo.streamdeck.value-dial", "guest-volume", volumeSettings, 1, 0);
	await waitFor(
		() => apiRequests.some(request => request.action === "volume" && request.target === "1" && request.value === "105"),
		"guest volume dial HTTP delivery"
	);
	await waitFor(
		() => hasOutput("guest-volume", "setFeedback", payload => feedbackValue(payload) === "105"),
		"guest volume 105 feedback"
	);
	await waitFor(() => contextSettings.get("guest-volume")?.value === "105", "guest volume settings persistence", 2500);
	const beforeVolumePoll = streamDeckMessages.length;
	await delay(500);
	// Dial.setTitle sends a separate setFeedback with only the title. Check every actual value update.
	const volumeFeedback = streamDeckMessages.slice(beforeVolumePoll).filter(message =>
		message.context === "guest-volume" && message.event === "setFeedback" &&
		(Object.hasOwn(message.payload, "value") || Object.hasOwn(message.payload.payload || {}, "value"))
	);
	assert.ok(volumeFeedback.length, "Expected dial feedback after polling guest volume");
	for (const message of volumeFeedback) {
		assert.equal(feedbackValue(message.payload), "105", "Polled VDO state must not snap guest volume back to media volume");
	}
	assert.equal(apiSocketMessages.some(message => message.action === "volume"), false, "Volume must use reliable HTTP while WS is open");

	dialDown("ninja.vdo.streamdeck.value-dial", "guest-volume", contextSettings.get("guest-volume"), 0);
	await waitFor(
		() => apiRequests.filter(request => request.action === "volume" && request.target === "1" && request.value === "100").length >= 1,
		"guest volume reset command"
	);
	await waitFor(() => contextSettings.get("guest-volume")?.value === "100", "guest volume reset persistence", 2500);

	dialRotate("ninja.vdo.streamdeck.ptz-dial", "guest-ptz", ptzSettings, 1, 1);
	await waitFor(
		() => apiRequests.some(request => request.action === "ptzZoom" && request.target === "1" && request.value === "0.05"),
		"guest PTZ dial HTTP delivery"
	);
	await waitFor(
		() => hasOutput("guest-ptz", "setFeedback", payload => feedbackValue(payload) === "Up"),
		"guest PTZ visible direction feedback"
	);
	assert.equal(apiSocketMessages.some(message => message.action === "ptzZoom"), false, "PTZ increments must use HTTP while WS is open");

	assert.ok(apiSocketMessages.some(message => message.join === apiKey), "Plugin should still join the live update WebSocket");

	// Inspector edits should repaint immediately even when no VDO state changes.
	const recordSettings = { command: "record", behavior: "on" };
	contextSettings.set("local-mic", recordSettings);
	sendToPlugin({ event: "didReceiveSettings", action: "ninja.vdo.streamdeck.local-control", context: "local-mic", device: "runtime-device", payload: { settings: recordSettings } });
	await waitFor(() => hasOutput("local-mic", "setImage", payload => payload.image === "imgs/command-record-neutral.png"), "record-specific key artwork");
	await waitFor(() => hasOutput("local-mic", "setTitle", payload => payload.title === "Record"), "inspector command title refresh");
	for (const message of streamDeckMessages.filter(message => message.event === "setImage")) {
		assert.ok(existsSync(join(isolatedPluginRoot, message.payload.image)), "Every runtime-selected image must ship in the isolated bundle");
	}

	// Changing a held key's mode releases the original press. The subsequent
	// physical key-up must not run the opposite mode's release and reopen the mic.
	const heldSettings = { command: "mic", behavior: "pushToTalk" };
	contextSettings.set("local-mic", heldSettings);
	keyDown("ninja.vdo.streamdeck.local-control", "local-mic", heldSettings, 2);
	await waitFor(() => apiState.localMuted === false, "push-to-talk press");
	const muteSettings = { command: "mic", behavior: "pushToMute" };
	contextSettings.set("local-mic", muteSettings);
	sendToPlugin({ event: "didReceiveSettings", action: "ninja.vdo.streamdeck.local-control", context: "local-mic", device: "runtime-device", payload: { settings: muteSettings } });
	await waitFor(() => apiState.localMuted === true, "push-to-talk settings-change release");
	const micRequestsAfterChange = apiRequests.filter(request => request.action === "mic").length;
	sendToPlugin({ event: "keyUp", action: "ninja.vdo.streamdeck.local-control", context: "local-mic", device: "runtime-device", payload: { controller: "Keypad", settings: muteSettings, coordinates: { column: 2, row: 0 } } });
	await delay(200);
	assert.equal(apiState.localMuted, true, "A late key-up must leave the microphone muted after changing PTT to PTM");
	assert.equal(apiRequests.filter(request => request.action === "mic").length, micRequestsAfterChange, "A consumed press must not send a second release");

	// Exercise the official SDK's minimal willDisappear ActionContext after PTT.
	contextSettings.set("local-mic", heldSettings);
	keyDown("ninja.vdo.streamdeck.local-control", "local-mic", heldSettings, 2);
	await waitFor(() => apiState.localMuted === false, "next push-to-talk press");
	sendToPlugin({ event: "willDisappear", action: "ninja.vdo.streamdeck.local-control", context: "local-mic", device: "runtime-device", payload: { controller: "Keypad", settings: heldSettings } });
	await waitFor(() => apiState.localMuted === true, "push-to-talk profile-switch release");

	// Exercise the list through the bundled SDK, including a delayed host
	// settings response after willDisappear rather than only mocked handlers.
	listGuests = Object.fromEntries(Array.from({ length: 13 }, (_, index) => [
		`extra-${index}`, { streamID: `extra-${index}`, label: `Extra ${index}`, position: index + 3, scenes: { custom: true } }
	]));
	listGuests.unpositioned = { streamID: "unpositioned", label: "Unpositioned" };
	listGuests.codirector = { streamID: "codirector", label: "Co-director", director: true, position: 50 };
	const listUuid = "ninja.vdo.streamdeck.guests-list";
	const listImages = () => streamDeckMessages.filter(message => message.context === "guests-list" && message.event === "setImage");
	const listSvg = message => {
		assert.ok(message.payload.image.startsWith("data:image/svg+xml;base64,"), "List images use SVG data URIs");
		return Buffer.from(message.payload.image.split(",")[1], "base64").toString("utf8");
	};
	const listLines = message => [...listSvg(message).matchAll(/<text[^>]*>(.*?)<\/text>/g)].map(match => match[1]);
	appear(listUuid, "guests-list", "Keypad", {}, 0);
	await waitFor(() => listImages().some(message => listLines(message).length === 12), "long guest roster", 5000);
	await waitFor(() => listImages().some(message => listLines(message).some(line => line.includes("Extra 12"))), "guest roster rotation", 5000);
	const shownGuests = listImages().flatMap(listLines);
	assert.ok(!shownGuests.some(line => /Director|Co-director|Unpositioned/.test(line)), "List excludes directors, local streams, and entries without API positions");
	assert.ok(listSvg(listImages().at(-1)).includes('fill="#1e2532"'), "List uses the neutral slate background");

	const updateList = async (settings, matchesHeader) => {
		const before = listImages().length;
		contextSettings.set("guests-list", settings);
		sendToPlugin({ event: "didReceiveSettings", action: listUuid, context: "guests-list", device: "runtime-device", payload: { settings } });
		// A previous poll or rotation can still be in flight when the inspector changes the scene.
		await waitFor(() => {
			const images = listImages();
			return images.length > before && matchesHeader(listLines(images.at(-1))[0]);
		}, "guest list settings refresh for " + (settings.scene || "all guests"));
	};
	await updateList({ scope: "scene", scene: "custom", headerTitle: "Scene {scene} ({count})" }, line => line.startsWith("Scene custom"));
	assert.equal(listLines(listImages().at(-1))[0], "Scene custom (13)", "Named scenes and header counts use current members");
	await updateList({ scope: "scene", scene: "empty", headerTitle: "Scene\n{scene}\n{count}\n" }, line => line === "Scene");
	assert.deepEqual(listLines(listImages().at(-1)), ["Scene", "empty", "0", ""], "Template newlines and trailing blank lines use separate SVG baselines");
	const unchangedImages = listImages().length;
	await delay(800);
	assert.equal(listImages().length, unchangedImages, "Unchanged list polling does not resend its image");

	await updateList({}, line => line.includes("Runtime Guest"));
	holdListSettings = true;
	await waitFor(() => pendingListSettings.length > 0, "pending Guests List settings request");
	sendToPlugin({ event: "willDisappear", action: listUuid, context: "guests-list", device: "runtime-device", payload: { controller: "Keypad", settings: {} } });
	await delay(100);
	const disappearedImages = listImages().length;
	for (const request of pendingListSettings) {
		sendToPlugin({ event: "didReceiveSettings", action: listUuid, context: request.context, device: "runtime-device", payload: { settings: {} } });
	}
	await delay(3250);
	assert.equal(listImages().length, disappearedImages, "Late settings responses must not restart rotation after a key disappears");
	holdListSettings = false;
	appear(listUuid, "guests-list", "Keypad", { scope: "scene", scene: "empty" }, 0);
	await waitFor(() => listImages().length > disappearedImages, "Guests List repaint after reappearing");
	// Relay retries must not mark working HTTP controls offline. The real SDK
	// must keep the status key ready while commands continue reaching the page.
	appear("ninja.vdo.streamdeck.local-control", "local-mic", "Keypad", localMicSettings, 2);
	await delay(100);
	const beforeRelayFailure = streamDeckMessages.length;
	relayUnavailable = true;
	for (const socket of apiWebSockets.clients) socket.terminate();
	await delay(3500);
	for (const behavior of ["off", "on", "off"]) {
		const settings = { ...localMicSettings, behavior };
		contextSettings.set("local-mic", settings);
		const before = streamDeckMessages.length;
		keyDown("ninja.vdo.streamdeck.local-control", "local-mic", settings, 2);
		await waitFor(() => streamDeckMessages.slice(before).some(message => message.context === "local-mic" && message.event === "showOk"), "HTTP mic command during relay failure");
		assert.equal(apiState.localMuted, behavior === "off");
	}
	assert.equal(streamDeckMessages.slice(beforeRelayFailure).some(message => message.context === "connection" && message.event === "setState" && message.payload.state === 0), false, "Healthy HTTP must keep the status key ready through relay retries");
	const inspector = { action: "ninja.vdo.streamdeck.local-control", context: "local-mic", device: "runtime-device" };
	sendToPlugin({ event: "propertyInspectorDidAppear", ...inspector });
	const status = () => latestOutput(inspector.context, "sendToPropertyInspector")?.payload;
	pageUnavailable = true;
	await waitFor(() => latestOutput("connection", "setTitle")?.payload.title === "No VDO\nPage", "real page loss reported while relay is unavailable");
	await waitFor(() => status()?.type === "status" && status().state === "no-page" && !status().ok, "open inspector reports page loss without a manual test");
	pageUnavailable = false;
	await waitFor(() => latestOutput("connection", "setState")?.payload.state === 1, "HTTP page recovery restores ready status");
	await waitFor(() => status()?.type === "status" && status().state === "connected" && status().ok, "open inspector reports page recovery");
	sendToPlugin({ event: "propertyInspectorDidDisappear", ...inspector });
	const closed = streamDeckMessages.length;
	pageUnavailable = true;
	await waitFor(() => latestOutput("connection", "setTitle")?.payload.title === "No VDO\nPage", "status key still updates after closing the inspector");
	assert.equal(streamDeckMessages.slice(closed).some(message => message.event === "sendToPropertyInspector"), false);
	console.log("streamdeck bundled runtime integration passed: every action type, polling, keys, dials, persistence, readback, transport, and HTTP status during relay failure");
} catch (error) {
	throw new Error(`${error instanceof Error ? error.message : String(error)}\nstdout:\n${stdout}\nstderr:\n${stderr}`);
} finally {
	// Windows keeps the temporary plugin directory in use until the child exits.
	if (child.pid && child.exitCode === null && child.signalCode === null) {
		const closed = new Promise(resolve => child.once("close", resolve));
		child.kill();
		await closed;
	}
	for (const client of streamDeckServer.clients) client.terminate();
	for (const client of apiWebSockets.clients) client.terminate();
	await closeWebSocketServer(streamDeckServer);
	apiWebSockets.close();
	await closeHttpServer(apiServer);
	await rm(isolatedRoot, { recursive: true, force: true, maxRetries: 3 });
}

function sendToPlugin(message) {
	if (!streamDeckSocket) throw new Error("Stream Deck runtime socket is not connected");
	streamDeckSocket.send(JSON.stringify(message));
}

function appear(action, context, controller, settings, column) {
	contextSettings.set(context, settings);
	sendToPlugin({
		action,
		context,
		device: "runtime-device",
		event: "willAppear",
		payload: { controller, coordinates: { column, row: 0 }, isInMultiAction: false, settings }
	});
}

function keyDown(action, context, settings, column) {
	sendToPlugin({
		action,
		context,
		device: "runtime-device",
		event: "keyDown",
		payload: { controller: "Keypad", coordinates: { column, row: 0 }, isInMultiAction: false, settings, state: 0, userDesiredState: 0 }
	});
}

function dialRotate(action, context, settings, ticks, column) {
	sendToPlugin({
		action,
		context,
		device: "runtime-device",
		event: "dialRotate",
		payload: { controller: "Encoder", coordinates: { column, row: 0 }, settings, ticks, pressed: false }
	});
}

function dialDown(action, context, settings, column) {
	sendToPlugin({
		action,
		context,
		device: "runtime-device",
		event: "dialDown",
		payload: { controller: "Encoder", coordinates: { column, row: 0 }, settings }
	});
}

function hasEvent(context, event) {
	return streamDeckMessages.some(message => message.context === context && message.event === event);
}

function hasOutput(context, event, predicate) {
	return streamDeckMessages.some(message => message.context === context && message.event === event && predicate(message.payload || {}));
}

function latestOutput(context, event) {
	return streamDeckMessages.findLast(message => message.context === context && message.event === event);
}

function feedbackValue(payload) {
	return String(payload?.payload?.value || payload?.value || "");
}

async function waitFor(predicate, label, timeoutMs = 5000) {
	const started = Date.now();
	while (!predicate()) {
		if (child.exitCode !== null) {
			throw new Error(`Plugin exited before ${label} with code ${child.exitCode}`);
		}
		if (Date.now() - started > timeoutMs) {
			throw new Error(`Timed out waiting for ${label}`);
		}
		await delay(20);
	}
}

function delay(milliseconds) {
	return new Promise(resolve => setTimeout(resolve, milliseconds));
}

function listen(server) {
	return new Promise((resolve, reject) => {
		server.once("error", reject);
		server.listen(0, "127.0.0.1", resolve);
	});
}

function onceListening(server) {
	return new Promise((resolve, reject) => {
		server.once("listening", resolve);
		server.once("error", reject);
	});
}

function closeWebSocketServer(server) {
	return new Promise(resolve => server.close(resolve));
}

function closeHttpServer(server) {
	return new Promise(resolve => server.close(resolve));
}
