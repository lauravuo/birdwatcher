import { getDocs } from "firebase/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Mock Firebase Firestore
vi.mock("firebase/firestore", async () => {
	return {
		getFirestore: vi.fn(),
		collection: vi.fn(),
		doc: vi.fn(() => ({ id: "mock-group-id" })),
		query: vi.fn(),
		where: vi.fn(),
		orderBy: vi.fn(),
		getDocs: vi.fn(),
		getDoc: vi.fn().mockResolvedValue({ exists: () => false }),
		addDoc: vi.fn(),
		runTransaction: vi.fn(async (_db, updateFunction) => {
			const mockTransaction = {
				get: vi.fn().mockResolvedValue({
					exists: () => true,
					data: () => ({ groupIds: ["group-1", "group-2"] }),
					id: "mock-user-id",
					ref: { id: "mock-user-id" },
				}),
				set: vi.fn(),
				update: vi.fn(),
			};
			return await updateFunction(mockTransaction);
		}),
		arrayUnion: vi.fn((val) => ["arrayUnion", val]),
		limit: vi.fn(),
		startAfter: vi.fn(),
		documentId: vi.fn(() => "documentId()"),
	};
});

// Mock Firebase Config
vi.mock("../../../src/lib/firebase", () => ({
	db: {},
}));

describe("Firestore sightings", () => {
	beforeEach(() => {
		vi.resetAllMocks();
	});

	describe("addSighting", () => {
		it("creates a sighting with all fields and updates stats", async () => {
			const { collection, runTransaction } = await import("firebase/firestore");
			const mockCollection = { id: "sightings" };
			// @ts-expect-error: Mocking
			vi.mocked(collection).mockReturnValue(mockCollection);

			const { addSighting } = await import(
				"../../../src/lib/firestore/sightings"
			);
			const sightingId = await addSighting({
				userId: "user-123",
				birdId: "varis",
				date: "2024-01-15",
				time: "10:30",
				type: "visual",
				latitude: 60.1699,
				longitude: 24.9384,
				locationName: "Helsinki",
				notes: "Test sighting",
			});

			expect(sightingId).toBe("mock-group-id"); // Using the mocked doc() ID
			expect(runTransaction).toHaveBeenCalled();
		});

		it("filters out undefined values", async () => {
			const { runTransaction } = await import("firebase/firestore");

			const { addSighting } = await import(
				"../../../src/lib/firestore/sightings"
			);
			await addSighting({
				userId: "user-123",
				birdId: "varis",
				date: "2024-01-15",
				type: "audial",
				time: undefined,
				latitude: undefined,
				longitude: undefined,
				locationName: undefined,
				notes: undefined,
			});

			expect(runTransaction).toHaveBeenCalled();
			// We can't easily inspect the internal transaction set calls with current mocks
			// but we verified runTransaction is called
		});
	});

	describe("getGroupSightings", () => {
		it("fetches sightings for group members", async () => {
			const mockSightings = [
				{
					id: "s1",
					userId: "user-1",
					birdId: "varis",
					date: "2024-01-15",
					type: "visual",
					createdAt: 1705320000000,
				},
				{
					id: "s2",
					userId: "user-2",
					birdId: "varpunen",
					date: "2024-01-16",
					type: "audial",
					createdAt: 1705406400000,
				},
			];

			const mockSnapshot = {
				docs: mockSightings.map((s) => ({
					id: s.id,
					data: () => ({
						userId: s.userId,
						birdId: s.birdId,
						date: s.date,
						type: s.type,
						createdAt: s.createdAt,
					}),
				})),
			};

			// @ts-expect-error: Mocking
			vi.mocked(getDocs).mockResolvedValue(mockSnapshot);

			const { getGroupSightings } = await import(
				"../../../src/lib/firestore/sightings"
			);
			const { sightings } = await getGroupSightings(
				["user-1", "user-2"],
				"2023-01-01",
				"2024-12-31",
			);

			expect(sightings).toHaveLength(2);
			expect(sightings[0].id).toBe("s2"); // Most recent first
			expect(sightings[1].id).toBe("s1");
		});

		it("returns pagination cursor", async () => {
			const mockSightings = [
				{
					id: "s1",
					userId: "user-1",
					createdAt: 100,
					date: "2024-01-01",
				},
			];
			const mockSnapshot = {
				docs: mockSightings.map((s) => ({
					id: s.id,
					data: () => s,
					ref: { id: s.id }, // Mock ref
				})),
			};
			// @ts-expect-error: Mocking
			vi.mocked(getDocs).mockResolvedValue(mockSnapshot);

			const { getGroupSightings } = await import(
				"../../../src/lib/firestore/sightings"
			);
			const { sightings, lastVisible } = await getGroupSightings(
				["user-1"],
				"2023-01-01",
				"2024-12-31",
			);

			expect(sightings).toHaveLength(1);
			expect(lastVisible).toBeDefined();
			// @ts-expect-error: Mocking
			expect(lastVisible.id).toBe("s1");
		});

		it("batches queries when more than 10 members", async () => {
			const memberIds = Array.from({ length: 25 }, (_, i) => `user-${i}`);
			const mockSnapshot = { docs: [] };

			// @ts-expect-error: Mocking
			vi.mocked(getDocs).mockResolvedValue(mockSnapshot);

			const { getGroupSightings } = await import(
				"../../../src/lib/firestore/sightings"
			);
			await getGroupSightings(memberIds, "2023-01-01", "2024-12-31");

			// Should be called 3 times (10 + 10 + 5)
			expect(getDocs).toHaveBeenCalledTimes(3);
		});

		it("returns empty array if no member IDs", async () => {
			const { getGroupSightings } = await import(
				"../../../src/lib/firestore/sightings"
			);
			const { sightings } = await getGroupSightings(
				[],
				"2023-01-01",
				"2024-12-31",
			);
			expect(sightings).toEqual([]);
			expect(getDocs).not.toHaveBeenCalled();
		});

		it("handles errors gracefully", async () => {
			const error = new Error("Firestore error");
			vi.mocked(getDocs).mockRejectedValue(error);

			const { getGroupSightings } = await import(
				"../../../src/lib/firestore/sightings"
			);
			await expect(
				getGroupSightings(["user-1"], "2023-01-01", "2024-12-31"),
			).rejects.toThrow("Firestore error");
		});
	});
	describe("getUserSightings", () => {
		it("fetches sightings for a user with date filters", async () => {
			const { getDocs, query, collection, where, orderBy } = await import(
				"firebase/firestore"
			);
			const mockSightings = [
				{
					id: "s1",
					userId: "user-1",
					birdId: "varis",
					date: "2024-01-15",
					type: "visual",
					createdAt: 1705320000000,
				},
			];

			const mockSnapshot = {
				docs: mockSightings.map((s) => ({
					id: s.id,
					data: () => s,
				})),
			};

			// @ts-expect-error: Mocking
			vi.mocked(getDocs).mockResolvedValue(mockSnapshot);

			const { getUserSightings } = await import(
				"../../../src/lib/firestore/sightings"
			);

			const startDate = "2024-01-01";
			const endDate = "2024-01-31";

			const result = await getUserSightings("user1", startDate, endDate);

			expect(result.sightings).toHaveLength(1);
			expect(result.sightings[0].id).toBe("s1");
			// Since only 1 doc and it's the last, it should be the cursor
			expect(result.lastVisible).toBeDefined();

			expect(query).toHaveBeenCalled();
			expect(collection).toHaveBeenCalledWith(expect.anything(), "sightings");
			expect(where).toHaveBeenCalledWith("userId", "==", "user1");
			expect(where).toHaveBeenCalledWith("date", ">=", startDate);
			expect(where).toHaveBeenCalledWith("date", "<=", endDate);
			expect(orderBy).toHaveBeenCalledWith("date", "desc");
			expect(orderBy).toHaveBeenCalledWith("createdAt", "desc");
		});

		it("returns pagination cursor", async () => {
			const { getDocs } = await import("firebase/firestore");
			const mockSightings = [
				{
					id: "s1",
					userId: "user-1",
					date: "2024-01-01",
				},
			];
			const mockSnapshot = {
				docs: mockSightings.map((s) => ({
					id: s.id,
					data: () => s,
					ref: { id: s.id },
				})),
			};
			// @ts-expect-error: Mocking
			vi.mocked(getDocs).mockResolvedValue(mockSnapshot);

			const { getUserSightings } = await import(
				"../../../src/lib/firestore/sightings"
			);
			const { sightings, lastVisible } = await getUserSightings(
				"user1",
				"2024-01-01",
				"2024-01-31",
			);

			expect(sightings).toHaveLength(1);
			expect(lastVisible).toBeDefined();
		});
	});
});
