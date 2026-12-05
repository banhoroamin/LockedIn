"use client";

// Petit utilitaire autour de useActionState.
// Par défaut, React vide le formulaire après l'envoi d'une action — gênant si le serveur
// renvoie une erreur (l'utilisateur perdrait sa saisie). Ici on envoie le formulaire
// « à la main » dans onSubmit, ce qui conserve les valeurs saisies.
import { startTransition, useActionState } from "react";
import { initialActionState, type ActionState } from "@/lib/actions/types";
import { networkErrorMessage } from "@/lib/safe-action";

export function useFormAction(
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>,
) {
  // Réseau coupé pendant l'envoi : on affiche un message au lieu de faire planter la page.
  async function safe(prev: ActionState, formData: FormData): Promise<ActionState> {
    try {
      return await action(prev, formData);
    } catch (e) {
      console.error(e);
      return { ok: false, error: networkErrorMessage() };
    }
  }
  const [state, dispatch, pending] = useActionState(safe, initialActionState);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(() => dispatch(formData));
  }

  return { state, pending, onSubmit };
}
