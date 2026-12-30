import { Buffer } from "node:buffer";
import { describe, expect, it } from "vitest";
import {
	buildUserStatsByYear,
	FIRESTORE_DOCUMENT_LIMIT_BYTES,
	groupSightingsByMember,
	inspectWrappedOutput,
	parseWrappedArguments,
	pickMemberProfile,
	pickWrappedGroup,
	WARNING_SIZE_BYTES,
} from "../../scripts/wrapped-generator-utils";
import { computeGroupWrapped } from "../../src/lib/wrapped";
import type { GroupWrapped } from "../../src/types/wrapped";

function makeWrappedOutput(name = "Bird Friends"): GroupWrapped {
	return computeGroupWrapped({
		year: 2026,
		generatedAt: "2026-12-30T12:00:00.000Z",
		group: {
			id: "group-1",
			name,
			memberIds: ["member-1"],
			createdAt: 1,
		},
		members: [],
		sightings: [],
	});
}

describe("parseWrappedArguments", () => {
	it("parses required and optional arguments with safe defaults", () => {
		expect(parseWrappedArguments(["--year", "2026"])).toEqual({
			year: 2026,
			timeZone: "Europe/Helsinki",
			dryRun: false,
		});
		expect(
			parseWrappedArguments([
				"--year",
				"2025",
				"--group",
				"group-1",
				"--time-zone",
				"UTC",
				"--generated-at",
				"2025-12-30T12:00:00Z",
				"--dry-run",
			]),
		).toEqual({
			year: 2025,
			groupId: "group-1",
			timeZone: "UTC",
			generatedAt: "2025-12-30T12:00:00Z",
			dryRun: true,
		});
	});

	it("rejects missing, malformed, or out-of-range years", () => {
		expect(() => parseWrappedArguments([])).toThrow("--year");
		expect(() => parseWrappedArguments(["--year", "2026x"])).toThrow(
			"four-digit",
		);
		expect(() => parseWrappedArguments(["--year", "2019"])).toThrow(
			"between 2020 and 2100",
		);
	});

	it("validates the time zone, ISO timestamp, and empty group ID", () => {
		expect(() =>
			parseWrappedArguments(["--year", "2026", "--time-zone", "Mars/Olympus"]),
		).toThrow("IANA time zone");
		expect(() =>
			parseWrappedArguments(["--year", "2026", "--generated-at", "yesterday"]),
		).toThrow("ISO timestamp");
		expect(() =>
			parseWrappedArguments(["--year", "2026", "--group", ""]),
		).toThrow("--group");
	});
});

describe("Wrapped input filtering", () => {
	it("keeps only safe group fields and skips empty or invalid memberships", () => {
		expect(
			pickWrappedGroup("group-1", {
				name: "Bird Friends",
				memberIds: ["member-1", "", "member-1"],
				createdAt: 10,
				joinCode: "private-code",
				ownerId: "owner-id",
			}),
		).toEqual({
			id: "group-1",
			name: "Bird Friends",
			memberIds: ["member-1"],
			createdAt: 10,
		});
		expect(
			pickWrappedGroup("empty", { memberIds: [], joinCode: "secret" }),
		).toBe(null);
		expect(() =>
			pickWrappedGroup("group-2", {
				name: "Missing creation timestamp",
				memberIds: ["member-1"],
			}),
		).toThrow("createdAt");
	});

	it("projects only member profile fields and supplies a missing-profile fallback", () => {
		expect(
			pickMemberProfile("member-1", {
				displayName: "Birdwatcher",
				photoURL: "https://example.test/avatar.png",
				email: "private@example.test",
			}),
		).toEqual({
			id: "member-1",
			displayName: "Birdwatcher",
			photoURL: "https://example.test/avatar.png",
		});
		expect(pickMemberProfile("missing", null)).toEqual({
			id: "missing",
			displayName: "Anonymous",
			photoURL: null,
		});
	});

	it("groups only target-member sightings in the requested year and projects fields", () => {
		const grouped = groupSightingsByMember(2026, new Set(["member-1"]), [
			{
				id: "sighting-1",
				userId: "member-1",
				birdId: "bird-1",
				date: "2026-01-02",
				createdAt: 100,
			},
			{
				id: "sighting-outsider",
				userId: "outsider",
				birdId: "hidden-bird",
				date: "2026-01-02",
				createdAt: 100,
			},
			{
				id: "sighting-old",
				userId: "member-1",
				birdId: "old-bird",
				date: "2025-12-31",
				createdAt: 100,
			},
		]);

		expect([...grouped.keys()]).toEqual(["member-1"]);
		expect(grouped.get("member-1")).toEqual([
			{
				id: "sighting-1",
				userId: "member-1",
				birdId: "bird-1",
				date: "2026-01-02",
				createdAt: 100,
			},
		]);
		expect(() =>
			groupSightingsByMember(2026, new Set(["member-1"]), [
				{
					id: "broken",
					userId: "member-1",
					birdId: null,
					date: "2026-01-02",
					createdAt: 100,
				},
			]),
		).toThrow("required fields");
	});

	it("filters user stats to target members and years through the requested year", () => {
		expect(
			buildUserStatsByYear(new Set(["member-1"]), 2026, [
				{
					userId: "member-1",
					year: 2024,
					stats: { "2024-01": ["bird-old"] },
				},
				{
					userId: "member-1",
					year: 2027,
					stats: { "2027-01": ["bird-future"] },
				},
				{
					userId: "outsider",
					year: 2024,
					stats: { "2024-01": ["bird-hidden"] },
				},
			]),
		).toEqual({ "member-1": { "2024-01": ["bird-old"] } });
	});
});

describe("Wrapped output validation", () => {
	it("checks UTF-8 byte size and reports the warning threshold", () => {
		const payload = makeWrappedOutput("birds 🐦");
		const output = inspectWrappedOutput(payload);
		expect(output.sizeBytes).toBe(
			Buffer.byteLength(JSON.stringify(payload), "utf8"),
		);
		expect(output.overWarningThreshold).toBe(false);
		expect(output.withinFirestoreLimit).toBe(true);

		const warningSized = inspectWrappedOutput(
			makeWrappedOutput("x".repeat(WARNING_SIZE_BYTES)),
		);
		expect(warningSized.overWarningThreshold).toBe(true);
		expect(warningSized.withinFirestoreLimit).toBe(true);

		const tooLarge = inspectWrappedOutput(
			makeWrappedOutput("x".repeat(FIRESTORE_DOCUMENT_LIMIT_BYTES)),
		);
		expect(tooLarge.withinFirestoreLimit).toBe(false);
	});

	it("rejects forbidden keys recursively", () => {
		const withPrivateField = {
			...makeWrappedOutput(),
			members: {
				nested: {
					email: "private@example.test",
				},
			},
		} as unknown as GroupWrapped;
		expect(() => inspectWrappedOutput(withPrivateField)).toThrow(
			"forbidden private key",
		);
	});
});
