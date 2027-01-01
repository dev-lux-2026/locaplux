import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import HomePageClient from "./HomePageClient";

export default async function HomePage() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    return <HomePageClient onboardingIncomplete={false} />;
  }

  const userId = session.user.id;

  const [addressCount, user] = await Promise.all([
    prisma.address.count({ where: { userId } }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { preferredLanguage: true, role: true, address: true },
    }),
  ]);

  const hasAddress =
    addressCount > 0 || (user?.role === "partner" && Boolean(user?.address?.trim()));
  const onboardingIncomplete =
    !hasAddress || !user?.preferredLanguage;

  return (
    <HomePageClient onboardingIncomplete={onboardingIncomplete} />
  );
}
