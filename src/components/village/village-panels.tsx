"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  BrickWall,
  Check,
  ChevronsDown,
  ChevronsUp,
  Coins,
  Eye,
  Handshake,
  House,
  LogOut,
  Map as MapIcon,
  PawPrint,
  Pickaxe,
  Play,
  RefreshCw,
  Star,
  Target,
  X,
} from "lucide-react";
import { NameForm } from "@/components/door/name-form";
import { ask } from "@/components/shared/ask";
import { leaveTo } from "@/components/shared/leave-to";
import { Sheet, bigButton } from "@/components/shared/sheet";
import { RealmSign } from "@/components/realm/realm-panel";
import type { DoorId } from "@/components/village/door-walk";
import { buildingPictures } from "@/components/village/village-pictures";
import { pl } from "@/i18n/pl";
import { OLD_ENOUGH } from "@/lib/age";
import { realmBehind, type OtherRealm, type RealmId } from "@/lib/realms";
import {
  BUILDING_IDS,
  HIGHEST_FLOOR,
  canChoose,
  construction,
  floorOf,
  resourceOf,
  saleOf,
  stepPrice,
  type BuildingId,
  type Site,
  type Village,
} from "@/lib/village";
import type { Home, Neighbour } from "@/lib/world-view";

const panelBody = "overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3 text-center";
const quietButton =
  "mx-auto h-12 px-4 rounded-xl border border-line bg-paper-elevated inline-flex items-center justify-center gap-2 text-base text-ink-muted";

function usePictures(): Partial<Record<BuildingId, string>> {
  return useMemo(() => {
    try {
      return buildingPictures();
    } catch {
      return {};
    }
  }, []);
}

export function BuildingPicture({ id, className }: { id: BuildingId; className: string }) {
  const source = usePictures()[id];
  return source ? <img src={source} alt="" draggable={false} className={className} /> : null;
}

/** What is behind the shooting range is not for small children, and one should know that before the bricks are gone. */
function AgeSign({ className }: { className: string }) {
  return (
    <span className={`rounded-full bg-terracotta text-paper font-semibold tabular-nums inline-flex items-center justify-center ${className}`}>
      {OLD_ENOUGH}+
    </span>
  );
}

/** Everything that can be built on a free plot, as pictures with the bricks for the first step. */
export function BuildingPicker({
  village,
  plot,
  bricks,
  onChoose,
  onClose,
}: {
  village: Village;
  plot: number;
  bricks: number;
  onChoose: (building: BuildingId) => void;
  onClose: () => void;
}) {
  const text = pl.game.village;
  return (
    <Sheet label={text.choose} onClose={onClose}>
      <p
        className="px-4 pt-4 pb-3 inline-flex items-center gap-2 text-2xl font-semibold tabular-nums"
        aria-label={`${pl.game.bricks}: ${bricks}`}
      >
        <BrickWall className="w-7 h-7 text-terracotta" />
        {bricks}
      </p>
      <ul className="grid grid-cols-3 gap-2 overflow-y-auto overscroll-contain px-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {BUILDING_IDS.filter((id) => canChoose(village, id, plot)).map((id) => {
          const price = stepPrice(id, 1);
          const Extra =
            id === "petfarm"
              ? PawPrint
              : id === "market"
                ? Handshake
                : { bricks: BrickWall, gold: Coins, none: null }[resourceOf(id) ?? "none"];
          return (
            <li key={id}>
              <button
                type="button"
                aria-label={`${text.buildings[id]}, ${id === "range" ? `${pl.malinka.age.from}, ` : ""}${pl.game.bricks}: ${price}`}
                onClick={() => onChoose(id)}
                className={`relative w-full rounded-xl border-2 bg-paper-elevated px-1 pt-1 pb-2 flex flex-col items-center ${
                  price <= bricks ? "border-sage" : "border-line"
                }`}
              >
                <BuildingPicture id={id} className="w-full max-w-28 aspect-square object-contain" />
                <span className="w-full truncate text-sm text-ink-muted">{text.buildings[id]}</span>
                <span className="inline-flex items-center gap-1 text-lg font-semibold tabular-nums">
                  <BrickWall className="w-4 h-4 text-terracotta" />
                  {price}
                </span>
                {Extra && (
                  <span className="absolute left-1.5 top-1.5 w-8 h-8 rounded-full bg-brass-soft text-brass inline-flex items-center justify-center">
                    <Extra className="w-5 h-5" />
                  </span>
                )}
                {id === "range" && <AgeSign className="absolute left-1.5 top-1.5 h-8 px-2 text-sm" />}
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}

/** One building: how far it is, the button that lays bricks, and the door to what is inside. */
export function BuildingCard({
  site,
  waiting,
  bricks,
  partners,
  onLay,
  onCollect,
  onChange,
  onEnter,
  onDoor,
  onFindPartner,
  onRealm,
  onSell,
  onClose,
}: {
  site: Site;
  /** Bricks or gold that can be collected right now. */
  waiting: number;
  bricks: number;
  /** Names of the villages the market trades with. */
  partners: readonly string[];
  onLay: (bricks: number) => void;
  onCollect: () => void;
  onChange: () => void;
  onEnter: () => void;
  /** Goes down into the cave, or up to the ski jump. */
  onDoor: (door: DoorId) => void;
  onFindPartner: () => void;
  /** Goes through the gate to another realm. */
  onRealm: (realm: OtherRealm) => void;
  /** Asks first; nothing is sold with a single touch. */
  onSell: () => void;
  onClose: () => void;
}) {
  const text = pl.game.village;
  const { floor, laid, needed } = construction(site.building, site.bricks);
  const laying = Math.min(needed - laid, bricks);
  const gold = resourceOf(site.building) === "gold";
  const Gathered = gold ? Coins : BrickWall;
  const realm = realmBehind(site.building);
  const sale = saleOf({ ...site, gathered: waiting });
  return (
    <Sheet label={text.buildings[site.building]} onClose={onClose}>
      <div className={panelBody}>
        {/* Side by side on a phone that is held sideways, so that the buttons are in sight as well. */}
        <div className="space-y-3 short:space-y-0 short:flex short:items-center short:justify-center short:gap-3 short:pr-12">
          <BuildingPicture id={site.building} className="mx-auto short:mx-0 w-36 h-36 short:w-16 short:h-16 object-contain" />
          <h2 className="text-2xl short:text-xl font-semibold text-ink">{text.buildings[site.building]}</h2>
          <p className="flex justify-center gap-1" aria-label={`${text.steps}: ${floor}/${HIGHEST_FLOOR}`}>
            {Array.from({ length: HIGHEST_FLOOR }, (_, i) => (
              <Star key={i} className={`w-8 h-8 short:w-6 short:h-6 ${i < floor ? "fill-current text-brass" : "text-line-strong"}`} />
            ))}
          </p>
        </div>

        {waiting > 0 && (
          <button
            type="button"
            aria-label={`${text.collect}, ${gold ? pl.game.gold : pl.game.bricks}: ${waiting}`}
            onClick={onCollect}
            className={`${bigButton} bg-brass text-paper`}
          >
            <Gathered className="w-8 h-8" />+{waiting}
          </button>
        )}
        {site.building === "brickworks" && floor > 0 && (
          <button
            type="button"
            aria-label={text.playBrickworks}
            onClick={onEnter}
            className={`${bigButton} bg-sage text-paper`}
          >
            <Play className="w-9 h-9 fill-current" />
            <BrickWall className="w-8 h-8" />
          </button>
        )}
        {site.building === "mine" && floor > 0 && (
          <button type="button" aria-label={pl.cave.goDown} onClick={() => onDoor("mine")} className={`${bigButton} h-20 bg-sage text-paper`}>
            <Pickaxe className="w-11 h-11" />
            <ChevronsDown className="w-11 h-11 animate-bounce" />
          </button>
        )}
        {site.building === "range" && floor > 0 && (
          <button type="button" aria-label={`${pl.malinka.enter}. ${pl.malinka.age.from}`} onClick={() => onDoor("range")} className={`${bigButton} h-20 bg-sage text-paper`}>
            <Target className="w-11 h-11" />
            <ChevronsUp className="w-11 h-11 animate-bounce" />
            <AgeSign className="h-9 px-3 text-lg" />
          </button>
        )}
        {realm && floor > 0 && (
          <button
            type="button"
            aria-label={`${pl.realms.open}: ${pl.realms.names[realm]}`}
            onClick={() => onRealm(realm)}
            className={`${bigButton} bg-sage text-paper`}
          >
            <RealmSign realm={realm} className="w-10 h-10" />
          </button>
        )}
        {site.building === "petfarm" && floor > 0 && (
          <Link href="/games/pets" aria-label={pl.game.pets.title} className={`${bigButton} bg-sage text-paper`}>
            <PawPrint className="w-10 h-10" />
          </Link>
        )}
        {site.building === "market" && floor > 0 && (
          <>
            {partners.length > 0 && (
              <p className="text-lg text-ink" aria-label={`${pl.world.partners}: ${partners.join(", ")}`}>
                🤝 {partners.join(", ")}
              </p>
            )}
            <button
              type="button"
              aria-label={pl.world.findPartner}
              onClick={onFindPartner}
              className={`${bigButton} bg-sage text-paper`}
            >
              <MapIcon className="w-9 h-9" />
              <Handshake className="w-9 h-9" />
            </button>
          </>
        )}

        {needed > 0 && (
          <>
            <div
              className="h-5 rounded-full bg-paper-muted overflow-hidden"
              role="progressbar"
              aria-label={pl.game.bricks}
              aria-valuemin={0}
              aria-valuemax={needed}
              aria-valuenow={laid}
            >
              <div
                className="h-full rounded-full bg-terracotta transition-[width]"
                style={{ width: `${(laid / needed) * 100}%` }}
              />
            </div>
            <p className="text-lg font-semibold tabular-nums text-ink-muted" aria-hidden="true">
              {laid} / {needed}
            </p>
            <button
              type="button"
              disabled={laying <= 0}
              aria-label={`${text.lay}: ${laying}`}
              onClick={() => onLay(laying)}
              className={`${bigButton} bg-terracotta text-paper`}
            >
              <BrickWall className="w-8 h-8" />
              {laying}
            </button>
          </>
        )}
        {site.bricks === 0 && (
          <button
            type="button"
            aria-label={text.chooseOther}
            title={text.chooseOther}
            onClick={onChange}
            className={quietButton}
          >
            <RefreshCw className="w-6 h-6" />
          </button>
        )}
        {site.bricks > 0 && (
          <button
            type="button"
            aria-label={`${text.sell}, ${pl.game.bricks}: ${sale.bricks}`}
            title={text.sell}
            onClick={onSell}
            className={`${quietButton} tabular-nums`}
          >
            <House className="w-6 h-6" />
            <ArrowRight className="w-5 h-5" />
            <BrickWall className="w-6 h-6 text-terracotta" />
            {sale.bricks}
          </button>
        )}
      </div>
    </Sheet>
  );
}

/** Asks whether a building shall really go, and shows what comes back for it. */
export function SellPanel({
  site,
  waiting,
  partners,
  realm,
  onSell,
  onKeep,
  onClose,
}: {
  site: Site;
  /** Bricks or gold that wait there and are handed out with the sale. */
  waiting: number;
  /** Names of the villages a market trades with. */
  partners: readonly string[];
  /** Where the player is now. */
  realm: RealmId;
  /** False when it did not work. */
  onSell: () => Promise<boolean>;
  onKeep: () => void;
  onClose: () => void;
}) {
  const text = pl.game.village;
  const [selling, setSelling] = useState(false);
  const { gold, bricks } = saleOf({ ...site, gathered: waiting });
  async function sell() {
    setSelling(true);
    if (!(await onSell())) setSelling(false);
  }
  return (
    <Sheet label={text.sellQuestion} onClose={onClose}>
      <div className={panelBody}>
        <div className="flex items-center justify-center gap-3 pt-2">
          <BuildingPicture id={site.building} className="w-32 h-32 object-contain" />
          <ArrowRight className="w-9 h-9 shrink-0 text-ink-muted" />
          <div className="space-y-2 text-3xl font-semibold tabular-nums">
            <p className="flex items-center gap-2" aria-label={`${pl.game.bricks}: ${bricks}`}>
              <BrickWall className="w-10 h-10 text-terracotta" />
              {bricks}
            </p>
            {gold > 0 && (
              <p className="flex items-center gap-2" aria-label={`${pl.game.gold}: ${gold}`}>
                <Coins className="w-10 h-10 text-brass" />
                {gold}
              </p>
            )}
          </div>
        </div>
        <h2 className="text-2xl font-semibold text-ink">{text.sellQuestion}</h2>
        <p className="text-base text-ink-muted">{text.sellAbout}</p>
        {site.building === "market" && partners.length > 0 && (
          <p className="rounded-2xl bg-paper-elevated border border-line p-3 text-base text-ink">
            <span className="flex items-center justify-center gap-1 pb-1 text-terracotta" aria-hidden="true">
              <Handshake className="w-7 h-7" />
              <X className="w-6 h-6" />
            </span>
            {text.sellTrade}: {partners.join(", ")}
          </p>
        )}
        {realmBehind(site.building) === realm && (
          <p className="flex items-center justify-center gap-2 text-base text-ink">
            <RealmSign realm="home" className="w-6 h-6 shrink-0" />
            {text.sellRealm}
          </p>
        )}
        <button
          type="button"
          disabled={selling}
          aria-label={`${text.sell}, ${pl.game.bricks}: ${bricks}`}
          onClick={() => void sell()}
          className={`${bigButton} bg-terracotta text-paper`}
        >
          <BrickWall className="w-8 h-8" />+{bricks}
        </button>
        {/* At the bottom, where the button that led here was, so that a double touch keeps the building. */}
        <button
          type="button"
          disabled={selling}
          aria-label={text.keep}
          onClick={onKeep}
          className={`${bigButton} bg-sage text-paper`}
        >
          {/* Not a house: that is the sign for the way back to the usual world. */}
          <BuildingPicture id={site.building} className="w-14 h-14 object-contain" />
          <Check className="w-9 h-9" />
        </button>
      </div>
    </Sheet>
  );
}

/** A market with a sign whether it is there: green for yes, red for not yet. */
function MarketSign({ name, there }: { name: string; there: boolean }) {
  const Sign = there ? Check : X;
  return (
    <div className="flex-1 min-w-0 rounded-xl bg-paper-elevated border border-line p-2">
      <div className="relative mx-auto w-20">
        <BuildingPicture id="market" className={`w-20 h-20 object-contain ${there ? "" : "opacity-30 grayscale"}`} />
        <span
          className={`absolute -right-1 -bottom-1 w-8 h-8 rounded-full text-paper inline-flex items-center justify-center ${
            there ? "bg-sage" : "bg-terracotta"
          }`}
        >
          <Sign className="w-6 h-6" />
        </span>
      </div>
      <p className="mt-2 truncate text-sm text-ink-muted">{name}</p>
    </div>
  );
}

const hasMarket = (village: Village) => village.some((site) => site.building === "market" && floorOf(site) > 0);

/** Somebody else's village: have a look at it, and trade with it when both have a market. */
export function VillageCard({
  home,
  neighbour,
  onTrade,
  onVisit,
  onClose,
}: {
  home: Home;
  neighbour: Neighbour;
  onTrade: (trade: boolean) => void;
  onVisit: () => void;
  onClose: () => void;
}) {
  const text = pl.world;
  const trading = home.partners.includes(neighbour.id);
  const [mine, theirs] = [hasMarket(home.village), hasMarket(neighbour.village)];
  const buildings = neighbour.village.filter((site) => floorOf(site) > 0).length;
  return (
    <Sheet label={neighbour.name} onClose={onClose}>
      <div className={panelBody}>
        <h2 className="px-12 text-2xl font-semibold text-ink break-words">{neighbour.name}</h2>
        <p
          className="inline-flex items-center gap-2 text-xl tabular-nums text-ink-muted"
          aria-label={`${text.buildings}: ${buildings}`}
        >
          <House className="w-6 h-6" />
          {buildings}
        </p>
        <button type="button" aria-label={text.visit} onClick={onVisit} className={`${bigButton} bg-brass text-paper`}>
          <Eye className="w-10 h-10" />
        </button>
        {trading ? (
          <>
            <p className="rounded-2xl bg-sage-soft py-3 text-lg text-sage">🤝 {text.trading}</p>
            <button type="button" onClick={() => onTrade(false)} className={quietButton}>
              {text.endTrade}
            </button>
          </>
        ) : (
          <>
            <div className="flex gap-2">
              <MarketSign name={home.name} there={mine} />
              <MarketSign name={neighbour.name} there={theirs} />
            </div>
            <button
              type="button"
              disabled={!mine || !theirs}
              onClick={() => onTrade(true)}
              className={`${bigButton} bg-sage text-paper`}
            >
              <Handshake className="w-10 h-10" />
              {text.trade}
            </button>
            {(!mine || !theirs) && (
              <p className="text-base text-ink-muted">{mine ? text.theyNeedMarket : text.needMarket}</p>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}

/** The village of the player itself: its name, and the way out. */
export function HomeCard({
  name,
  onRenamed,
  onClose,
}: {
  name: string;
  onRenamed: (data: Record<string, unknown>) => void;
  onClose: () => void;
}) {
  async function leave() {
    await ask("/api/logout", {});
    leaveTo("/login");
  }
  return (
    <Sheet label={pl.world.rename} onClose={onClose}>
      <div className={`${panelBody} pt-16`}>
        <NameForm action="rename" initial={name} submit={pl.world.save} onNamed={onRenamed} />
        <button type="button" onClick={() => void leave()} className={`${quietButton} mt-4`}>
          <LogOut className="w-5 h-5" />
          {pl.world.logout}
        </button>
      </div>
    </Sheet>
  );
}
