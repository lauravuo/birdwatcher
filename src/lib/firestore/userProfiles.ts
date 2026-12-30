import { doc, getDoc } from "firebase/firestore";
import type { UserProfile } from "../../types";
import { db } from "../firebase";

export const getUserProfile = async (
	userId: string,
): Promise<UserProfile | null> => {
	const docRef = doc(db, "users", userId);
	const snapshot = await getDoc(docRef);
	if (snapshot?.exists()) {
		return snapshot.data() as UserProfile;
	}
	return null;
};
