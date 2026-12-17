async function classify(row) {
  if (!row || ![0, 1, 2, 3].includes(row.userPresenceType))
    return { state: "unknown" };
  if (row.userPresenceType !== 2) return { state: "away" };
  if (
    row.universeId !== 2992873140 &&
    row.rootPlaceId !== 7711635737 &&
    row.placeId !== 7711635737
  )
    return { state: row.rootPlaceId || row.universeId ? "away" : "hidden" };
  const result = { state: "hamburg" };
  if (typeof row.gameId === "string" && row.gameId) {
    const hash = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(row.gameId),
    );
    result.instance = Array.from(new Uint8Array(hash), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("");
  }
  return result;
}
