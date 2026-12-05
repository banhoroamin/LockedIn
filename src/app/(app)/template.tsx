// « template » (contrairement à « layout ») est recréé à chaque changement de page :
// on s'en sert pour une petite apparition en fondu à chaque navigation.
// (Désactivée automatiquement si « Réduire les animations » est activé : voir globals.css.)
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  return <div className="animate-in fade-in slide-in-from-bottom-1 duration-300 fill-mode-both">{children}</div>;
}
