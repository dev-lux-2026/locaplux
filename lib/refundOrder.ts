import Stripe from "stripe";
import prisma from "@/lib/prisma";
import { logAdminAction } from "@/lib/logAdminAction";
import { emailOrderCancelled } from "@/lib/emails/order/orderCancelled";

function getStripeClient() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error("Missing STRIPE_SECRET_KEY environment variable");
  }
  return new Stripe(key, {
    apiVersion: "2026-02-25.clover",
  });
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export type RefundOrderInput = {
  orderId: string;
  actorUserId: string;
  actorRole: string;
  amount?: number; // En euros. Si omis ou >= order.total => remboursement total
  reason?: string;
  restoreStock?: boolean;
};

export async function refundOrder({
  orderId,
  actorUserId,
  actorRole,
  amount,
  reason,
  restoreStock,
}: RefundOrderInput) {
  const stripe = getStripeClient();

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: {
        include: {
          product: true,
        },
      },
      partner: true,
      user: true,
      commission: true,
    },
  });

  if (!order) {
    return { ok: false as const, status: 404, error: "Commande introuvable." };
  }

  const isAdmin = actorRole === "admin";
  const isPartner = order.partnerId === actorUserId;

  if (!isAdmin && !isPartner) {
    return {
      ok: false as const,
      status: 403,
      error: "Accès refusé : seul le partenaire concerné ou un admin peut rembourser cette commande.",
    };
  }

  if (order.status === "cancelled") {
    return {
      ok: false as const,
      status: 409,
      error: "Cette commande est déjà annulée ou remboursée.",
    };
  }

  if (order.status === "pending") {
    return {
      ok: false as const,
      status: 400,
      error: "Impossible de rembourser une commande non payée (statut pending).",
    };
  }

  const orderTotal = Number(order.total || 0);
  if (orderTotal <= 0) {
    return {
      ok: false as const,
      status: 400,
      error: "Montant total de commande invalide.",
    };
  }

  // Vérifier l'historique des avoirs déjà émis pour cette commande
  const existingInvoices = await prisma.invoice.findMany({
    where: {
      partnerId: order.partnerId,
      type: "commission",
    },
    orderBy: { createdAt: "desc" },
  });

  const orderCreditNotes = existingInvoices.filter((inv) => {
    if (!inv.metadata || typeof inv.metadata !== "object" || Array.isArray(inv.metadata)) {
      return false;
    }
    const meta = inv.metadata as Record<string, unknown>;
    return meta.orderId === order.id && meta.isCreditNote === true;
  });

  const alreadyRefunded = roundMoney(
    orderCreditNotes.reduce((sum, inv) => {
      const meta =
        inv.metadata && typeof inv.metadata === "object" && !Array.isArray(inv.metadata)
          ? (inv.metadata as Record<string, unknown>)
          : {};
      const refundedAmt =
        typeof meta.refundAmount === "number"
          ? meta.refundAmount
          : Math.abs(Number(inv.total || 0));
      return sum + refundedAmt;
    }, 0)
  );

  const remainingRefundable = roundMoney(Math.max(0, orderTotal - alreadyRefunded));

  if (remainingRefundable <= 0) {
    return {
      ok: false as const,
      status: 409,
      error: "Le montant total de cette commande a déjà été remboursé.",
    };
  }

  const requestedAmount =
    typeof amount === "number" && Number.isFinite(amount) && amount > 0
      ? roundMoney(amount)
      : remainingRefundable;

  if (requestedAmount <= 0 || requestedAmount > remainingRefundable) {
    return {
      ok: false as const,
      status: 400,
      error: `Montant de remboursement invalide. Maximum remboursable : ${remainingRefundable.toFixed(2)} €.`,
    };
  }

  const isFullRefund =
    roundMoney(alreadyRefunded + requestedAmount) >= orderTotal;
  const refundRatio = Math.min(1, Math.max(0, requestedAmount / orderTotal));
  const shouldRestoreStock =
    typeof restoreStock === "boolean" ? restoreStock : isFullRefund;

  const idempotencySeed = `${order.id}_${Math.round(alreadyRefunded * 100)}_${Math.round(requestedAmount * 100)}`;

  // 1. Remboursement Stripe côté acheteur
  let stripeRefund: Stripe.Refund | null = null;
  if (order.paymentIntentId) {
    stripeRefund = await stripe.refunds.create(
      {
        payment_intent: order.paymentIntentId,
        amount: Math.round(requestedAmount * 100),
        reason: "requested_by_customer",
        metadata: {
          orderId: order.id,
          partnerId: order.partnerId,
          actorUserId,
          isFullRefund: String(isFullRefund),
          ...(reason ? { reason: reason.slice(0, 200) } : {}),
        },
      },
      {
        idempotencyKey: `refund_${idempotencySeed}`,
      }
    );
  }

  // 2. Reprise de la part partenaire sur le transfert Connect (responsabilité partenaire)
  if (order.partner?.stripeAccountId) {
    try {
      const transfers = await stripe.transfers.list({
        destination: order.partner.stripeAccountId,
        limit: 20,
      });

      const matchingTransfer = transfers.data.find(
        (t) => t.metadata?.orderId === order.id
      );

      if (matchingTransfer) {
        const availableToReverse =
          matchingTransfer.amount - matchingTransfer.amount_reversed;
        const desiredReversalCents = Math.min(
          availableToReverse,
          Math.round(matchingTransfer.amount * refundRatio)
        );

        if (desiredReversalCents > 0) {
          await stripe.transfers.createReversal(
            matchingTransfer.id,
            {
              amount: desiredReversalCents,
              metadata: {
                orderId: order.id,
                partnerId: order.partnerId,
                refundId: stripeRefund?.id || "",
              },
            },
            {
              idempotencyKey: `reversal_${idempotencySeed}`,
            }
          );
        }
      }
    } catch (reversalError) {
      console.error("Erreur reprise transfert partenaire Stripe:", reversalError);
      throw reversalError;
    }
  }

  // 3. Calcul ajustement commission & avoir (Invoice)
  const currentCommissionAmount = Number(
    order.commission?.commissionAmount ?? order.commissionAmount ?? 0
  );
  const commissionToCredit = roundMoney(currentCommissionAmount * refundRatio);
  const newCommissionAmount = roundMoney(
    Math.max(0, currentCommissionAmount - commissionToCredit)
  );

  const originalCommissionInvoice = existingInvoices.find((inv) => {
    if (!inv.metadata || typeof inv.metadata !== "object" || Array.isArray(inv.metadata)) {
      return false;
    }
    const meta = inv.metadata as Record<string, unknown>;
    return meta.orderId === order.id && meta.isCreditNote !== true;
  });

  const originalMeta =
    originalCommissionInvoice?.metadata &&
    typeof originalCommissionInvoice.metadata === "object" &&
    !Array.isArray(originalCommissionInvoice.metadata)
      ? (originalCommissionInvoice.metadata as Record<string, unknown>)
      : {};

  const vatRate =
    typeof originalMeta.vatRate === "number" ? originalMeta.vatRate : 0;
  const creditVat = roundMoney(commissionToCredit * vatRate);
  const creditTotal = roundMoney(commissionToCredit + creditVat);

  const newPartnerAmount = roundMoney(
    Math.max(0, Number(order.partnerAmount ?? orderTotal - currentCommissionAmount) - requestedAmount + commissionToCredit)
  );

  // 4. Transaction Prisma : statut commande, stock, commission & avoir
  const result = await prisma.$transaction(async (tx) => {
    if (shouldRestoreStock) {
      for (const item of order.items) {
        await tx.product.update({
          where: { id: item.productId },
          data: {
            stock: { increment: item.quantity },
            active: true,
          },
        });
      }
    }

    const updatedOrder = await tx.order.update({
      where: { id: order.id },
      data: {
        status: isFullRefund ? "cancelled" : order.status,
        commissionAmount: newCommissionAmount,
        partnerAmount: newPartnerAmount,
      },
    });

    if (order.commission) {
      await tx.commission.update({
        where: { id: order.commission.id },
        data: {
          commissionAmount: newCommissionAmount,
        },
      });
    }

    const creditNote = await tx.invoice.create({
      data: {
        partnerId: order.partnerId,
        type: "commission",
        amount: -commissionToCredit,
        vat: -creditVat,
        total: -creditTotal,
        createdAt: new Date(),
        paid: true,
        metadata: {
          orderId: order.id,
          paymentIntentId: order.paymentIntentId,
          refundId: stripeRefund?.id || null,
          isCreditNote: true,
          refundType: isFullRefund ? "full" : "partial",
          refundAmount: requestedAmount,
          refundRatio,
          vatRate,
          vatRegime: originalMeta.vatRegime ?? null,
          taxCountryCode: originalMeta.taxCountryCode ?? null,
          reason: reason || null,
          triggeredByRole: actorRole,
          triggeredByUserId: actorUserId,
        },
      },
    });

    return { updatedOrder, creditNote };
  });

  // 5. Log admin si déclenché par un administrateur
  if (isAdmin) {
    await logAdminAction({
      partnerId: order.partnerId,
      action: isFullRefund ? "ORDER_REFUND_FULL" : "ORDER_REFUND_PARTIAL",
      comment: `Commande ${order.id} remboursée de ${requestedAmount.toFixed(2)} €${reason ? ` — Motif : ${reason}` : ""}`,
    });
  }

  // 6. Notification acheteur sur annulation/remboursement total
  if (isFullRefund && order.user?.email) {
    try {
      await emailOrderCancelled(order.user.email, order.id);
    } catch (mailError) {
      console.error("Erreur envoi emailOrderCancelled:", mailError);
    }
  }

  return {
    ok: true as const,
    status: 200,
    order: result.updatedOrder,
    creditNote: result.creditNote,
    refund: {
      amount: requestedAmount,
      isFullRefund,
      remainingRefundable: roundMoney(remainingRefundable - requestedAmount),
      stripeRefundId: stripeRefund?.id || null,
    },
  };
}