import { doc, getDoc } from "firebase/firestore";
import type { GroupWrapped } from "../../types/wrapped";
import { db } from "../firebase";

export async function getLatestAvailableWrappedYear(
	groupId: string,
	now = new Date(),
): Promise<number | null> {
	const currentYear = Number(
		new Intl.DateTimeFormat("en", {
			timeZone: "Europe/Helsinki",
			year: "numeric",
		}).format(now),
	);
	for (const year of [currentYear, currentYear - 1]) {
		const snapshot = await getDoc(
			doc(db, "groups", groupId, "wrapped", String(year)),
		);
		if (snapshot.exists()) return year;
	}
	return null;
}

export async function getGroupWrapped(
	groupId: string,
	year: number,
): Promise<GroupWrapped | null> {
	const snapshot = await getDoc(
		doc(db, "groups", groupId, "wrapped", String(year)),
	);
	return snapshot.exists() ? (snapshot.data() as GroupWrapped) : null;
}
