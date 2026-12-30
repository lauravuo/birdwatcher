import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import type { BirdMap, Group } from "../../types";
import type { GroupWrapped, MemberWrapped } from "../../types/wrapped";
import { WrappedStories } from "./wrapped-stories";
import {
	archetypeKeys,
	buildWrappedCards,
	type WrappedQuizQuestion,
} from "./wrapped-utils";

interface WrappedDeckProps {
	year: number;
	group: Group;
	member: MemberWrapped;
	snapshot: GroupWrapped;
	birds: BirdMap;
	quiz: WrappedQuizQuestion[];
	groups: Group[];
	selectedGroup: Group;
	onGroupChange: (groupId: string) => void;
}

export function WrappedDeck({
	year,
	group,
	member,
	snapshot,
	birds,
	quiz,
	groups,
	selectedGroup,
	onGroupChange,
}: WrappedDeckProps) {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const trackRef = useRef<HTMLDivElement>(null);
	const [activeIndex, setActiveIndex] = useState(0);
	const [answered, setAnswered] = useState<Record<number, string>>({});
	const cards = useMemo(
		() => buildWrappedCards(member, snapshot.group, quiz),
		[member, snapshot.group, quiz],
	);

	const scrollToCard = useCallback(
		(index: number) => {
			const target = Math.min(cards.length - 1, Math.max(0, index));
			const slide = trackRef.current?.children[target];
			slide?.scrollIntoView({
				behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
					? "auto"
					: "smooth",
				inline: "start",
				block: "nearest",
			});
			if (slide instanceof HTMLElement) slide.focus({ preventScroll: true });
			setActiveIndex(target);
		},
		[cards.length],
	);

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (
				event.target instanceof HTMLElement &&
				event.target.closest("input, select, textarea")
			)
				return;
			if (event.key === "ArrowRight") {
				event.preventDefault();
				scrollToCard(activeIndex + 1);
			} else if (event.key === "ArrowLeft") {
				event.preventDefault();
				scrollToCard(activeIndex - 1);
			} else if (event.key === "Escape") {
				navigate("/");
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [activeIndex, navigate, scrollToCard]);

	const handleDeckClick = (event: React.MouseEvent<HTMLElement>) => {
		if (
			(event.target as HTMLElement).closest("a, button, select, input, summary")
		)
			return;
		const rect = event.currentTarget.getBoundingClientRect();
		const x = event.clientX - rect.left;
		if (x < rect.width * 0.2) scrollToCard(activeIndex - 1);
		if (x > rect.width * 0.8) scrollToCard(activeIndex + 1);
	};

	const shareSummary = async () => {
		const summary = t("wrapped.shareText", {
			year,
			group: group.name,
			birds: member.uniqueBirds,
			sightings: member.totalSightings,
			archetype: t(
				`wrapped.archetypes.${archetypeKeys[member.archetype]}.label`,
			),
		});
		if (navigator.share) {
			try {
				await navigator.share({ title: t("wrapped.title"), text: summary });
				return;
			} catch (error) {
				if (error instanceof DOMException && error.name === "AbortError")
					return;
			}
		}
		try {
			await navigator.clipboard.writeText(summary);
			window.alert(t("wrapped.copied"));
		} catch (error) {
			console.error("Could not share or copy Wrapped summary", error);
			window.alert(t("wrapped.shareFailed"));
		}
	};

	return (
		<div className="wrapped-deck">
			<header className="wrapped-toolbar">
				<Link className="wrapped-close" to="/" aria-label={t("wrapped.close")}>
					<span className="wrapped-close-icon" aria-hidden="true">
						×
					</span>
				</Link>
				{groups.length > 1 && (
					<label className="wrapped-group-switch">
						<span>{t("wrapped.group")}</span>
						<select
							aria-label={t("wrapped.chooseGroup")}
							value={selectedGroup.id}
							onChange={(event) => onGroupChange(event.target.value)}
						>
							{groups.map((item) => (
								<option key={item.id} value={item.id}>
									{item.name}
								</option>
							))}
						</select>
					</label>
				)}
				<p className="wrapped-toolbar-title">{t("wrapped.title")}</p>
				<button
					type="button"
					className="wrapped-share-top"
					onClick={shareSummary}
				>
					{t("wrapped.share")}
				</button>
			</header>

			<nav className="wrapped-progress" aria-label={t("wrapped.progress")}>
				{cards.map((card, index) => (
					<button
						type="button"
						key={card}
						className={index <= activeIndex ? "is-complete" : ""}
						aria-label={t("wrapped.goToCard", {
							current: index + 1,
							total: cards.length,
							name: t(`wrapped.cards.${card}`),
						})}
						aria-current={index === activeIndex ? "step" : undefined}
						onClick={() => scrollToCard(index)}
					/>
				))}
			</nav>

			<section
				className="wrapped-track"
				ref={trackRef}
				aria-label={t("wrapped.progress")}
				onClick={handleDeckClick}
				onKeyDown={(event) => {
					if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
						event.stopPropagation();
						event.preventDefault();
						scrollToCard(activeIndex + (event.key === "ArrowRight" ? 1 : -1));
					}
				}}
				onScroll={(event) => {
					const track = event.currentTarget;
					const nextIndex = Math.round(track.scrollLeft / track.clientWidth);
					if (nextIndex !== activeIndex) setActiveIndex(nextIndex);
				}}
			>
				<WrappedStories
					year={year}
					group={group}
					member={member}
					snapshot={snapshot}
					birds={birds}
					quiz={quiz}
					cards={cards}
					answered={answered}
					onAnswer={(questionIndex, birdId) =>
						setAnswered((answers) => ({ ...answers, [questionIndex]: birdId }))
					}
					onShare={shareSummary}
				/>
			</section>

			<footer className="wrapped-controls">
				<button
					type="button"
					onClick={() => scrollToCard(activeIndex - 1)}
					disabled={activeIndex === 0}
					aria-label={t("wrapped.previous")}
				>
					← <span>{t("wrapped.previous")}</span>
				</button>
				<span aria-live="polite">
					{t("wrapped.cardCount", {
						current: activeIndex + 1,
						total: cards.length,
					})}
				</span>
				<button
					type="button"
					onClick={() => scrollToCard(activeIndex + 1)}
					disabled={activeIndex === cards.length - 1}
					aria-label={t("wrapped.next")}
				>
					<span>{t("wrapped.next")}</span> →
				</button>
			</footer>
		</div>
	);
}
