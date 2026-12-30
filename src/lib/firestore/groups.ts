import {
	arrayRemove,
	arrayUnion,
	collection,
	deleteDoc,
	doc,
	getDoc,
	getDocs,
	type QueryConstraint,
	query,
	runTransaction,
	setDoc,
	updateDoc,
	where,
} from "firebase/firestore";
import { LATEST_FIRSTS_COUNT } from "../../constants";
import type { Group, GroupFirstSighting, UserProfile } from "../../types";
import type { Sighting } from "../../types/sighting";
import { db } from "../firebase";

export const createGroup = async (
	name: string,
	joinCode: string,
	user: {
		uid: string;
		displayName: string | null;
		email: string | null;
		photoURL: string | null;
	},
): Promise<string> => {
	const normalizedCode = joinCode.toLowerCase().trim();

	// 1. Check uniqueness BEFORE transaction (Queries not allowed in client transactions)
	const q = query(
		collection(db, "groups"),
		where("joinCode", "==", normalizedCode),
	);
	const snapshot = await getDocs(q);
	if (!snapshot.empty) {
		throw new Error("Join code already taken");
	}

	// 2. Create Group Ref
	const groupRef = doc(collection(db, "groups"));
	const groupId = groupRef.id;

	const newGroup: Group = {
		id: groupId,
		name,
		joinCode: normalizedCode,
		ownerId: user.uid,
		memberIds: [user.uid],
		createdAt: Date.now(),
	};

	return await runTransaction(db, async (transaction) => {
		transaction.set(groupRef, newGroup);

		// 3. Update User Profile
		const userRef = doc(db, "users", user.uid);
		transaction.set(
			userRef,
			{
				id: user.uid,
				displayName: user.displayName || "Anonymous",
				email: user.email || "",
				photoURL: user.photoURL || null,
				groupIds: arrayUnion(groupId),
			},
			{ merge: true },
		);

		return groupId;
	});
};

export const joinGroup = async (
	joinCode: string,
	user: {
		uid: string;
		displayName: string | null;
		email: string | null;
		photoURL: string | null;
	},
): Promise<string> => {
	const normalizedCode = joinCode.toLowerCase().trim();

	// 1. Find the group
	const q = query(
		collection(db, "groups"),
		where("joinCode", "==", normalizedCode),
	);
	const snapshot = await getDocs(q);

	if (snapshot.empty) {
		throw new Error("Group not found");
	}

	const groupDoc = snapshot.docs[0];
	const groupId = groupDoc.id;

	// Check if already member
	const groupData = groupDoc.data() as Group;
	if (groupData.memberIds.includes(user.uid)) {
		return groupId; // Already joined, just return ID
	}

	const groupRef = doc(db, "groups", groupId);
	const userRef = doc(db, "users", user.uid);

	// 2. Update Membership
	await runTransaction(db, async (transaction) => {
		transaction.update(groupRef, {
			memberIds: arrayUnion(user.uid),
		});

		transaction.set(
			userRef,
			{
				id: user.uid,
				displayName: user.displayName || "Anonymous",
				email: user.email || "",
				photoURL: user.photoURL || null,
				groupIds: arrayUnion(groupId),
			},
			{ merge: true },
		);
	});

	// Recalculate group stats in the background
	recalculateGroupStats(groupId).catch(console.error);

	return groupId;
};

export const getUserGroups = async (userId: string): Promise<Group[]> => {
	const q = query(
		collection(db, "groups"),
		where("memberIds", "array-contains", userId),
	);
	const snapshot = await getDocs(q);
	return snapshot.docs.map((d) => ({
		id: d.id,
		...(d.data() as Omit<Group, "id">),
	})) as Group[];
};

export const getGroupMembers = async (
	memberIds: string[],
): Promise<UserProfile[]> => {
	if (memberIds.length === 0) return [];

	const q = query(collection(db, "users"), where("id", "in", memberIds));
	const snapshot = await getDocs(q);
	return snapshot.docs.map((d) => d.data() as UserProfile);
};

export const removeUserFromGroup = async (
	groupId: string,
	userIdToRemove: string,
): Promise<void> => {
	const groupRef = doc(db, "groups", groupId);
	await updateDoc(groupRef, {
		memberIds: arrayRemove(userIdToRemove),
	});

	// Recalculate group stats in the background
	recalculateGroupStats(groupId).catch(console.error);
};

export const recalculateGroupStats = async (
	groupId: string,
	year?: number,
): Promise<void> => {
	const groupRef = doc(db, "groups", groupId);
	const groupDoc = await getDoc(groupRef);
	if (!groupDoc?.exists()) return;

	const memberIds = groupDoc.data()?.memberIds || [];
	if (memberIds.length === 0) {
		if (year) {
			const docRef = doc(db, "group_yearly_stats", `${groupId}_${year}`);
			await deleteDoc(docRef);
		}
		return;
	}

	let sightings: (Sighting & { id: string })[] = [];
	const batchSize = 10;
	for (let i = 0; i < memberIds.length; i += batchSize) {
		const batch = memberIds.slice(i, i + batchSize);
		if (batch.length === 0) continue;

		const constraints: QueryConstraint[] = [where("userId", "in", batch)];
		const q = query(collection(db, "sightings"), ...constraints);
		const snapshot = await getDocs(q);

		sightings = sightings.concat(
			snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Sighting) })),
		);
	}

	// Sort chronologically ascending to find the literal "first" discovery
	sightings.sort((a, b) => {
		if (a.date !== b.date) return a.date.localeCompare(b.date);
		return a.createdAt - b.createdAt;
	});

	const statsByYear: Record<
		string,
		{ seenBirds: string[]; latestFirsts: GroupFirstSighting[] }
	> = {};
	if (year) {
		statsByYear[year.toString()] = { seenBirds: [], latestFirsts: [] };
	}

	for (const sighting of sightings) {
		const date = new Date(sighting.date);
		const sightingYear = date.getFullYear().toString();
		if (year && sightingYear !== year.toString()) continue;

		if (!statsByYear[sightingYear]) {
			statsByYear[sightingYear] = { seenBirds: [], latestFirsts: [] };
		}

		const stats = statsByYear[sightingYear];
		if (!stats.seenBirds.includes(sighting.birdId)) {
			stats.seenBirds.push(sighting.birdId);
			stats.latestFirsts.push({
				birdId: sighting.birdId,
				sightingId: sighting.id,
				userId: sighting.userId,
				date: sighting.date,
				createdAt: sighting.createdAt,
			});
		}
	}

	for (const [y, stats] of Object.entries(statsByYear)) {
		// Sort latestFirsts explicitly descending to show most recent firsts
		stats.latestFirsts.sort((a, b) => {
			if (a.date !== b.date) return b.date.localeCompare(a.date);
			return b.createdAt - a.createdAt;
		});

		if (stats.latestFirsts.length > LATEST_FIRSTS_COUNT) {
			stats.latestFirsts = stats.latestFirsts.slice(0, LATEST_FIRSTS_COUNT);
		}

		const docRef = doc(db, "group_yearly_stats", `${groupId}_${y}`);
		await setDoc(
			docRef,
			{
				groupId,
				year: Number(y),
				seenBirds: stats.seenBirds,
				latestFirsts: stats.latestFirsts,
			},
			{ merge: false }, // We don't merge, we replace to ensure correctness
		);
	}
};
