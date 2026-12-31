/* ShoppingSlave: Einstellungen, die pro Installation ändern können.
   pushUrl: Adresse der Supabase-Funktion «shoppingslave-push». Leer lassen («""»), dann läuft die App ohne Mitteilungen.
   Die Adresse ist kein Geheimnis und darf im öffentlichen Repository stehen. */
self.SHOPPINGSLAVE_CONFIG = {
  version: "1.0.0",
  pushUrl: "https://tzeczzbxxvmiwwkhwvjo.supabase.co/functions/v1/shoppingslave-push",
};
