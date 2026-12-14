const graphemes = new Intl.Segmenter("en", { granularity: "grapheme" });

// The plugin has no canvas. Estimate the space in ems and keep emoji and
// combining marks together when shortening a name for a key.
function characterWidth(char: string): number {
	if (/^[ ilIjt'.,!:|]$/.test(char)) return 0.28;
	if (char === "W") return 1;
	if (/^[GMOQm]$/.test(char)) return 0.84;
	if (/^[a-z0-9J-]$/.test(char) && char !== "w") return 0.56;
	if (/^[A-Zw]$/.test(char)) return 0.72;
	if (/\p{Emoji_Presentation}|\uFE0F/u.test(char)) return 1.4;
	return 1.05;
}

export function guestLabelWidth(text: string): number {
	let width = 0;
	for (const { segment } of graphemes.segment(text)) width += characterWidth(segment);
	return width;
}

// The default 9 pt key title has about 68 usable pixels at 12 px per em.
export function fitKeyLabel(text: string, maxChars = Infinity): string {
	return fitGuestLabel(text.replace(/\s+/g, " ").trim(), 5.7, maxChars);
}

export function fitGuestLabel(text: string, maxWidth: number, maxChars = Infinity): string {
	let width = 0;
	let count = 0;
	let end = 0;
	for (const { segment, index } of graphemes.segment(text)) {
		width += characterWidth(segment);
		count++;
		if (width > maxWidth || count > maxChars) return text.slice(0, end).trimEnd() + "…";
		if (width + 1 <= maxWidth && count < maxChars) end = index + segment.length;
	}
	return text;
}
