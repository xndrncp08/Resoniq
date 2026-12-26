import { Suspense, type ReactNode } from "react";
import { prisma } from "@/lib/prisma";
import { getActor } from "@/lib/authz";
import { isStaff } from "@/lib/permissions";
import "@/components/app/app.css";
import AppNav, { Main, type NavUser } from "@/components/app/AppNav";
import AnnouncementBar from "@/components/app/AnnouncementBar";
import SiteLinks from "@/components/app/SiteLinks";
import QueryProvider from "@/components/providers/QueryProvider";
import { unreadConversationCount } from "@/lib/messaging";
import { viewerCard } from "@/lib/profiles";

/** The signed-in (and public-browsing) app frame: navigation, announcements, content. */
export default async function AppShell({ children }: { children: ReactNode }) {
  const actor = await getActor();
  const viewer = actor && actor.status !== "BANNED" ? actor : null;
  const [user, notifications, messages] = viewer
    ? await Promise.all([
        viewerCard(viewer.id),
        prisma.notification.count({ where: { userId: viewer.id, readAt: null } }),
        unreadConversationCount(viewer.id),
      ])
    : [null, 0, 0];
  const pulse = { notifications, messages };
  const navUser: NavUser = user && viewer ? { ...user, id: viewer.id, isStaff: isStaff(viewer.role) } : null;
  return (
    <QueryProvider key={viewer?.id ?? "guest"}>
      <AppNav user={navUser} pulse={pulse} />
      {/* The one thing here that always asks the database: the page doesn't wait for it. */}
      <Suspense fallback={null}><AnnouncementBar /></Suspense>
      <Main>{children}</Main>
      <SiteLinks className="pb-24 md:pb-6" />
    </QueryProvider>
  );
}
