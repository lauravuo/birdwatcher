import {
	applicationDefault,
	deleteApp,
	initializeApp,
} from "firebase-admin/app";
import {
	type DocumentSnapshot,
	type Firestore,
	getFirestore,
} from "firebase-admin/firestore";
import { computeGroupWrapped } from "../src/lib/wrapped";
import type { Sighting } from "../src/types/sighting";
import {
	buildUserStatsByYear,
	FIRESTORE_DOCUMENT_LIMIT_BYTES,
	groupSightingsByMember,
	inspectWrappedOutput,
	parseWrappedArguments,
	pickMemberProfile,
	pickWrappedGroup,
	type RawSightingInput,
	type RawUserStatsInput,
} from "./wrapped-generator-utils";

const USER_READ_BATCH_SIZE = 500;
const USER_STATS_QUERY_BATCH_SIZE = 30;

async function main(): Promise<void> {
	const options = parseWrappedArguments(process.argv.slice(2));
	const projectId =
		process.env.FIREBASE_PROJECT_ID ||
		process.env.GCLOUD_PROJECT ||
		process.env.GOOGLE_CLOUD_PROJECT;
	if (!projectId) {
		throw new Error(
			"Set FIREBASE_PROJECT_ID, GCLOUD_PROJECT, or GOOGLE_CLOUD_PROJECT",
		);
	}

	const app = initializeApp(
		process.env.FIRESTORE_EMULATOR_HOST
			? { projectId }
			: { projectId, credential: applicationDefault() },
		"wrapped-generator",
	);

	try {
		const db = getFirestore(app);
		const groups = await readTargetGroups(db, options.groupId);
		const eligibleGroups = groups.flatMap((snapshot) => {
			const group = pickWrappedGroup(snapshot.id, snapshot.data());
			if (!group) {
				console.log(`[wrapped] groupId=${snapshot.id} skipped=no-member-ids`);
				return [];
			}
			return [group];
		});
		if (eligibleGroups.length === 0) {
			console.log("[wrapped] no eligible groups");
			return;
		}

		const memberIds = [
			...new Set(eligibleGroups.flatMap(({ memberIds: ids }) => ids)),
		];
		const profilesById = await readMemberProfiles(db, memberIds);
		const sightingsByMember = await readSightingsByMember(
			db,
			options.year,
			new Set(memberIds),
		);
		const userStatsByYear = await readUserStatsByYear(
			db,
			memberIds,
			options.year,
		);
		const generatedAt = options.generatedAt ?? new Date().toISOString();

		let failedGroups = 0;
		for (const group of eligibleGroups) {
			try {
				const groupSightings = group.memberIds.flatMap(
					(userId) => sightingsByMember.get(userId) ?? [],
				);
				const members = group.memberIds.flatMap((userId) => {
					const profile = profilesById.get(userId);
					return profile ? [profile] : [];
				});
				const payload = computeGroupWrapped({
					year: options.year,
					generatedAt,
					timeZone: options.timeZone,
					group,
					members,
					sightings: groupSightings,
					userStatsByYear,
				});
				const inspection = inspectWrappedOutput(payload);
				if (inspection.overWarningThreshold) {
					console.warn(
						`[wrapped] warning groupId=${group.id} payloadBytes=${inspection.sizeBytes} exceeds 819200-byte warning threshold`,
					);
				}
				if (!inspection.withinFirestoreLimit) {
					throw new RangeError(
						`Wrapped payload is ${inspection.sizeBytes} bytes; Firestore limit is ${FIRESTORE_DOCUMENT_LIMIT_BYTES} bytes`,
					);
				}

				if (!options.dryRun) {
					await db
						.collection("groups")
						.doc(group.id)
						.collection("wrapped")
						.doc(String(options.year))
						.set(payload);
				}

				console.log(
					`[wrapped] members=${payload.group.memberCount} activeMembers=${payload.group.activeMemberCount} sightings=${payload.group.totalSightings} payloadBytes=${inspection.sizeBytes} status=${options.dryRun ? "dry-run" : "written"} groupId=${group.id}`,
				);
			} catch (error) {
				failedGroups += 1;
				console.error(
					`[wrapped] groupId=${group.id} failed: ${errorMessage(error)}`,
				);
			}
		}

		if (failedGroups > 0) process.exitCode = 1;
	} finally {
		await deleteApp(app);
	}
}

async function readTargetGroups(
	db: Firestore,
	groupId: string | undefined,
): Promise<DocumentSnapshot[]> {
	if (groupId !== undefined) {
		const snapshot = await db.collection("groups").doc(groupId).get();
		if (!snapshot.exists) {
			throw new Error("Requested group does not exist");
		}
		return [snapshot];
	}

	const snapshot = await db.collection("groups").get();
	return snapshot.docs.sort((left, right) => left.id.localeCompare(right.id));
}

async function readMemberProfiles(
	db: Firestore,
	memberIds: string[],
): Promise<
	Map<string, { id: string; displayName: string; photoURL: string | null }>
> {
	const profilesById = new Map<
		string,
		{ id: string; displayName: string; photoURL: string | null }
	>();
	for (
		let offset = 0;
		offset < memberIds.length;
		offset += USER_READ_BATCH_SIZE
	) {
		const references = memberIds
			.slice(offset, offset + USER_READ_BATCH_SIZE)
			.map((userId) => db.collection("users").doc(userId));
		if (references.length === 0) continue;

		const snapshots = await db.getAll(...references, {
			fieldMask: ["id", "displayName", "photoURL"],
		});
		for (const snapshot of snapshots) {
			if (snapshot.exists) {
				profilesById.set(
					snapshot.id,
					pickMemberProfile(snapshot.id, snapshot.data()),
				);
			}
		}
	}
	return profilesById;
}

async function readSightingsByMember(
	db: Firestore,
	year: number,
	memberIds: ReadonlySet<string>,
): Promise<Map<string, Sighting[]>> {
	const snapshot = await db
		.collection("sightings")
		.where("date", ">=", `${year}-01-01`)
		.where("date", "<=", `${year}-12-31`)
		.get();
	const documents: RawSightingInput[] = snapshot.docs.map((document) => {
		const data = document.data();
		return {
			id: document.id,
			userId: data.userId,
			birdId: data.birdId,
			date: data.date,
			createdAt: data.createdAt,
		};
	});
	return groupSightingsByMember(year, memberIds, documents);
}

async function readUserStatsByYear(
	db: Firestore,
	memberIds: string[],
	targetYear: number,
): Promise<Record<string, Record<string, string[]>>> {
	const documents: RawUserStatsInput[] = [];
	for (
		let offset = 0;
		offset < memberIds.length;
		offset += USER_STATS_QUERY_BATCH_SIZE
	) {
		const batch = memberIds.slice(offset, offset + USER_STATS_QUERY_BATCH_SIZE);
		if (batch.length === 0) continue;
		const snapshot = await db
			.collection("user_yearly_stats")
			.where("userId", "in", batch)
			.get();
		for (const document of snapshot.docs) {
			const data = document.data();
			documents.push({
				userId: data.userId,
				year: data.year,
				stats: data.stats,
			});
		}
	}
	return buildUserStatsByYear(new Set(memberIds), targetYear, documents);
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : "Unexpected error";
}

main().catch((error: unknown) => {
	console.error(`[wrapped] generation failed: ${errorMessage(error)}`);
	process.exitCode = 1;
});
