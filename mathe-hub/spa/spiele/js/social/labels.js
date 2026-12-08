/** Deutsche Anzeigetexte für Freunde und Bestenliste. */

export const RELATION_LABELS = {
  none: "Keine Anfrage",
  outgoing: "Anfrage gesendet",
  incoming: "Anfrage erhalten",
  friends: "Befreundet",
};

export const PRESENCE_LABELS = {
  online: "Online",
  inaktiv: "Inaktiv",
  offline: "Offline",
  verborgen: "Status verborgen",
};

export const REPORT_REASONS = [
  { id: "spam", label: "Spam" },
  { id: "beleidigung", label: "Beleidigung" },
  { id: "belaestigung", label: "Belästigung" },
  { id: "betrug", label: "Betrug" },
  { id: "unangemessener_name", label: "Unangemessener Name" },
  { id: "sonstiges", label: "Sonstiges" },
];

export const NOTIFICATION_LABELS = {
  friend_request: "Neue Freundschaftsanfrage",
  friend_accepted: "Anfrage angenommen",
  duel_invite: "Duell-Einladung",
};

export function presenceClass(status) {
  if (status === "online") return "is-online";
  if (status === "inaktiv") return "is-idle";
  if (status === "verborgen") return "is-hidden";
  return "is-offline";
}
