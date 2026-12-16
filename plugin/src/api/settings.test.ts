import { describe, expect, it } from "vitest";
import {
	normalizeGlobalSettings,
	normalizeGuestCommandSettings,
	normalizeGuestSceneSettings,
	normalizeLocalControlSettings,
	normalizeMixerControlSettings,
	normalizePtzDialSettings,
	normalizePtzKeySettings,
	normalizeSelectGuestSettings,
	normalizeStudioSettings,
	normalizeValueDialSettings
} from "./settings.js";

describe("settings normalization", () => {
	it("defaults a fresh Live Studio key to scene one without silently redirecting a cleared scene", () => {
		expect(normalizeStudioSettings(undefined)).toEqual({ command: "scene", scene: "1", preset: "", title: "" });
		expect(normalizeStudioSettings({ scene: "" }).scene).toBe("");
		expect(normalizeStudioSettings({ command: "preset", preset: " duo ", title: "{label}\n{scene}" })).toMatchObject({
			command: "preset", preset: "duo", title: "{label}\n{scene}"
		});
	});

	it("enables the HTTP API route by default", () => {
		expect(normalizeGlobalSettings(undefined).httpFallback).toBe(true);
		expect(normalizeGlobalSettings({ httpFallback: false }).httpFallback).toBe(false);
	});

	it("preserves selected guest target mode for guest actions", () => {
		expect(normalizeGuestCommandSettings({ targetMode: "selected" }).targetMode).toBe("selected");
		expect(normalizeGuestSceneSettings({ targetMode: "selected" }).targetMode).toBe("selected");
	});

	it("normalizes select guest settings without allowing recursive selected targets", () => {
		expect(
			normalizeSelectGuestSettings({
				mode: "next",
				targetMode: "selected" as never,
				target: " guest123 "
			})
		).toEqual({
			mode: "next",
			targetMode: "slot",
			target: "guest123",
			title: ""
		});
	});

	it("normalizes momentary local mic behaviors", () => {
		expect(normalizeLocalControlSettings({ behavior: "pushToTalk" }).behavior).toBe("pushToTalk");
		expect(normalizeLocalControlSettings({ behavior: "pushToMute" }).behavior).toBe("pushToMute");
		expect(normalizeGuestCommandSettings({ behavior: "pushToTalk" as never }).behavior).toBe("toggle");
	});

	it("normalizes PTZ key settings with safe defaults", () => {
		expect(normalizePtzKeySettings(undefined)).toEqual({
			scope: "local",
			targetMode: "slot",
			target: "",
			control: "zoom",
			mode: "relative",
			direction: "positive",
			value: "0.1",
			disableAutofocus: false,
			title: ""
		});
	});

	it("normalizes guest PTZ autofocus values", () => {
		expect(
			normalizePtzKeySettings({
				scope: "guest",
				targetMode: "selected",
				control: "autofocus",
				value: ""
			})
		).toEqual(
			expect.objectContaining({
				scope: "guest",
				targetMode: "selected",
				control: "autofocus",
				value: "true"
			})
		);
	});

	it("replaces unsupported PTZ scope and control combinations", () => {
		expect(normalizePtzKeySettings({ scope: "guest", control: "exposure" }).control).toBe("zoom");
		expect(normalizePtzKeySettings({ scope: "local", control: "autofocus" }).control).toBe("zoom");
		expect(normalizePtzDialSettings({ scope: "guest", control: "exposure" }).control).toBe("zoom");
		expect(normalizePtzDialSettings({ scope: "local", pushAction: "autofocusOn" }).pushAction).toBe("none");
	});

	it("normalizes PTZ dial settings with conservative defaults", () => {
		expect(normalizePtzDialSettings(undefined)).toEqual({
			scope: "local",
			targetMode: "slot",
			target: "",
			control: "zoom",
			step: "0.05",
			intervalMs: 80,
			acceleration: false,
			invert: false,
			pushAction: "none",
			disableAutofocus: false,
			title: ""
		});
	});

	it("normalizes PTZ dial user values", () => {
		expect(
			normalizePtzDialSettings({
				scope: "guest",
				targetMode: "selected",
				control: "focus",
				step: " 0.2 ",
				intervalMs: "40" as never,
				acceleration: true,
				invert: true,
				pushAction: "autofocusOff",
				disableAutofocus: true,
				title: " {label} focus "
			})
		).toEqual({
			scope: "guest",
			targetMode: "selected",
			target: "",
			control: "focus",
			step: "0.2",
			intervalMs: 40,
			acceleration: true,
			invert: true,
			pushAction: "autofocusOff",
			disableAutofocus: true,
			title: "{label} focus"
		});
	});

	it("normalizes mixer control settings with safe defaults", () => {
		expect(normalizeMixerControlSettings(undefined)).toEqual({
			command: "layout",
			targetMode: "slot",
			target: "",
			layout: "0",
			slot: "1",
			muteBehavior: "toggle",
			transferRoom: "",
			title: "",
			dangerousConfirm: true
		});
	});

	it("normalizes value dial settings with volume defaults", () => {
		expect(normalizeValueDialSettings(undefined)).toEqual({
			scope: "local",
			targetMode: "slot",
			target: "",
			control: "volume",
			value: "100",
			min: "0",
			max: "100",
			step: "5",
			resetValue: "100",
			intervalMs: 100,
			acceleration: false,
			invert: false,
			pushAction: "reset",
			bufferApply: "all",
			title: ""
		});
	});

	it("defaults guest value dial volume to the director's 0 to 200 slider range", () => {
		expect(normalizeValueDialSettings({ scope: "guest" })).toEqual(
			expect.objectContaining({
				scope: "guest",
				control: "volume",
				max: "200"
			})
		);
	});

	it("normalizes value dial bitrate defaults", () => {
		expect(
			normalizeValueDialSettings({
				control: "bitrate",
				value: "",
				min: "",
				max: "",
				step: "",
				resetValue: ""
			})
		).toEqual(
			expect.objectContaining({
				control: "bitrate",
				value: "2500",
				min: "0",
				max: "6000",
				step: "250",
				resetValue: "-1"
			})
		);
	});
});
