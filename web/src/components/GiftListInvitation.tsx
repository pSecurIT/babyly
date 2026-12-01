export function GiftListInvitation({ url }: { url: string | null }) {
  if (!url) return null;

  return (
    <div className="mt-8 rounded-2xl border border-[#cfecc7] bg-[#ebf9ee] p-5">
      <p className="text-[#3c594b]">
        Wil je ons kleintje verwennen? Neem gerust een kijkje op onze geboortelijst.
      </p>
      <a href={url} target="_blank" rel="noopener noreferrer" className="baby-button-secondary mt-4 px-5 py-3">
        🎁 Geboortelijst bekijken
      </a>
    </div>
  );
}
