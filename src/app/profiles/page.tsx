import { redirect } from "next/navigation";
import { ProfileDoor } from "@/components/door/profile-door";
import { requireSession } from "@/server/auth/session";
import { profilesOf } from "@/server/profiles";
import { villageOf } from "@/server/villages";

export const dynamic = "force-dynamic";

/** Everybody who may play on this device, to choose from. */
export default async function ProfilesPage() {
  const { accountId, playerId } = await requireSession();
  const [profiles, current] = await Promise.all([profilesOf(accountId), villageOf(playerId)]);
  if (profiles.length === 0) redirect("/start");
  return <ProfileDoor profiles={profiles} current={current} />;
}
