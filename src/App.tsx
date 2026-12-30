import {
	Component,
	lazy,
	type ReactNode,
	Suspense,
	useEffect,
	useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
	Link,
	matchPath,
	Navigate,
	Route,
	Routes,
	useLocation,
} from "react-router-dom";
import AddSightingButton from "./components/AddSightingButton";
import { Breadcrumbs } from "./components/Breadcrumbs";
import { Loading } from "./components/Loading";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { useUserGroups } from "./hooks/useUserGroups";
import { getLatestAvailableWrappedYear } from "./lib/firestore";
import "./App.css";

// Lazy-load route components
const Login = lazy(() => import("./components/Login"));
const GroupList = lazy(() =>
	import("./components/Groups/GroupList").then((m) => ({
		default: m.GroupList,
	})),
);
const GroupView = lazy(() =>
	import("./components/Groups/GroupView").then((m) => ({
		default: m.GroupView,
	})),
);
const UserView = lazy(() =>
	import("./components/UserView").then((m) => ({ default: m.UserView })),
);
const SightingDetails = lazy(() =>
	import("./components/SightingDetails").then((m) => ({
		default: m.SightingDetails,
	})),
);
const WrappedPage = lazy(() => import("./features/wrapped/wrapped-page"));

class WrappedLoadBoundary extends Component<
	{ children: ReactNode },
	{ failed: boolean }
> {
	state = { failed: false };

	static getDerivedStateFromError() {
		return { failed: true };
	}

	componentDidCatch(error: Error) {
		console.error("Wrapped route failed to load:", error);
	}

	render() {
		if (this.state.failed) {
			return <WrappedChunkError />;
		}
		return this.props.children;
	}
}

function WrappedChunkError() {
	const { t } = useTranslation();
	return (
		<div role="alert" style={{ padding: "2rem", textAlign: "center" }}>
			<h1>{t("wrapped.title")}</h1>
			<p>{t("wrapped.chunkError")}</p>
			<button type="button" onClick={() => window.location.reload()}>
				{t("wrapped.retry")}
			</button>{" "}
			<Link to="/">{t("wrapped.backToApp")}</Link>
		</div>
	);
}

function AuthenticatedApp() {
	const { currentUser, logout } = useAuth();
	const { t } = useTranslation();
	const location = useLocation();
	const { groups, loading: groupsLoading } = useUserGroups();
	const searchGroupId = new URLSearchParams(location.search).get("group");
	const match = matchPath({ path: "/groups/:groupId/*" }, location.pathname);
	const urlGroupId = match?.params.groupId;
	const activeGroupId =
		urlGroupId || searchGroupId || (groups.length > 0 ? groups[0].id : null);
	const [latestWrappedYear, setLatestWrappedYear] = useState<number | null>(
		null,
	);

	const isWrappedRoute = location.pathname.startsWith("/wrapped/");

	useEffect(() => {
		if (
			!currentUser ||
			groupsLoading ||
			location.pathname !== "/" ||
			!activeGroupId ||
			!groups.some(({ id }) => id === activeGroupId)
		) {
			setLatestWrappedYear(null);
			return;
		}

		let cancelled = false;
		setLatestWrappedYear(null);
		getLatestAvailableWrappedYear(activeGroupId)
			.then((year) => {
				if (!cancelled) setLatestWrappedYear(year);
			})
			.catch((error: unknown) => {
				if (!cancelled) {
					console.error("Failed to check for a Wrapped snapshot:", error);
				}
			});
		return () => {
			cancelled = true;
		};
	}, [activeGroupId, currentUser, groups, groupsLoading, location.pathname]);

	if (!currentUser) {
		return (
			<Suspense fallback={<Loading />}>
				<Login />
			</Suspense>
		);
	}

	return (
		<div className="app-container">
			<header>
				<div className="header-content">
					<h1>{t("app.title")}</h1>
					<div className="user-info">
						<Link
							to={
								activeGroupId
									? `/groups/${activeGroupId}/members/${currentUser.uid}`
									: "#"
							}
							className="user-profile-link"
							data-testid="user-profile-link"
						>
							{currentUser.photoURL && (
								<img
									src={currentUser.photoURL}
									alt=""
									className="user-avatar-small"
								/>
							)}
							<span>{currentUser.displayName}</span>
						</Link>
						<button type="button" onClick={logout} className="logout-button">
							{t("app.logout")}
						</button>
					</div>
				</div>
			</header>
			{!isWrappedRoute && <Breadcrumbs />}
			<main>
				{location.pathname === "/" &&
					activeGroupId &&
					latestWrappedYear !== null && (
						<Link
							to={`/wrapped/${latestWrappedYear}?group=${encodeURIComponent(activeGroupId)}`}
							className="wrapped-entry-link"
						>
							<span>{t("wrapped.entryEyebrow")}</span>
							<strong>
								{t("wrapped.entryTitle", { year: latestWrappedYear })}
							</strong>
							<span aria-hidden="true">→</span>
						</Link>
					)}
				<div className="card">
					<Suspense fallback={<Loading />}>
						<Routes>
							<Route path="/" element={<GroupList />} />
							<Route path="/groups/:groupId" element={<GroupView />} />
							<Route
								path="/groups/:groupId/members/:userId"
								element={<UserView />}
							/>
							<Route
								path="/groups/:groupId/members/:userId/sightings/:sightingId"
								element={<SightingDetails />}
							/>
							<Route
								path="/wrapped/:year"
								element={
									<WrappedLoadBoundary>
										<WrappedPage />
									</WrappedLoadBoundary>
								}
							/>
							<Route path="*" element={<Navigate to="/" replace />} />
						</Routes>
					</Suspense>
				</div>
				{!isWrappedRoute && groups.length > 0 && activeGroupId && (
					<AddSightingButton activeGroupId={activeGroupId} />
				)}
			</main>
		</div>
	);
}

function App() {
	return (
		<AuthProvider>
			<AuthenticatedApp />
		</AuthProvider>
	);
}

export default App;
