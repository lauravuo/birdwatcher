import { doc, getDoc } from "firebase/firestore";
import type { GroupWrapped } from "../../types/wrapped";
import { db } from "../firebase";

export async function getGroupWrapped(
	groupId: string,
	year: number,
): Promise<GroupWrapped | null> {
	const snapshot = await getDoc(
		doc(db, "groups", groupId, "wrapped", String(year)),
	);
	return snapshot.exists() ? (snapshot.data() as GroupWrapped) : null;
}
