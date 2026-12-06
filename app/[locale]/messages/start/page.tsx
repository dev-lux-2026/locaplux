import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import prisma from "@/lib/prisma";
import { authOptions } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function StartMessagePage({
  searchParams,
}: {
  searchParams: { partner?: string };
}) {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    redirect("/login");
  }

  const partnerId = searchParams?.partner?.trim();
  if (!partnerId) {
    redirect("/account/messages");
  }

  // 1. Vérifier si une conversation existe déjà entre cet acheteur et ce partenaire
  const existingConversation = await prisma.conversation.findFirst({
    where: {
      buyerId: session.user.id,
      partnerId,
    },
    orderBy: { updatedAt: "desc" },
  });

  if (existingConversation) {
    redirect(`/account/messages/${existingConversation.id}`);
  }

  // 2. Sinon, chercher une commande entre l'acheteur et le partenaire pour créer la conversation
  const order = await prisma.order.findFirst({
    where: {
      userId: session.user.id,
      partnerId,
    },
    orderBy: { createdAt: "desc" },
  });

  if (order) {
    const existingForOrder = await prisma.conversation.findUnique({
      where: { orderId: order.id },
    });

    if (existingForOrder) {
      redirect(`/account/messages/${existingForOrder.id}`);
    }

    const created = await prisma.conversation.create({
      data: {
        orderId: order.id,
        buyerId: session.user.id,
        partnerId,
      },
    });

    redirect(`/account/messages/${created.id}`);
  }

  // 3. Aucune commande trouvée : éviter le 404 et expliquer clairement à l'utilisateur
  return (
    <div className="max-w-xl mx-auto py-16 px-4">
      <div className="bg-white dark:bg-[#0F0F10] border border-gray-200 dark:border-white/10 rounded-2xl p-6 shadow-sm space-y-4">
        <h1 className="text-xl font-semibold">Messagerie liée aux commandes</h1>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Une conversation directe est disponible une fois qu&apos;une commande a été passée avec ce partenaire. Pour une question avant achat sur un article, utilisez le bouton de question sur la fiche produit.
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            href="/account/messages"
            className="px-4 py-2 rounded-xl bg-black dark:bg-white text-white dark:text-black text-sm font-medium"
          >
            Voir mes messages
          </Link>
          <Link
            href={`/partner/${partnerId}`}
            className="px-4 py-2 rounded-xl border border-gray-300 dark:border-white/15 text-sm font-medium"
          >
            Retour au partenaire
          </Link>
        </div>
      </div>
    </div>
  );
}