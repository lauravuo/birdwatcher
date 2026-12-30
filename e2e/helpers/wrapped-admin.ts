import { getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import type { GroupWrapped } from "../../src/types/wrapped";

export async function seedWrappedSnapshot(
	groupId: string,
	year: number,
	snapshot: GroupWrapped,
): Promise<void> {
	if (!process.env.FIRESTORE_EMULATOR_HOST) {
		throw new Error(
			"Wrapped E2E data may only be seeded into the Firestore emulator",
		);
	}
	const app =
		getApps().find(({ name }) => name === "wrapped-e2e-admin") ??
		initializeApp({ projectId: "demo-test" }, "wrapped-e2e-admin");
	await getFirestore(app)
		.doc(`groups/${groupId}/wrapped/${year}`)
		.set(snapshot);
}
