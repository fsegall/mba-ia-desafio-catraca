"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  cancelEvent,
  checkInTicket,
  editEvent,
  EventApiError,
  getEvent,
  getEventPanel,
  publishEvent,
  type CheckInResult,
  type EventDetail,
  type EventPanel,
} from "@/lib/events";
import { FormField } from "@/components/form-field";

const CHECK_IN_MESSAGES: Record<CheckInResult, string> = {
  invalid: "Ingresso inválido para este evento.",
  event_cancelled: "Evento cancelado.",
  not_confirmed: "Ingresso não confirmado.",
  already_used: "Ingresso já utilizado.",
  checked_in: "Entrada liberada.",
};

export function EventManagementView({ eventId }: { eventId: string }) {
  const [event, setEvent] = useState<EventDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [checkInResult, setCheckInResult] = useState<CheckInResult | null>(null);
  const [checkInError, setCheckInError] = useState<string | null>(null);
  const [checkInSubmitting, setCheckInSubmitting] = useState(false);
  const [panel, setPanel] = useState<EventPanel | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);

  useEffect(() => {
    getEvent(eventId)
      .then(setEvent)
      .catch(() => setLoadError("Evento não encontrado."));
  }, [eventId]);

  useEffect(() => {
    getEventPanel(eventId)
      .then(setPanel)
      .catch(() => setPanelError("Não foi possível carregar o painel."));
  }, [eventId, checkInResult]);

  async function handleEditSubmit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (!event) return;
    setActionError(null);
    setSubmitting(true);
    const form = new FormData(formEvent.currentTarget);
    try {
      const updated = await editEvent(event.id, {
        capacityTotal: Number(form.get("capacityTotal")),
        priceCents: Math.round(Number(form.get("priceCents")) * 100),
      });
      setEvent(updated);
    } catch (cause) {
      setActionError(cause instanceof EventApiError ? cause.message : "Não foi possível salvar.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePublish() {
    if (!event) return;
    setActionError(null);
    setSubmitting(true);
    try {
      const updated = await publishEvent(event.id);
      setEvent(updated);
    } catch (cause) {
      setActionError(cause instanceof EventApiError ? cause.message : "Não foi possível publicar.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancel() {
    if (!event) return;
    const confirmed = window.confirm(
      `Cancelar o evento "${event.name}"? Essa ação é irreversível: ingressos confirmados serão estornados, pendentes serão cancelados, e o evento não poderá mais ser editado ou republicado.`,
    );
    if (!confirmed) return;
    setActionError(null);
    setSubmitting(true);
    try {
      const updated = await cancelEvent(event.id);
      setEvent(updated);
    } catch (cause) {
      setActionError(cause instanceof EventApiError ? cause.message : "Não foi possível cancelar.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCheckIn(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (!event) return;
    setCheckInError(null);
    setCheckInSubmitting(true);
    const form = new FormData(formEvent.currentTarget);
    const code = String(form.get("code") ?? "");
    try {
      const result = await checkInTicket(event.id, code);
      setCheckInResult(result);
    } catch (cause) {
      setCheckInResult(null);
      setCheckInError(cause instanceof EventApiError ? cause.message : "Não foi possível verificar o código.");
    } finally {
      setCheckInSubmitting(false);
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

  return (
    <main className="min-h-screen bg-neutral-950 px-6 py-16 text-neutral-50">
      <section className="mx-auto flex max-w-2xl flex-col gap-6">
        <p className="text-sm uppercase text-emerald-300">catraca</p>
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-semibold">{event.name}</h1>
          <span className="rounded border border-neutral-700 px-3 py-1 text-sm">{event.status}</span>
        </div>

        <dl className="grid grid-cols-2 gap-2 text-sm text-neutral-300">
          <dt>Local</dt>
          <dd>{event.venue}</dd>
          <dt>Data</dt>
          <dd>{new Date(event.startsAt).toLocaleString("pt-BR")}</dd>
        </dl>

        <form onSubmit={handleEditSubmit} className="flex flex-col gap-4">
          <FormField
            label="Lotação"
            name="capacityTotal"
            type="number"
            required
            min={1}
            step={1}
            defaultValue={event.capacityTotal}
            disabled={event.status === "cancelled"}
          />

          <FormField
            label="Preço (R$)"
            name="priceCents"
            type="number"
            required
            min={0.01}
            step={0.01}
            defaultValue={(event.priceCents / 100).toFixed(2)}
            disabled={event.status === "cancelled"}
          />

          {actionError && (
            <p role="alert" className="text-sm text-red-400">
              {actionError}
            </p>
          )}

          <div className="flex gap-3">
            <button
              type="submit"
              disabled={submitting || event.status === "cancelled"}
              className="rounded bg-emerald-400 px-4 py-2 font-medium text-neutral-950 disabled:opacity-50"
            >
              Salvar
            </button>

            {event.status === "draft" && (
              <button
                type="button"
                onClick={handlePublish}
                disabled={submitting}
                className="rounded border border-emerald-400 px-4 py-2 font-medium text-emerald-300 disabled:opacity-50"
              >
                Publicar
              </button>
            )}
          </div>
        </form>

        <div className="mt-6 flex flex-col gap-4 border-t border-neutral-800 pt-6">
          <section>
            <h2 className="text-lg font-medium text-neutral-300">Check-in</h2>
            <form onSubmit={handleCheckIn} className="mt-2 flex items-end gap-3">
              <FormField label="Código do ingresso" name="code" required autoComplete="off" />
              <button
                type="submit"
                disabled={checkInSubmitting}
                className="rounded bg-emerald-400 px-4 py-2 font-medium text-neutral-950 disabled:opacity-50"
              >
                Verificar
              </button>
            </form>
            {checkInError && (
              <p role="alert" className="mt-2 text-sm text-red-400">
                {checkInError}
              </p>
            )}
            {checkInResult && (
              <p
                role="status"
                className={`mt-2 text-sm ${checkInResult === "checked_in" ? "text-emerald-400" : "text-red-400"}`}
              >
                {CHECK_IN_MESSAGES[checkInResult]}
              </p>
            )}
          </section>
          <section>
            <h2 className="text-lg font-medium text-neutral-300">Cancelamento</h2>
            {event.status === "cancelled" ? (
              <p className="mt-2 text-sm text-neutral-500">Este evento foi cancelado.</p>
            ) : (
              <>
                <p className="mt-2 text-sm text-neutral-500">
                  Ação irreversível: o evento sai da vitrine e da API de parceiros, ingressos confirmados são
                  estornados e pendentes são cancelados.
                </p>
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={submitting || event.status !== "published"}
                  className="mt-2 rounded border border-red-400 px-4 py-2 font-medium text-red-300 disabled:opacity-50"
                >
                  Cancelar evento
                </button>
              </>
            )}
          </section>
          <section>
            <h2 className="text-lg font-medium text-neutral-300">Painel</h2>
            {panelError && (
              <p role="alert" className="mt-2 text-sm text-red-400">
                {panelError}
              </p>
            )}
            {panel && (
              <dl className="mt-2 grid grid-cols-3 gap-4 text-sm" data-testid="event-panel">
                <PanelStat label="Confirmados" value={panel.confirmed} />
                <PanelStat label="Pendentes" value={panel.pending} />
                <PanelStat label="Check-ins" value={panel.checkedIn} />
                <PanelStat label="Vagas disponíveis" value={panel.availableSeats} />
                <PanelStat label="Receita" value={`R$ ${(panel.revenueCents / 100).toFixed(2)}`} />
                <PanelStat label="Estornados" value={panel.refunded} />
              </dl>
            )}
          </section>
        </div>
      </section>
    </main>
  );
}

function PanelStat({ label, value }: { label: string; value: number | string }) {
  return (
    <div>
      <dt className="text-neutral-500">{label}</dt>
      <dd className="text-lg font-semibold text-neutral-50">{value}</dd>
    </div>
  );
}
