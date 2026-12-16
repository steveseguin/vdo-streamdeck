import { describe, expect, it } from "vitest";
import { SessionStore } from "./session-store.js";

describe("SessionStore", () => {
	it("reads Live Studio scenes only from the current local page and clears them on reconnect", () => {
		const store = new SessionStore();
		const studio = { active: 1, scenes: ["Intro", "Interview"], auto: true };
		const local = { localStream: true, director: true, studio };
		store.setConnectionState("connected");
		store.applyCallback({ action: "getDetails", result: { local, guest: { studio } } });
		expect(store.getStudio()).toEqual(studio);
		store.applyUpdate({ action: "studio", streamID: "guest", value: { ...studio, active: 2 } });
		expect(store.getStudio()?.active).toBe(1);
		store.applyUpdate({ action: "studio", streamID: "local", value: { ...studio, active: 2, auto: false } });
		expect(store.getStudio()).toMatchObject({ active: 2, auto: false });
		store.applyUpdate({ action: "details", value: { local: { muted: true } } });
		expect(store.getStudio()?.active).toBe(2);
		store.setConnectionState("connecting");
		store.setConnectionState("connected");
		expect(store.getStudio()).toBeUndefined();
		store.applyCallback({ action: "getDetails", result: { local } });
		expect(store.getStudio()).toEqual(studio);
		store.applyCallback({ action: "getDetails", result: { local: { localStream: true, director: true } } });
		expect(store.getStudio()).toBeUndefined();
	});

	it("keeps newer Studio feedback without losing other fields in a delayed reply", () => {
		const store = new SessionStore();
		store.setConnectionState("connected");
		const intro = { scenes: ["Intro", "Interview"], active: 1, auto: true, revision: 10 };
		const live = { ...intro, active: 2, auto: false, revision: 11 };
		const local = { localStream: true, studio: intro };
		store.applyCallback({ action: "getDetails", result: { local } });
		store.applyUpdate({ action: "studio", value: live });
		store.applyCallback({ action: "getDetails", result: { local: { ...local, muted: true }, guest: { label: "Alice" } } });
		expect(store.getStudio()).toEqual(live);
		expect(store.getLocalBoolean("muted")).toBe(true);
		expect(store.getStreamChoices()[0].label).toBe("Alice");
		store.applyUpdate({ action: "details", value: { local: { ...local, muted: false } } });
		store.applyUpdate({ action: "studio", value: intro });
		expect(store.getStudio()).toEqual(live);
		expect(store.getLocalBoolean("muted")).toBe(false);
		store.applyCallback({ action: "getDetails", result: { local: { ...local, studio: { ...intro, revision: 12 } } } });
		expect(store.getStudio()?.active).toBe(1);
		store.applyCallback({ action: "getDetails", result: { otherRoom: local } });
		expect(store.getStudio()).toEqual(intro);
	});

	it("ignores incomplete Live Studio snapshots", () => {
		const store = new SessionStore();
		store.setConnectionState("connected");
		for (const studio of [
			{}, { active: 1, scenes: ["A"] }, { active: 0, scenes: ["A"], auto: false },
			{ active: 2, scenes: ["A"], auto: false }, { active: 1, scenes: [null], auto: false }, { active: 1, scenes: [" "], auto: true }
		]) {
			store.applyCallback({ action: "getDetails", result: { local: { localStream: true, studio } } });
			expect(store.getStudio()).toBeUndefined();
		}
	});

	it("normalizes getDetails callbacks and local state", () => {
		const store = new SessionStore();
		store.applyCallback({
			action: "getDetails",
			result: {
				local123: {
					streamID: "local123",
					localStream: true,
					muted: true,
					videoMuted: false,
					speakerMuted: false
				},
				guest123: {
					streamID: "guest123",
					label: "Guest"
				}
			}
		});

		expect(store.getStreamCount()).toBe(2);
		expect(store.getLocalBoolean("muted")).toBe(true);
		expect(store.getLocalBoolean("videoMuted")).toBe(false);
	});

	it("applies local update events", () => {
		const store = new SessionStore();
		store.applyCallback({
			action: "getDetails",
			result: {
				local123: {
					streamID: "local123",
					localStream: true,
					muted: true
				}
			}
		});

		store.applyUpdate({ action: "muted", value: false });
		expect(store.getLocalBoolean("muted")).toBe(false);
	});

	it("reads screen sharing from the publisher on connect and on live updates", () => {
		const store = new SessionStore();
		const publisher = { streamID: "cam", localStream: true, screenSharing: false };
		store.applyCallback({ action: "getDetails", result: { cam: publisher } });
		expect(store.getLocalBoolean("screenShareActive")).toBeUndefined();

		store.applyCallback({ action: "getDetails", result: {
			cam: { ...publisher, screenShareActive: true },
			"cam:s": { streamID: "cam:s", localStream: true, tally: ["screen"] }
		} });
		expect(store.getLocalBoolean("screenShareActive")).toBe(true);
		store.applyUpdate({ action: "screenShareActive", streamID: "other", value: false });
		expect(store.getLocalBoolean("screenShareActive")).toBe(true);
		store.applyUpdate({ action: "screenShareActive", streamID: "cam", value: false });
		expect(store.getLocalBoolean("screenShareActive")).toBe(false);
		expect(store.getStream("cam:s")?.screenShareActive).toBeUndefined();
	});

	it("merges partial details updates without dropping existing room state", () => {
		const store = new SessionStore();
		store.applyCallback({
			action: "getDetails",
			result: {
				local123: {
					streamID: "local123",
					localStream: true,
					muted: true
				},
				guest123: {
					streamID: "guest123",
					label: "Guest",
					scenes: { custom_scene: true }
				}
			}
		});

		store.applyUpdate({
			action: "details",
			value: {
				local123: {
					streamID: "local123",
					videoMuted: true
				}
			}
		});

		expect(store.getStreamCount()).toBe(2);
		expect(store.getLocalBoolean("muted")).toBe(true);
		expect(store.getLocalBoolean("videoMuted")).toBe(true);
		expect(store.getStream("guest123")?.scenes).toEqual({ custom_scene: true });
	});

	it("unwraps nested details entries from sync-state style payloads", () => {
		const store = new SessionStore();
		store.applyUpdate({
			action: "details",
			value: {
				guest123: {
					guest123: {
						streamID: "guest123",
						label: "Nested Guest",
						others: { "remove-queue": true }
					}
				}
			}
		});

		expect(store.getStreamCount()).toBe(1);
		expect(store.getStream("guest123")?.label).toBe("Nested Guest");
		expect(store.getStream("guest123")?.others).toEqual({ "remove-queue": true });
	});

	it("merges targeted getDetails callbacks without replacing full state", () => {
		const store = new SessionStore();
		store.applyCallback({
			action: "getDetails",
			result: {
				local123: { streamID: "local123", localStream: true },
				guest123: { streamID: "guest123", label: "Guest" }
			}
		});

		store.applyCallback({
			action: "getDetails",
			value: "guest123",
			result: {
				guest123: { streamID: "guest123", muted: true }
			}
		});

		expect(store.getStreamCount()).toBe(2);
		expect(store.getStream("guest123")?.label).toBe("Guest");
		expect(store.getStream("guest123")?.muted).toBe(true);
	});

	it("applies remote stream updates and position changes", () => {
		const store = new SessionStore();
		store.applyCallback({
			action: "getDetails",
			result: {
				guest123: { streamID: "guest123", label: "Guest" }
			}
		});

		store.applyUpdate({ action: "remoteMuted", streamID: "guest123", value: true });
		store.applyUpdate({ action: "remoteVideoMuted", streamID: "guest123", value: "true" });
		store.applyUpdate({ action: "directorVideoHide", streamID: "guest123", value: true });
		store.applyUpdate({ action: "positionChange", value: { guest123: 3 } });

		const guest = store.getStream("guest123");
		expect(guest?.muted).toBe(true);
		expect(guest?.videoMuted).toBe(true);
		expect(guest?.directorVideoHide).toBe(true);
		expect(guest?.position).toBe(3);
	});

	it("preserves director-only mute state across incomplete detail polls", () => {
		const store = new SessionStore();
		store.applyCallback({
			action: "getDetails",
			result: {
				guest123: { streamID: "guest123", label: "Guest", muted: false, videoMuted: false }
			}
		});

		store.applyUpdate({ action: "directorMuted", streamID: "guest123", value: true });
		store.applyUpdate({ action: "directorVideoHide", streamID: "guest123", value: true });
		store.applyCallback({
			action: "getDetails",
			result: {
				guest123: { streamID: "guest123", label: "Guest", muted: false, videoMuted: false }
			}
		});

		expect(store.getStream("guest123")?.directorMuted).toBe(true);
		expect(store.getStream("guest123")?.directorVideoHide).toBe(true);

		store.applyCallback({
			action: "getDetails",
			result: {
				guest123: {
					streamID: "guest123",
					label: "Guest",
					directorMuted: false,
					directorVideoHide: false
				}
			}
		});

		expect(store.getStream("guest123")?.directorMuted).toBe(false);
		expect(store.getStream("guest123")?.directorVideoHide).toBe(false);
	});

	it("normalizes director mute state exposed through detail controls", () => {
		const store = new SessionStore();
		store.applyCallback({
			action: "getDetails",
			result: {
				guest123: {
					streamID: "guest123",
					others: { "mute-guest": "1", "hide-guest": "0" }
				}
			}
		});

		expect(store.getStream("guest123")?.directorMuted).toBe(true);
		expect(store.getStream("guest123")?.directorVideoHide).toBe(false);
	});

	it("reads guest camera state from the director's video-off control", () => {
		const store = new SessionStore();
		store.applyCallback({
			action: "getDetails",
			result: {
				guest123: { streamID: "guest123", others: { "mute-video-guest": "1", "hide-guest": "0" } }
			}
		});

		expect(store.getStream("guest123")?.directorVideoHide).toBe(true);
	});

	it("preserves codirector update state on the local stream", () => {
		const store = new SessionStore();
		store.applyCallback({
			action: "getDetails",
			result: {
				local123: { streamID: "local123", localStream: true, director: false }
			}
		});

		store.applyUpdate({ action: "codirector", value: true });

		expect(store.getLocalStream()?.director).toBe(true);
		expect(store.getLocalStream()?.codirector).toBe(true);
	});

	it("removes ended viewer streams using update value", () => {
		const store = new SessionStore();
		store.applyCallback({
			action: "getDetails",
			result: {
				local123: { streamID: "local123", localStream: true },
				guest123: { streamID: "guest123", label: "Guest" }
			}
		});
		store.applyCallback({
			action: "getGuestList",
			result: {
				"1": { streamID: "guest123", label: "Guest" }
			}
		});

		store.applyUpdate({ action: "endViewConnection", streamID: "local123", value: "guest123" });

		expect(store.getStreamCount()).toBe(1);
		expect(store.getStream("guest123")).toBeUndefined();
		expect(store.getGuestList().size).toBe(0);
	});

	it("normalizes guest lists", () => {
		const store = new SessionStore();
		store.applyCallback({
			action: "getGuestList",
			result: {
				"1": { streamID: "guest123", label: "Guest" }
			}
		});

		expect(store.getGuestList().get("1")).toEqual({ streamID: "guest123", label: "Guest" });
	});

	it("builds stream choices ordered by guest position with held flags", () => {
		const store = new SessionStore();
		store.applyCallback({
			action: "getDetails",
			result: {
				local123: { streamID: "local123", localStream: true, label: "Director" },
				guestB: { streamID: "guestB", label: "Second", slot: 2 },
				guestA: { streamID: "guestA", label: "First", slot: false, others: { "remove-queue": true, "hand-raised": true } }
			}
		});
		store.applyCallback({
			action: "getGuestList",
			result: {
				"1": { streamID: "guestA", label: "First" },
				"2": { streamID: "guestB", label: "Second" }
			}
		});

		expect(store.getStreamChoices()).toEqual([
			expect.objectContaining({ streamID: "guestA", label: "First", position: 1, slot: false, held: true, handRaised: true }),
			expect.objectContaining({ streamID: "guestB", label: "Second", position: 2, slot: 2, held: false })
		]);
	});

	it("numbers remote guests independently of a publishing director in the DOM order", () => {
		const store = new SessionStore();
		store.applyCallback({
			action: "getDetails",
			result: {
				director123: {
					streamID: "director123",
					localStream: true,
					director: true,
					position: 1,
					slot: 2
				},
				guest123: {
					streamID: "guest123",
					label: "Guest",
					localStream: false,
					director: false,
					position: 2,
					slot: 1
				}
			}
		});
		store.applyCallback({
			action: "getGuestList",
			result: {
				"1": { streamID: "director123", label: "" },
				"2": { streamID: "guest123", label: "Guest" }
			}
		});

		expect(store.getStreamChoices()).toEqual([
			expect.objectContaining({ streamID: "guest123", position: 1, slot: 1 })
		]);
	});

	it("includes arbitrary scene maps in stream choices for scene feedback", () => {
		const store = new SessionStore();
		store.applyCallback({
			action: "getDetails",
			result: {
				guest123: {
					streamID: "guest123",
					label: "Guest",
					scenes: {
						"1": true,
						"custom-scene": false
					}
				}
			}
		});

		expect(store.getStreamChoices()).toEqual([
			expect.objectContaining({
				streamID: "guest123",
				scenes: {
					"1": true,
					"custom-scene": false
				}
			})
		]);
	});
});
