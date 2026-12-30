import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Bird, BirdMap } from "../../types";
import type {
	GroupWrapped,
	MemberWrapped,
	WrappedSightingSummary,
} from "../../types/wrapped";
import {
	birdDisplayName,
	formatDate,
	formatMonth,
	type WrappedCardId,
} from "./wrapped-utils";

export function BirdCredit({ bird }: { bird: Bird | undefined }) {
	if (!bird || (!bird.imageAuthor && !bird.imageLicense)) return null;
	return (
		<small className="wrapped-credit">
			{bird.imageAuthor && <span>{bird.imageAuthor}</span>}
			{bird.imageLicense &&
				(bird.imageLicenseUrl ? (
					<a
						href={bird.imageLicenseUrl}
						target="_blank"
						rel="noopener noreferrer"
					>
						{bird.imageLicense}
					</a>
				) : (
					<span>{bird.imageLicense}</span>
				))}
		</small>
	);
}

export function BirdImage({
	birdId,
	birds,
	name,
	className = "",
	linkToWiki = true,
}: {
	birdId: string;
	birds: BirdMap;
	name: string;
	className?: string;
	linkToWiki?: boolean;
}) {
	const bird = birds[birdId];
	if (!bird?.imageUrl) return null;
	const image = (
		<figure className={`wrapped-bird-image ${className}`}>
			<img src={bird.imageUrl} alt={name} loading="lazy" />
		</figure>
	);
	if (!linkToWiki || !bird.wikiUrl) return image;
	return (
		<a
			className="wrapped-bird-image-link"
			href={bird.wikiUrl}
			target="_blank"
			rel="noopener noreferrer"
		>
			{image}
		</a>
	);
}

export function BirdName({
	birdId,
	translate,
	fallback,
}: {
	birdId: string;
	translate: (key: string) => string;
	fallback: string;
}) {
	return <>{birdDisplayName(birdId, translate, fallback)}</>;
}

export function Stat({
	label,
	value,
}: {
	label: string;
	value: string | number;
}) {
	return (
		<div className="wrapped-stat">
			<strong>{value}</strong>
			<span className="wrapped-stat-label">{label}</span>
		</div>
	);
}

export function WrappedCard({
	cardId,
	children,
}: {
	cardId: WrappedCardId;
	children: ReactNode;
}) {
	const { t } = useTranslation();
	return (
		<section
			className={`wrapped-slide wrapped-slide-${cardId}`}
			aria-label={t(`wrapped.cards.${cardId}`)}
			tabIndex={-1}
		>
			<div className="wrapped-card-paper">
				<p className="wrapped-eyebrow">{t(`wrapped.cards.${cardId}`)}</p>
				{children}
			</div>
		</section>
	);
}

export function SightingPostcard({
	sighting,
	birds,
	translate,
	fallback,
}: {
	sighting: WrappedSightingSummary;
	birds: BirdMap;
	translate: (key: string) => string;
	fallback: string;
}) {
	const { t, i18n } = useTranslation();
	const name = birdDisplayName(sighting.birdId, translate, fallback);
	const bird = birds[sighting.birdId];
	return (
		<div className="wrapped-postcard">
			{bird?.imageUrl ? (
				<BirdImage birdId={sighting.birdId} birds={birds} name={name} />
			) : (
				<div className="wrapped-image-placeholder" aria-hidden="true">
					✦
				</div>
			)}
			<div>
				<strong>{name}</strong>
				<time dateTime={sighting.date}>
					{formatDate(sighting.date, i18n.language)}
				</time>
				{!bird?.imageUrl && <small>{t("wrapped.noPhoto")}</small>}
			</div>
		</div>
	);
}

export function MonthlyChart({
	member,
	locale,
}: {
	member: MemberWrapped;
	locale: string;
}) {
	const { t } = useTranslation();
	const max = Math.max(
		1,
		...member.monthlyCounts.map(({ sightings }) => sightings),
	);
	return (
		<div
			className="wrapped-chart"
			role="img"
			aria-label={t("wrapped.monthlyChart")}
		>
			{member.monthlyCounts.map(({ month, sightings }) => {
				const peak = month === member.peakMonth;
				const quiet = month === member.quietestActiveMonth;
				return (
					<div className="wrapped-chart-column" key={month}>
						<span className="wrapped-chart-count">{sightings || ""}</span>
						<div className="wrapped-chart-track">
							<div
								className={`wrapped-chart-bar${peak ? " is-peak" : ""}${quiet ? " is-quiet" : ""}`}
								style={{ height: `${Math.max(3, (sightings / max) * 100)}%` }}
								title={`${formatMonth(month, locale)}: ${sightings}`}
							/>
						</div>
						<span className="wrapped-chart-month">
							{formatMonth(month, locale)}
						</span>
						{peak && (
							<span className="wrapped-chart-mark">{t("wrapped.peak")}</span>
						)}
					</div>
				);
			})}
		</div>
	);
}

export function BirdList({
	birdIds,
	birds,
	translate,
	fallback,
	images = false,
}: {
	birdIds: string[];
	birds: BirdMap;
	translate: (key: string) => string;
	fallback: string;
	images?: boolean;
}) {
	return (
		<ul className={images ? "wrapped-bird-gallery" : "wrapped-bird-list"}>
			{birdIds.map((birdId) => {
				const name = birdDisplayName(birdId, translate, fallback);
				const bird = birds[birdId];
				return (
					<li key={birdId}>
						{images && bird?.imageUrl && (
							<BirdImage birdId={birdId} birds={birds} name={name} />
						)}
						{bird?.wikiUrl ? (
							<a
								className="wrapped-bird-name"
								href={bird.wikiUrl}
								target="_blank"
								rel="noopener noreferrer"
							>
								{name}
							</a>
						) : (
							<span className="wrapped-bird-name">{name}</span>
						)}
					</li>
				);
			})}
		</ul>
	);
}

export function cardBirdIds(
	member: MemberWrapped,
	snapshot: GroupWrapped,
): string[] {
	const memberIds = [
		...(member.firstSighting ? [member.firstSighting.birdId] : []),
		...(member.lastSighting ? [member.lastSighting.birdId] : []),
		...(member.superDay?.birdIds ?? []),
		...member.mostLoggedBirds.map(({ birdId }) => birdId),
		...member.mostConsistentBirds.map(({ birdId }) => birdId),
		...member.newInAppBirds,
		...member.groupFirsts.birds.map(({ birdId }) => birdId),
		...(member.closestWin ? [member.closestWin.birdId] : []),
		...member.onlyYouBirds,
		...(member.maxLoggingLag ? [member.maxLoggingLag.birdId] : []),
		...(member.missedGroupFavorite ? [member.missedGroupFavorite.birdId] : []),
		...Object.keys(member.firstSeenByBird),
	];
	return [
		...new Set([
			...memberIds,
			...snapshot.group.topSharedBirds.map(({ birdId }) => birdId),
		]),
	];
}
