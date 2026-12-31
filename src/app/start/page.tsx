import { redirect } from "next/navigation";
import { ProfileDoor } from "@/components/door/profile-door";
import { requireSession } from "@/server/auth/session";
import { hasVillage } from "@/server/villages";

export const dynamic = "force-dynamic";

/** The first thing everybody does: give a village its name. A guest may have one already, on another device. */
export default async function StartPage() {
  if (await hasVillage((await requireSession()).playerId)) redirect("/");
  return <ProfileDoor profiles={[]} />;
}
