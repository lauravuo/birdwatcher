import {
	arrayUnion,
	collection,
	type DocumentReference,
	type DocumentSnapshot,
	deleteDoc,
	doc,
	getDoc,
	getDocs,
	limit,
	orderBy,
	type QueryConstraint,
	type QueryDocumentSnapshot,
	query,
	runTransaction,
	startAfter,
	updateDoc,
	where,
} from "firebase/firestore";
import { LATEST_FIRSTS_COUNT } from "../../constants";
import type { GroupFirstSighting, GroupYearlyStats } from "../../types";
import type { Sighting } from "../../types/sighting";
import { db } from "../firebase";
import { recalculateGroupStats } from "./groups";
import { getUserProfile } from "./userProfiles";
import { recalculateUserStats } from "./userStats";

export async function addSighting(
	sighting: Omit<Sighting, "id" | "createdAt">,
) {
	// Filter out undefined values - Firestore doesn't accept undefined
	const cleanSighting = Object.fromEntries(
		Object.entries(sighting).filter(([_, value]) => value !== undefined),
	) as Omit<Sighting, "id" | "createdAt">;

	const timestamp = Date.now();
	const sightingData = {
		...cleanSighting,
		createdAt: timestamp,
	};

	const sightingRef = doc(collection(db, "sightings"));

	const statsDate = new Date(sighting.date);
	const year = statsDate.getFullYear();
	const yearMonth = `${year}-${String(statsDate.getMonth() + 1).padStart(2, "0")}`;

	await runTransaction(db, async (transaction) => {
		// 1. ALL READS MUST COME FIRST IN CLIENT SDK
		const userRef = doc(db, "users", sighting.userId);
		const userDoc = await transaction.get(userRef);

		const groupIds = userDoc.exists() ? userDoc.data().groupIds || [] : [];
		const groupStatsDocs: {
			groupId: string;
			groupStatsRef: DocumentReference;
			doc: DocumentSnapshot;
		}[] = [];

		for (const groupId of groupIds) {
			const groupStatsRef = doc(db, "group_yearly_stats", `${groupId}_${year}`);
			const groupStatsDoc = await transaction.get(groupStatsRef);
			groupStatsDocs.push({ groupId, groupStatsRef, doc: groupStatsDoc });
		}

		// 2. NOW WE CAN PERFORM WRITES
		transaction.set(sightingRef, sightingData);

		const statsRef = doc(db, "user_yearly_stats", `${sighting.userId}_${year}`);
		transaction.set(
			statsRef,
			{
				userId: sighting.userId,
				year: year,
				stats: {
					[yearMonth]: arrayUnion(sighting.birdId),
				},
			},
			{ merge: true },
		);

		// 3. Update Group Stats for each group the user is in
		for (const {
			groupId,
			groupStatsRef,
			doc: groupStatsDoc,
		} of groupStatsDocs) {
			let seenBirds: string[] = [];
			let latestFirsts: GroupFirstSighting[] = [];

			if (groupStatsDoc.exists()) {
				const data = groupStatsDoc.data() as GroupYearlyStats;
				seenBirds = data.seenBirds || [];
				latestFirsts = data.latestFirsts || [];
			}

			if (!seenBirds.includes(sighting.birdId)) {
				seenBirds.push(sighting.birdId);

				latestFirsts.push({
					birdId: sighting.birdId,
					sightingId: sightingRef.id,
					userId: sighting.userId,
					date: sighting.date,
					createdAt: timestamp,
				});

				latestFirsts.sort((a, b) => {
					if (a.date !== b.date) return b.date.localeCompare(a.date);
					return b.createdAt - a.createdAt;
				});

				if (latestFirsts.length > LATEST_FIRSTS_COUNT) {
					latestFirsts = latestFirsts.slice(0, LATEST_FIRSTS_COUNT);
				}

				transaction.set(
					groupStatsRef,
					{
						groupId,
						year,
						seenBirds,
						latestFirsts,
					},
					{ merge: true },
				);
			}
		}
	});

	return sightingRef.id;
}

export async function deleteSighting(sightingId: string, userId: string) {
	await deleteDoc(doc(db, "sightings", sightingId));
	// Recalculate stats to ensure consistency (e.g. if this was unique bird for month)
	await recalculateUserStats(userId);
	const user = await getUserProfile(userId);
	if (user?.groupIds) {
		user.groupIds.forEach((groupId) => {
			recalculateGroupStats(groupId).catch(console.error);
		});
	}
}

export async function updateSighting(
	sightingId: string,
	sighting: Partial<Sighting> & { userId: string },
) {
	const sightingRef = doc(db, "sightings", sightingId);

	// Filter out undefined values
	const cleanSighting = Object.fromEntries(
		Object.entries(sighting).filter(([_, value]) => value !== undefined),
	);

	await updateDoc(sightingRef, cleanSighting);

	await recalculateUserStats(sighting.userId);
	const user = await getUserProfile(sighting.userId);
	if (user?.groupIds) {
		user.groupIds.forEach((groupId) => {
			recalculateGroupStats(groupId).catch(console.error);
		});
	}
}

export const getGroupSightings = async (
	memberIds: string[],
	startDate: string, // YYYY-MM-DD
	endDate: string, // YYYY-MM-DD
	limitCount = 20,
	lastSightingCursor?: QueryDocumentSnapshot,
	birdId?: string | null,
): Promise<{
	sightings: Sighting[];
	lastVisible: QueryDocumentSnapshot | null;
}> => {
	if (memberIds.length === 0) return { sightings: [], lastVisible: null };

	// Firestore "in" query has a limit of 10 items
	// If we have more than 10 members, we need to batch the queries
	const batchSize = 10;
	const allSightings: {
		data: Sighting;
		snapshot: QueryDocumentSnapshot;
	}[] = [];

	try {
		for (let i = 0; i < memberIds.length; i += batchSize) {
			const batch = memberIds.slice(i, i + batchSize);
			if (batch.length === 0) continue;

			const constraints: QueryConstraint[] = [
				where("userId", "in", batch),
				where("date", ">=", startDate),
				where("date", "<=", endDate),
			];

			if (birdId) {
				constraints.push(where("birdId", "==", birdId));
			}

			constraints.push(orderBy("date", "desc"), orderBy("createdAt", "desc"));

			if (lastSightingCursor) {
				constraints.push(startAfter(lastSightingCursor));
			}

			// Apply limit last
			constraints.push(limit(limitCount));

			const q = query(collection(db, "sightings"), ...constraints);
			const snapshot = await getDocs(q);

			// We need to keep the snapshot to return it as cursor
			snapshot.docs.forEach((d) => {
				allSightings.push({
					data: { id: d.id, ...(d.data() as Omit<Sighting, "id">) } as Sighting,
					snapshot: d,
				});
			});
		}

		// Sort all sightings by date descending (most recent first)
		// For stable sort with same date, we fall back to createdAt (which matches implicit snapshot order)
		const sortedResults = allSightings.sort((a, b) => {
			if (b.data.date !== a.data.date) {
				return b.data.date.localeCompare(a.data.date);
			}
			return b.data.createdAt - a.data.createdAt;
		});

		// Take only the requested limit
		const slicedResults = sortedResults.slice(0, limitCount);

		const sightings = slicedResults.map((r) => r.data);
		const lastVisible =
			slicedResults.length > 0
				? slicedResults[slicedResults.length - 1].snapshot
				: null;

		return { sightings, lastVisible };
	} catch (error) {
		console.error("Error fetching group sightings:", error);
		throw error;
	}
};

export const getUserSightings = async (
	userId: string,
	startDate: string, // YYYY-MM-DD
	endDate: string, // YYYY-MM-DD
	limitCount = 20,
	lastSightingCursor?: QueryDocumentSnapshot,
	birdId?: string | null,
): Promise<{
	sightings: Sighting[];
	lastVisible: QueryDocumentSnapshot | null;
}> => {
	const sightingsRef = collection(db, "sightings");
	const constraints: QueryConstraint[] = [
		where("userId", "==", userId),
		where("date", ">=", startDate),
		where("date", "<=", endDate),
	];

	if (birdId) {
		constraints.push(where("birdId", "==", birdId));
	}

	constraints.push(orderBy("date", "desc"), orderBy("createdAt", "desc"));

	if (lastSightingCursor) {
		constraints.push(startAfter(lastSightingCursor));
	}

	// Apply limit last
	constraints.push(limit(limitCount));

	const q = query(sightingsRef, ...constraints);

	const snapshot = await getDocs(q);
	const sightings = snapshot.docs.map(
		(doc) => ({ id: doc.id, ...doc.data() }) as Sighting,
	);
	const lastVisible =
		snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null;

	return { sightings, lastVisible };
};

export const getSighting = async (
	sightingId: string,
): Promise<Sighting | null> => {
	const docRef = doc(db, "sightings", sightingId);
	const snapshot = await getDoc(docRef);

	if (snapshot?.exists()) {
		return { id: snapshot.id, ...snapshot.data() } as Sighting;
	}
	return null;
};
