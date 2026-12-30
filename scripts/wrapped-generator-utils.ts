import { Buffer } from "node:buffer";
import { parseArgs } from "node:util";
import type { Sighting } from "../src/types/sighting";
import type { GroupWrapped } from "../src/types/wrapped";

export const WARNING_SIZE_BYTES = 800 * 1024;
export const FIRESTORE_DOCUMENT_LIMIT_BYTES = 1_048_576;

export interface WrappedCliOptions {
	year: number;
	groupId?: string;
	timeZone: string;
	generatedAt?: string;
	dryRun: boolean;
}

export interface WrappedGroupInput {
	id: string;
	name: string;
	memberIds: string[];
	createdAt: number;
}

export interface RawSightingInput {
	id: string;
	userId: unknown;
	birdId: unknown;
	date: unknown;
	createdAt: unknown;
}

export interface RawUserStatsInput {
	userId: unknown;
	year: unknown;
	stats: unknown;
}

export interface WrappedOutputInspection {
	sizeBytes: number;
	overWarningThreshold: boolean;
	withinFirestoreLimit: boolean;
}

export function parseWrappedArguments(args: string[]): WrappedCliOptions {
	const { values } = parseArgs({
		args,
		options: {
			year: { type: "string" },
			group: { type: "string" },
			"time-zone": { type: "string" },
			"generated-at": { type: "string" },
			"dry-run": { type: "boolean", default: false },
		},
		strict: true,
		allowPositionals: false,
	});

	const rawYear = values.year;
	if (typeof rawYear !== "string" || !/^\d{4}$/.test(rawYear)) {
		throw new TypeError("--year is required and must be a four-digit year");
	}
	const year = Number(rawYear);
	if (year < 2020 || year > 2100) {
		throw new RangeError("--year must be between 2020 and 2100");
	}

	const groupId = values.group;
	if (typeof groupId === "string" && groupId.length === 0) {
		throw new TypeError("--group must not be empty");
	}

	const timeZone = values["time-zone"] ?? "Europe/Helsinki";
	try {
		new Intl.DateTimeFormat("en-US", { timeZone });
	} catch {
		throw new RangeError("--time-zone must be a valid IANA time zone");
	}

	const generatedAt = values["generated-at"];
	if (
		generatedAt !== undefined &&
		(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(
			generatedAt,
		) ||
			!Number.isFinite(Date.parse(generatedAt)))
	) {
		throw new TypeError("--generated-at must be an ISO timestamp");
	}

	return {
		year,
		...(groupId === undefined ? {} : { groupId }),
		timeZone,
		...(generatedAt === undefined ? {} : { generatedAt }),
		dryRun: values["dry-run"] === true,
	};
}

export function pickWrappedGroup(
	id: string,
	value: unknown,
): WrappedGroupInput | null {
	if (!isRecord(value)) {
		throw new TypeError("Group document must contain an object");
	}

	const memberIds = Array.isArray(value.memberIds)
		? [...new Set(value.memberIds.filter(isNonEmptyString))]
		: [];
	if (memberIds.length === 0) return null;

	if (typeof value.name !== "string") {
		throw new TypeError("Group document is missing a valid name");
	}
	if (
		typeof value.createdAt !== "number" ||
		!Number.isFinite(value.createdAt)
	) {
		throw new TypeError("Group document is missing a valid createdAt");
	}

	return { id, name: value.name, memberIds, createdAt: value.createdAt };
}

export function pickMemberProfile(
	id: string,
	value: unknown,
): { id: string; displayName: string; photoURL: string | null } {
	const profile = isRecord(value) ? value : {};
	return {
		id,
		displayName:
			typeof profile.displayName === "string"
				? profile.displayName
				: "Anonymous",
		photoURL: typeof profile.photoURL === "string" ? profile.photoURL : null,
	};
}

export function groupSightingsByMember(
	year: number,
	memberIds: ReadonlySet<string>,
	documents: RawSightingInput[],
): Map<string, Sighting[]> {
	const startDate = `${year}-01-01`;
	const endDate = `${year}-12-31`;
	const sightingsByMember = new Map<string, Sighting[]>();

	for (const document of documents) {
		if (
			typeof document.userId !== "string" ||
			!memberIds.has(document.userId)
		) {
			continue;
		}
		if (
			typeof document.date !== "string" ||
			document.date < startDate ||
			document.date > endDate
		) {
			continue;
		}
		if (
			typeof document.birdId !== "string" ||
			typeof document.createdAt !== "number" ||
			!Number.isFinite(document.createdAt)
		) {
			throw new TypeError("Member sighting is missing valid required fields");
		}

		const sighting: Sighting = {
			id: document.id,
			userId: document.userId,
			birdId: document.birdId,
			date: document.date,
			createdAt: document.createdAt,
		};
		const memberSightings = sightingsByMember.get(document.userId) ?? [];
		memberSightings.push(sighting);
		sightingsByMember.set(document.userId, memberSightings);
	}

	return sightingsByMember;
}

export function buildUserStatsByYear(
	memberIds: ReadonlySet<string>,
	targetYear: number,
	documents: RawUserStatsInput[],
): Record<string, Record<string, string[]>> {
	const statsByMember = new Map<string, Record<string, string[]>>();

	for (const document of documents) {
		if (
			typeof document.userId !== "string" ||
			!memberIds.has(document.userId) ||
			typeof document.year !== "number" ||
			!Number.isInteger(document.year) ||
			document.year > targetYear
		) {
			continue;
		}
		if (!isRecord(document.stats)) {
			throw new TypeError("User stats document must contain a stats object");
		}

		const memberStats = statsByMember.get(document.userId) ?? {};
		for (const [month, birdIds] of Object.entries(document.stats)) {
			if (
				!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
				Number(month.slice(0, 4)) !== document.year
			) {
				continue;
			}
			if (
				!Array.isArray(birdIds) ||
				!birdIds.every((birdId) => typeof birdId === "string")
			) {
				throw new TypeError("User stats month must contain bird ID strings");
			}
			memberStats[month] = [...birdIds];
		}
		statsByMember.set(document.userId, memberStats);
	}

	return Object.fromEntries(statsByMember);
}

export function inspectWrappedOutput(
	payload: GroupWrapped,
): WrappedOutputInspection {
	assertNoPrivateKeys(payload);
	const json = JSON.stringify(payload);
	const sizeBytes = Buffer.byteLength(json, "utf8");
	return {
		sizeBytes,
		overWarningThreshold: sizeBytes > WARNING_SIZE_BYTES,
		withinFirestoreLimit: sizeBytes < FIRESTORE_DOCUMENT_LIMIT_BYTES,
	};
}

function assertNoPrivateKeys(value: unknown): void {
	if (Array.isArray(value)) {
		for (const item of value) assertNoPrivateKeys(item);
		return;
	}
	if (!isRecord(value)) return;

	for (const [key, nestedValue] of Object.entries(value)) {
		if (key === "email" || key === "joinCode") {
			throw new TypeError("Wrapped output contains a forbidden private key");
		}
		assertNoPrivateKeys(nestedValue);
	}
}

function isNonEmptyString(value: unknown): value is string {
	return typeof value === "string" && value.length > 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
