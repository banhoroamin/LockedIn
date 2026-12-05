"use client";

// Petit utilitaire autour de useActionState.
// Par défaut, React vide le formulaire après l'envoi d'une action — gênant si le serveur
// renvoie une erreur (l'utilisateur perdrait sa saisie). Ici on envoie le formulaire
// « à la main » dans onSubmit, ce qui conserve les valeurs saisies.
import { startTransition, useActionState } from "react";
import { initialActionState, type ActionState } from "@/lib/actions/types";

export function useFormAction(
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>,
) {
  const [state, dispatch, pending] = useActionState(action, initialActionState);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(() => dispatch(formData));
  }

  return { state, pending, onSubmit };
}
