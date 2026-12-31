import Link from "next/link";
import ArrowBadge from "./ArrowBadge";
import SaveButton from "./SaveButton";
import SceneArt from "./SceneArt";
import { formatPHP } from "@/lib/format";
import { PROPERTY_TYPES } from "@/lib/ph";
import { opensLabel } from "@/lib/visibility";
import { GENDER_LABEL, type Gender } from "@/lib/dorm";

const typeLabel = Object.fromEntries(PROPERTY_TYPES) as Record<string, string>;

export type CardProperty = {
  id: string;
  title: string;
  type: string;
  monthlyRentPhp: number;
  nightlyRatePhp?: number | null;
  status: string;
  vacantFrom: string | null;
  availableFrom: string | null;
  bedrooms: number;
  bathrooms: number;
  floorAreaSqm: number | null;
  barangay: string | null;
  city: string;
  province: string;
  photos: { url: string }[];
  unitLabel?: string | null;
  bedsTotal?: number | null;
  bedsTaken?: number;
  genderPolicy?: Gender | null;
  building?: { name: string; photos: { url: string }[]; genderPolicy?: Gender | null } | null;
};

export default function PropertyCard({ p, saved }: { p: CardProperty; saved: boolean }) {
  const cover = p.photos[0] ?? p.building?.photos[0];
  const perBed = p.bedsTotal != null;
  const opens = opensLabel(p);
  const free = perBed ? Math.max(0, p.bedsTotal! - (p.bedsTaken ?? 0)) : 0;
  const gender = p.type === "commercial" || p.type === "bnb" ? null : p.genderPolicy ?? p.building?.genderPolicy;
  const nightly = p.type === "bnb";
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const tags = [
    ...(perBed ? [free || !opens ? `${free} of ${p.bedsTotal} beds free` : "1 bed opening up"]
      : p.type === "commercial" ? [] : [p.bedrooms === 0 ? "Studio" : plural(p.bedrooms, "bedroom")]),
    ...(perBed ? [] : [plural(p.bathrooms, "bathroom")]),
    ...(gender && gender !== "any" ? [GENDER_LABEL[gender]] : []),
  ];
  return (
    <div className="relative flex">
      <Link href={`/listings/${p.id}`} className="group card flex min-w-0 flex-1 flex-col p-1.5">
        <div className="relative aspect-[4/3] overflow-hidden rounded-[1.4rem] bg-slate-100">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover.url} alt="" className="h-full w-full object-cover" />
          ) : (
            <>
              <SceneArt seed={p.id} type={p.type} />
              <span className="absolute top-3 left-3 rounded-full bg-white/90 px-3 py-1 text-xs font-medium">No photo yet</span>
            </>
          )}
        </div>
        <div className="flex flex-1 flex-col px-3 pt-4 pb-3">
          <p className="text-sm text-slate-500">{p.floorAreaSqm ? `${p.floorAreaSqm} sqm ` : ""}{p.floorAreaSqm ? typeLabel[p.type].toLowerCase() : typeLabel[p.type]}</p>
          <h3 className="mt-0.5 line-clamp-1 text-lg font-medium group-hover:underline">{p.title}</h3>
          <p className="line-clamp-1 text-sm text-slate-600">{[p.barangay, p.city, p.province].filter(Boolean).join(", ")}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {tags.map((t) => <span key={t} className="pill">{t}</span>)}
            {opens && <span className="pill border-sky-100 bg-sky-100 text-sky-900">{opens}</span>}
          </div>
          <div className="mt-auto flex items-end justify-between gap-3 pt-4">
            <p className="pb-1 text-2xl leading-none font-semibold">
              {formatPHP(nightly ? p.nightlyRatePhp ?? 0 : p.monthlyRentPhp)}<span className="text-sm font-normal text-slate-500">{nightly ? "/night" : `${perBed ? "/bed" : ""}/month`}</span>
            </p>
            <ArrowBadge />
          </div>
        </div>
      </Link>
      <SaveButton id={p.id} title={p.title} saved={saved} className="absolute top-4 right-4" />
    </div>
  );
}
