import {
	collection,
	doc,
	documentId,
	getDocs,
	query,
	setDoc,
	where,
} from "firebase/firestore";
import type { Sighting } from "../../types/sighting";
import { db } from "../firebase";

export const getUsersStats = async (
	userIds: string[],
	year?: number,
): Promise<Map<string, Record<string, string[]>>> => {
	if (userIds.length === 0) return new Map();

	const userStatsMap = new Map<string, Record<string, string[]>>();

	// If year is provided, we can fetch specific documents directly by ID
	if (year) {
		const docIds = userIds.map((uid) => `${uid}_${year}`);
		const batchSize = 10;

		for (let i = 0; i < docIds.length; i += batchSize) {
			const batch = docIds.slice(i, i + batchSize);
			if (batch.length === 0) continue;

			const q = query(
				collection(db, "user_yearly_stats"),
				where(documentId(), "in", batch),
			);
			const snapshot = await getDocs(q);

			snapshot.forEach((doc) => {
				const data = doc.data();
				// Extract userId from doc ID or field. doc.id is "{userId}_{year}"
				const userId = doc.id.split("_")[0];

				// Return the stats object which contains month keys like "2024-01"
				userStatsMap.set(
					userId,
					(data.stats || {}) as Record<string, string[]>,
				);
			});
		}
	} else {
		// If no year provided, we must fetch ALL stats for these users.
		// This requires a query by userId field.
		// Note: The 'in' query limit is 10.
		const batchSize = 10;
		for (let i = 0; i < userIds.length; i += batchSize) {
			const batch = userIds.slice(i, i + batchSize);
			const q = query(
				collection(db, "user_yearly_stats"),
				where("userId", "in", batch),
			);
			const snapshot = await getDocs(q);

			snapshot.forEach((doc) => {
				const data = doc.data();
				const userId = data.userId;
				const stats = (data.stats || {}) as Record<string, string[]>;

				const existing = userStatsMap.get(userId) || {};
				userStatsMap.set(userId, { ...existing, ...stats });
			});
		}
	}

	return userStatsMap;
};

export const getUserStats = async (
	userId: string,
): Promise<Record<string, string[]>> => {
	// Fetch all yearly stats documents for this user
	const q = query(
		collection(db, "user_yearly_stats"),
		where("userId", "==", userId),
	);
	const snapshot = await getDocs(q);

	let allStats: Record<string, string[]> = {};
	snapshot.forEach((doc) => {
		const data = doc.data();
		const yearStats = (data.stats || {}) as Record<string, string[]>;
		allStats = { ...allStats, ...yearStats };
	});

	return allStats;
};

export const recalculateUserStats = async (userId: string): Promise<void> => {
	// 1. Fetch all user sightings
	const q = query(collection(db, "sightings"), where("userId", "==", userId));
	const snapshot = await getDocs(q);
	const sightings = snapshot.docs.map((d) => d.data() as Sighting);

	// 2. Calculate stats grouped by year
	// Structure: { "2024": { "2024-01": [birds...] } }
	const statsByYear: Record<string, Record<string, string[]>> = {};

	for (const sighting of sightings) {
		const date = new Date(sighting.date);
		const year = date.getFullYear().toString();
		const yearMonth = `${year}-${String(date.getMonth() + 1).padStart(2, "0")}`;

		if (!statsByYear[year]) {
			statsByYear[year] = {};
		}
		if (!statsByYear[year][yearMonth]) {
			statsByYear[year][yearMonth] = [];
		}

		if (!statsByYear[year][yearMonth].includes(sighting.birdId)) {
			statsByYear[year][yearMonth].push(sighting.birdId);
		}
	}

	// 3. Save to user_yearly_stats
	// We use a batch/transaction loop or individual sets.
	// Since this is a maintenance task, individual awaits are fine.
	for (const [year, stats] of Object.entries(statsByYear)) {
		const docRef = doc(db, "user_yearly_stats", `${userId}_${year}`);
		await setDoc(
			docRef,
			{
				userId,
				year: Number(year),
				stats,
			},
			{ merge: true },
		);
	}
};
