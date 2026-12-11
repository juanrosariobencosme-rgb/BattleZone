export type VoiceMode = 'ptt' | 'open' | 'muted';

interface PeerEntry {
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement;
  audioSender: RTCRtpSender;
  pendingIceCandidates: RTCIceCandidateInit[];
}

export class VoiceManager {
  private localStream: MediaStream | null = null;
  private peers = new Map<string, PeerEntry>();
  private mutedPeers = new Set<string>();
  private mode: VoiceMode = 'ptt';
  private pttHeld = false;
  private localPlayerId = '';
  private sendSignal: (targetId: string, signalType: 'offer' | 'answer' | 'ice', data: unknown) => void;
  private sendSpeaking: (speaking: boolean) => void;
  private analyser: AnalyserNode | null = null;
  private audioCtx: AudioContext | null = null;
  private speakingInterval = 0;
  private lastSpeaking = false;

  constructor(
    sendSignal: (targetId: string, signalType: 'offer' | 'answer' | 'ice', data: unknown) => void,
    sendSpeaking: (speaking: boolean) => void
  ) {
    this.sendSignal = sendSignal;
    this.sendSpeaking = sendSpeaking;
  }

  public async initMic(): Promise<boolean> {
    if (this.localStream) return true;
    if (!navigator.mediaDevices?.getUserMedia) return false;
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      for (const { audioSender } of this.peers.values()) {
        for (const track of this.localStream.getTracks()) {
          await audioSender.replaceTrack(track);
        }
      }
      this.applyTrackMute();
      this.setupVoiceActivityDetector();
      return true;
    } catch {
      return false;
    }
  }

  private setupVoiceActivityDetector() {
    if (!this.localStream) return;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new Ctx();
      const source = this.audioCtx.createMediaStreamSource(this.localStream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 256;
      source.connect(this.analyser);
      const data = new Uint8Array(this.analyser.frequencyBinCount);

      window.clearInterval(this.speakingInterval);
      this.speakingInterval = window.setInterval(() => {
        if (!this.analyser) return;
        const canTransmit = this.mode === 'open' || (this.mode === 'ptt' && this.pttHeld);
        if (!canTransmit) {
          if (this.lastSpeaking) {
            this.lastSpeaking = false;
            this.sendSpeaking(false);
          }
          return;
        }
        this.analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length;
        const speakingNow = avg > 14 || (this.mode === 'ptt' && this.pttHeld);
        if (speakingNow !== this.lastSpeaking) {
          this.lastSpeaking = speakingNow;
          this.sendSpeaking(speakingNow);
        }
      }, 140);
    } catch {
      // Ignore audio analyser failures
    }
  }

  public setLocalPlayerId(id: string) {
    this.localPlayerId = id;
  }

  public setMode(mode: VoiceMode) {
    this.mode = mode;
    if (mode !== 'muted' && !this.localStream) {
      this.initMic();
    }
    this.applyTrackMute();
    for (const { audioEl } of this.peers.values()) {
      audioEl.play().catch(() => {});
    }
  }

  public setPttHeld(held: boolean) {
    if (this.pttHeld === held) return;
    this.pttHeld = held;
    if (held && this.mode === 'ptt' && !this.localStream) {
      this.initMic();
    }
    this.applyTrackMute();
  }

  private applyTrackMute() {
    if (!this.localStream) return;
    const enabled = this.mode === 'open' || (this.mode === 'ptt' && this.pttHeld);
    for (const track of this.localStream.getAudioTracks()) {
      track.enabled = enabled;
    }
  }

  public togglePeerMute(peerId: string): boolean {
    const nextMuted = !this.mutedPeers.has(peerId);
    if (nextMuted) this.mutedPeers.add(peerId);
    else this.mutedPeers.delete(peerId);
    const entry = this.peers.get(peerId);
    if (entry) entry.audioEl.muted = nextMuted;
    return nextMuted;
  }

  public isPeerMuted(peerId: string): boolean {
    return this.mutedPeers.has(peerId);
  }

  public syncPeers(realPeerIds: string[]) {
    const targetSet = new Set(realPeerIds.filter((id) => id !== this.localPlayerId));
    for (const [id, entry] of this.peers.entries()) {
      if (!targetSet.has(id)) {
        entry.pc.close();
        entry.audioEl.remove();
        this.peers.delete(id);
      }
    }
    for (const peerId of targetSet) {
      if (!this.peers.has(peerId) && this.localPlayerId < peerId) {
        this.createPeer(peerId, true);
      }
    }
  }

  private createPeer(peerId: string, initiator: boolean): PeerEntry {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });
    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    audioEl.setAttribute('playsinline', '');
    audioEl.muted = this.mutedPeers.has(peerId);

    const audioSender = pc.addTransceiver('audio', { direction: 'sendrecv' }).sender;
    if (this.localStream?.getAudioTracks()[0]) {
      audioSender.replaceTrack(this.localStream.getAudioTracks()[0]).catch(() => {});
    }

    pc.ontrack = (ev) => {
      if (ev.streams[0]) {
        audioEl.srcObject = ev.streams[0];
        audioEl.play().catch(() => {});
      }
    };

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendSignal(peerId, 'ice', ev.candidate);
      }
    };

    const entry: PeerEntry = { pc, audioEl, audioSender, pendingIceCandidates: [] };
    this.peers.set(peerId, entry);

    if (initiator) {
      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .then(() => {
          if (pc.localDescription) {
            this.sendSignal(peerId, 'offer', pc.localDescription);
          }
        })
        .catch(() => {});
    }

    return entry;
  }

  public async handleSignal(fromId: string, signalType: 'offer' | 'answer' | 'ice', data: unknown) {
    let entry = this.peers.get(fromId);
    if (!entry) {
      entry = this.createPeer(fromId, false);
    }
    const { pc } = entry;
    try {
      if (signalType === 'offer') {
        await pc.setRemoteDescription(new RTCSessionDescription(data as RTCSessionDescriptionInit));
        await this.applyPendingIceCandidates(entry);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        if (pc.localDescription) {
          this.sendSignal(fromId, 'answer', pc.localDescription);
        }
      } else if (signalType === 'answer') {
        await pc.setRemoteDescription(new RTCSessionDescription(data as RTCSessionDescriptionInit));
        await this.applyPendingIceCandidates(entry);
      } else if (signalType === 'ice') {
        const candidate = data as RTCIceCandidateInit;
        if (pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } else {
          entry.pendingIceCandidates.push(candidate);
        }
      }
    } catch {
      // Ignore transient WebRTC negotiation races
    }
  }

  private async applyPendingIceCandidates(entry: PeerEntry) {
    const pending = entry.pendingIceCandidates.splice(0);
    for (const candidate of pending) {
      await entry.pc.addIceCandidate(new RTCIceCandidate(candidate));
    }
  }

  public dispose() {
    window.clearInterval(this.speakingInterval);
    for (const entry of this.peers.values()) {
      entry.pc.close();
      entry.audioEl.remove();
    }
    this.peers.clear();
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }
}
