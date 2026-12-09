"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  getStorefrontEvent,
  purchaseTicket,
  StorefrontApiError,
  type StorefrontEventDetail,
} from "@/lib/storefront";
import { getCurrentUser, type AuthUser } from "@/lib/auth";
import { FormField } from "@/components/form-field";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR");
}

function formatPrice(priceCents: number): string {
  return (priceCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function EventDetailView({ eventId }: { eventId: string }) {
  const [event, setEvent] = useState<StorefrontEventDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [purchaseResult, setPurchaseResult] = useState<string | null>(null);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    getStorefrontEvent(eventId)
      .then(setEvent)
      .catch(() => setLoadError("Evento não encontrado."));
    getCurrentUser().then(setCurrentUser);
  }, [eventId]);

  async function handlePurchase(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    setPurchaseError(null);
    setSubmitting(true);
    const form = new FormData(formEvent.currentTarget);
    try {
      const ticket = await purchaseTicket(eventId, String(form.get("cardNumber") ?? ""));
      setPurchaseResult(`Ingresso ${ticket.code} está ${ticket.status}.`);
      const refreshed = await getStorefrontEvent(eventId);
      setEvent(refreshed);
    } catch (cause) {
      setPurchaseError(cause instanceof StorefrontApiError ? cause.message : "Não foi possível comprar.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loadError) {
    return (
      <main className="min-h-screen bg-neutral-950 px-6 py-16 text-neutral-50">
        <p role="alert" className="text-sm text-red-400">
          {loadError}
        </p>
      </main>
    );
  }

  if (!event) {
    return (
      <main className="min-h-screen bg-neutral-950 px-6 py-16 text-neutral-50">
        <p className="text-sm text-neutral-400">Carregando...</p>
      </main>
    );
  }

  const soldOut = event.availableSeats === 0;

  return (
    <main className="min-h-screen bg-neutral-950 px-6 py-16 text-neutral-50">
      <section className="mx-auto flex max-w-2xl flex-col gap-6">
        <p className="text-sm uppercase text-emerald-300">catraca</p>
        <h1 className="text-3xl font-semibold">{event.name}</h1>

        <dl className="grid grid-cols-2 gap-2 text-sm text-neutral-300">
          <dt>Local</dt>
          <dd>{event.venue}</dd>
          <dt>Data</dt>
          <dd>{formatDate(event.startsAt)}</dd>
          <dt>Preço</dt>
          <dd>{formatPrice(event.priceCents)}</dd>
        </dl>

        {soldOut && <p className="text-lg font-medium text-red-400">Ingressos esgotados</p>}

        {!soldOut && currentUser && (
          <form onSubmit={handlePurchase} className="flex flex-col gap-4">
            <FormField label="Número do cartão" name="cardNumber" required inputMode="numeric" minLength={16} maxLength={16} />

            {purchaseError && (
              <p role="alert" className="text-sm text-red-400">
                {purchaseError}
              </p>
            )}
            {purchaseResult && <p className="text-sm text-emerald-300">{purchaseResult}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="rounded bg-emerald-400 px-4 py-2 font-medium text-neutral-950 disabled:opacity-50"
            >
              {submitting ? "Comprando..." : "Comprar ingresso"}
            </button>
          </form>
        )}

        {!soldOut && !currentUser && (
          <Link href="/login" className="rounded border border-emerald-400 px-4 py-2 text-center font-medium text-emerald-300">
            Entrar para comprar
          </Link>
        )}
      </section>
    </main>
  );
}
