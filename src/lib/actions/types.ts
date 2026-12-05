// Forme commune des réponses des Server Actions, lue par les formulaires (useActionState).
export type ActionState = {
  ok?: boolean;
  error?: string; // message global
  fieldErrors?: Record<string, string>; // message par champ
};

export const initialActionState: ActionState = {};
