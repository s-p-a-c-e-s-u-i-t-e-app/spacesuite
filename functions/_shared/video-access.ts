type VideoPeer = {
  peerId: string;
  clientId: string;
  callsSessionId?: string | null;
  camTrackName?: string | null;
};

export function canUseVideo(
  peers: VideoPeer[],
  who: { peerId: string; clientId: string; op: string; sid: string; ticket: string },
): boolean {
  const me = peers.find((p) => p.peerId === who.peerId);
  if (!me || !me.clientId || me.clientId !== who.clientId) return false;
  // Solo se puede recibir video de alguien de esta misma sala
  if (who.op === 'pull') {
    return peers.some((p) => p.callsSessionId === who.sid && p.camTrackName === who.ticket);
  }
  // Nadie puede modificar el envío de otra persona
  if (who.op === 'answer') {
    return !peers.some((p) => p.peerId !== who.peerId && p.callsSessionId === who.sid);
  }
  return who.op === 'join';
}
