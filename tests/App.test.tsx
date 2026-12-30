import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import App from "../src/App";
import i18n from "../src/i18n";

// Mock firebase
vi.mock("firebase/auth", async () => ({
	getAuth: vi.fn(),
	onAuthStateChanged: vi.fn((_auth, callback) => {
		callback(null); // No user
		return () => {};
	}),
	GoogleAuthProvider: vi.fn(),
}));

vi.mock("../src/lib/firebase", () => ({
	auth: {},
	googleProvider: {},
	db: {},
}));

describe("App", () => {
	it("renders headline", async () => {
		// Ensure i18n is initialized and in English for testing
		if (!i18n.isInitialized) {
			await i18n.init();
		}
		await i18n.changeLanguage("en");

		render(
			<MemoryRouter>
				<App />
			</MemoryRouter>,
		);
		await waitFor(
			() => {
				const headline = screen.getByText(/Birdwatcher|Lintuvahti/i);
				expect(headline).toBeInTheDocument();
			},
			{ timeout: 3000 },
		);
	});
});
